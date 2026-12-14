import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAppConfigStore } from './appConfig.js'
import { useAuthStore } from './auth.js'
import { isSuperAdmin as permissionsIsSuperAdmin } from '../composables/usePermissions.js'
import {
  MENU_CRUD_CONFIG_PREFIX,
  MENU_FIELD_GLOBAL_PREFIX,
  MENU_FIELD_OVERRIDE_PREFIX,
  MENU_FIELD_USER_PREFIX,
  MENU_TABLE_SETTINGS_STORAGE_KEY,
  buildCrudRuleKey,
  buildScopedFieldKey,
  encodeCrudDisabledFlags,
  normalizeFieldVisibilityRule,
  packChunkedConfigMap,
  parseChunkedConfigMap,
  resolveEffectiveFieldVisibility,
  resolveMenuTableKey,
  resolveTableCrudPermissions
} from '../utils/menuTableSettings.js'

const PREFIX_DESCRIPTIONS = {
  [MENU_CRUD_CONFIG_PREFIX]: 'Per-menu table Add/Edit/Delete permissions by access level',
  [MENU_FIELD_GLOBAL_PREFIX]: 'Global menu table field visibility settings',
  [MENU_FIELD_USER_PREFIX]: 'Per-user menu table field visibility settings',
  [MENU_FIELD_OVERRIDE_PREFIX]: 'Admin Always Override menu table field visibility settings'
}

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const readCachedSettings = () => {
  if (typeof localStorage === 'undefined') {
    return { crud: {}, global: {}, user: {}, override: {} }
  }
  try {
    const raw = localStorage.getItem(MENU_TABLE_SETTINGS_STORAGE_KEY)
    if (!raw) return { crud: {}, global: {}, user: {}, override: {} }
    const parsed = JSON.parse(raw)
    return {
      crud: parsed?.crud && typeof parsed.crud === 'object' ? parsed.crud : {},
      global: parsed?.global && typeof parsed.global === 'object' ? parsed.global : {},
      user: parsed?.user && typeof parsed.user === 'object' ? parsed.user : {},
      override: parsed?.override && typeof parsed.override === 'object' ? parsed.override : {}
    }
  } catch {
    return { crud: {}, global: {}, user: {}, override: {} }
  }
}

const writeCachedSettings = (snapshot) => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(MENU_TABLE_SETTINGS_STORAGE_KEY, JSON.stringify(snapshot || {}))
  } catch {
    // ignore storage errors in private mode
  }
}

export const useMenuTableSettingsStore = defineStore('menuTableSettings', () => {
  const appConfigStore = useAppConfigStore()
  const authStore = useAuthStore()

  const cachedState = ref(readCachedSettings())
  const optimisticByScope = ref({
    crud: null,
    global: null,
    user: null,
    override: null
  })
  const localUserFallback = ref(null)
  const isSaving = ref(false)
  const lastError = ref(null)

  const serverCrudMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_CRUD_CONFIG_PREFIX))
  const serverGlobalMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_GLOBAL_PREFIX))
  const serverUserMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_USER_PREFIX))
  const serverOverrideMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_OVERRIDE_PREFIX))

  const hasServerRows = (prefix) => {
    const re = new RegExp(`^${escapeRegExp(prefix)}\\d+$`, 'i')
    return (appConfigStore.configs || []).some((c) => re.test(String(c?.name || '').trim()) && c?.isEnable !== false)
  }

  watch(
    [serverCrudMap, serverGlobalMap, serverUserMap, serverOverrideMap, () => appConfigStore.isLoaded],
    ([crud, global, user, override, loaded]) => {
      if (!loaded) return
      const next = {
        crud,
        global,
        user: localUserFallback.value ? { ...user, ...localUserFallback.value } : user,
        override
      }
      cachedState.value = next
      writeCachedSettings(next)
    },
    { immediate: true }
  )

  const crudMap = computed(() => {
    if (optimisticByScope.value.crud) return optimisticByScope.value.crud
    if (appConfigStore.isLoaded || hasServerRows(MENU_CRUD_CONFIG_PREFIX)) return serverCrudMap.value
    return cachedState.value.crud
  })

  const globalFieldsMap = computed(() => {
    if (optimisticByScope.value.global) return optimisticByScope.value.global
    if (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_GLOBAL_PREFIX)) return serverGlobalMap.value
    return cachedState.value.global
  })

  const userFieldsMap = computed(() => {
    if (optimisticByScope.value.user) return optimisticByScope.value.user
    const base = (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_USER_PREFIX))
      ? serverUserMap.value
      : cachedState.value.user
    return localUserFallback.value ? { ...base, ...localUserFallback.value } : base
  })

  const overrideFieldsMap = computed(() => {
    if (optimisticByScope.value.override) return optimisticByScope.value.override
    if (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_OVERRIDE_PREFIX)) return serverOverrideMap.value
    return cachedState.value.override
  })

  const ensureLoaded = async ({ force = false } = {}) => {
    if (force || (!appConfigStore.isLoaded && !appConfigStore.isLoading)) {
      return appConfigStore.loadConfigs({ force })
    }
    return appConfigStore.configs
  }

  const getCrudPermissions = ({
    endpoint,
    routePath,
    tableKey,
    menuCode,
    menuName,
    accessLevelId,
    isSuperAdmin
  } = {}) => {
    const user = authStore.user
    const effectiveLevelId =
      accessLevelId !== undefined
        ? accessLevelId
        : (user?.accesslevel_id ?? user?.accessLevelId ?? null)
    const effectiveSuperAdmin =
      isSuperAdmin !== undefined
        ? Boolean(isSuperAdmin)
        : Boolean(permissionsIsSuperAdmin.value)

    return resolveTableCrudPermissions({
      accessLevelId: effectiveLevelId,
      isSuperAdmin: effectiveSuperAdmin,
      tableKey,
      endpoint,
      routePath,
      menuCode,
      menuName,
      crudMap: crudMap.value
    })
  }

  const getFieldVisibility = ({
    endpoint,
    routePath,
    tableKey,
    menuCode,
    allColumns = [],
    defaultColumns = [],
    userId
  } = {}) => {
    const effectiveUserId = userId !== undefined ? userId : (authStore.user?.id ?? null)
    return resolveEffectiveFieldVisibility({
      tableKey,
      endpoint,
      routePath,
      menuCode,
      userId: effectiveUserId,
      allColumns,
      defaultColumns,
      globalMap: globalFieldsMap.value,
      userMap: userFieldsMap.value,
      overrideMap: overrideFieldsMap.value
    })
  }

  const snapshotCacheFromCurrent = (overrides = {}) => {
    const next = {
      crud: overrides.crud ?? crudMap.value,
      global: overrides.global ?? globalFieldsMap.value,
      user: overrides.user ?? userFieldsMap.value,
      override: overrides.override ?? overrideFieldsMap.value
    }
    cachedState.value = next
    writeCachedSettings(next)
  }

  const persistChunkedPrefix = async (prefix, mapObj, scopeKey, { allowLocalFallback = false } = {}) => {
    isSaving.value = true
    lastError.value = null
    const prevCached = { ...cachedState.value }
    optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: mapObj }
    snapshotCacheFromCurrent({ [scopeKey]: mapObj })

    try {
      if (!appConfigStore.isLoaded && !appConfigStore.isLoading) {
        await appConfigStore.loadConfigs().catch(() => null)
      }

      const description = PREFIX_DESCRIPTIONS[prefix] || 'Menu table settings'
      const chunks = packChunkedConfigMap(mapObj, prefix, 220)
      for (const chunk of chunks) {
        await appConfigStore.upsertSetting(chunk.name, {
          value: chunk.value,
          description,
          isEnable: true
        })
      }

      const chunkNumRe = new RegExp(`^${escapeRegExp(prefix)}\\d+$`, 'i')
      const usedNames = new Set(chunks.map((c) => c.name.toUpperCase()))
      const extraRows = (appConfigStore.configs || []).filter((c) => {
        const name = String(c?.name || '').trim()
        return chunkNumRe.test(name) && !usedNames.has(name.toUpperCase()) && c?.isEnable !== false
      })
      for (const row of extraRows) {
        await appConfigStore.upsertSetting(row.name, {
          value: '{}',
          description: row.description || description,
          isEnable: false
        })
      }

      if (scopeKey === 'user') {
        localUserFallback.value = null
      }
      optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('menu-table-settings-updated', { detail: { prefix, scopeKey } }))
      }
      return mapObj
    } catch (err) {
      optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
      if (allowLocalFallback && scopeKey === 'user') {
        localUserFallback.value = mapObj
        snapshotCacheFromCurrent({ user: mapObj })
        lastError.value = null
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('menu-table-settings-updated', { detail: { prefix, scopeKey, localOnly: true } }))
        }
        return mapObj
      }
      cachedState.value = prevCached
      writeCachedSettings(prevCached)
      lastError.value = err?.message || 'Failed to save menu table settings.'
      throw err
    } finally {
      isSaving.value = false
    }
  }

  const saveCrudPermissionsBatch = async (accessLevelId, rulesByTableKey = {}) => {
    const accId = String(accessLevelId ?? '').trim()
    if (!accId) throw new Error('Access Level ID is required.')

    const nextMap = { ...crudMap.value }
    for (const [rawKey, perms] of Object.entries(rulesByTableKey || {})) {
      const tableKey = resolveMenuTableKey({ tableKey: rawKey })
      if (!tableKey) continue
      const ruleKey = buildCrudRuleKey(accId, tableKey)
      const flags = encodeCrudDisabledFlags(perms || {})
      if (flags) {
        nextMap[ruleKey] = flags
      } else {
        delete nextMap[ruleKey]
      }
    }

    return persistChunkedPrefix(MENU_CRUD_CONFIG_PREFIX, nextMap, 'crud')
  }

  const saveCrudPermission = async (accessLevelId, tableKey, perms = {}) => {
    return saveCrudPermissionsBatch(accessLevelId, { [tableKey]: perms })
  }

  const scopeDescriptor = (scope) => {
    const clean = String(scope || 'global').trim().toLowerCase()
    if (clean === 'override') {
      return {
        scopeKey: 'override',
        prefix: MENU_FIELD_OVERRIDE_PREFIX,
        currentMap: overrideFieldsMap.value
      }
    }
    if (clean === 'user') {
      return {
        scopeKey: 'user',
        prefix: MENU_FIELD_USER_PREFIX,
        currentMap: userFieldsMap.value
      }
    }
    return {
      scopeKey: 'global',
      prefix: MENU_FIELD_GLOBAL_PREFIX,
      currentMap: globalFieldsMap.value
    }
  }

  const saveFieldVisibility = async ({ scope = 'global', tableKey, endpoint, routePath, userId, hidden = [], shown = [] } = {}) => {
    const resolvedKey = resolveMenuTableKey({ tableKey, endpoint, routePath })
    if (!resolvedKey) throw new Error('Menu table key is required.')

    const { scopeKey, prefix, currentMap } = scopeDescriptor(scope)
    const nextMap = { ...currentMap }
    const mapEntryKey = scopeKey === 'global'
      ? resolvedKey
      : buildScopedFieldKey(userId ?? authStore.user?.id, resolvedKey)

    if (!mapEntryKey) throw new Error('User ID is required for user-scoped field visibility.')

    const normalized = normalizeFieldVisibilityRule({ hidden, shown })
    if (normalized.h.length === 0 && normalized.s.length === 0) {
      delete nextMap[mapEntryKey]
    } else {
      const compact = {}
      if (normalized.h.length > 0) compact.h = normalized.h
      if (normalized.s.length > 0) compact.s = normalized.s
      nextMap[mapEntryKey] = compact
    }

    return persistChunkedPrefix(prefix, nextMap, scopeKey, { allowLocalFallback: scopeKey === 'user' })
  }

  const clearFieldVisibility = async ({ scope = 'global', tableKey, endpoint, routePath, userId } = {}) => {
    return saveFieldVisibility({
      scope,
      tableKey,
      endpoint,
      routePath,
      userId,
      hidden: [],
      shown: []
    })
  }

  return {
    crudMap,
    globalFieldsMap,
    userFieldsMap,
    overrideFieldsMap,
    isSaving,
    lastError,
    ensureLoaded,
    getCrudPermissions,
    getFieldVisibility,
    saveCrudPermission,
    saveCrudPermissionsBatch,
    saveFieldVisibility,
    clearFieldVisibility
  }
})
