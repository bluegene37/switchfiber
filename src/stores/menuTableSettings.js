import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAppConfigStore } from './appConfig.js'
import { useAuthStore } from './auth.js'
import { isSuperAdmin as permissionsIsSuperAdmin } from '../composables/usePermissions.js'
// import {
//   MENU_CRUD_CONFIG_PREFIX,
//   MENU_FIELD_GLOBAL_PREFIX,
//   MENU_FIELD_OVERRIDE_PREFIX,
//   MENU_FIELD_USER_PREFIX,
//   MENU_TABLE_SETTINGS_STORAGE_KEY,
//   buildCrudRuleKey,
//   buildScopedFieldKey,
//   encodeCrudDisabledFlags,
//   normalizeFieldVisibilityRule,
//   packChunkedConfigMap,
//   parseChunkedConfigMap,
//   resolveEffectiveFieldVisibility,
//   resolveMenuTableKey,
//   resolveTableCrudPermissions
// } from '../utils/menuTableSettings.js'
//
// const PREFIX_DESCRIPTIONS = {
//   [MENU_CRUD_CONFIG_PREFIX]: 'Per-menu table Add/Edit/Delete permissions by access level',
//   [MENU_FIELD_GLOBAL_PREFIX]: 'Global menu table field visibility settings',
//   [MENU_FIELD_USER_PREFIX]: 'Per-user menu table field visibility settings',
//   [MENU_FIELD_OVERRIDE_PREFIX]: 'Admin Always Override menu table field visibility settings'
// }

// Gene - Dec, 15, 2026: support form field rules (active/archived/hidden) across global, per-user, and override scopes
import {
  MENU_CRUD_CONFIG_PREFIX,
  MENU_FIELD_GLOBAL_PREFIX,
  MENU_FIELD_OVERRIDE_PREFIX,
  MENU_FIELD_USER_PREFIX,
  MENU_FORM_GLOBAL_PREFIX,
  MENU_FORM_OVERRIDE_PREFIX,
  MENU_FORM_USER_PREFIX,
  // MENU_TABLE_SETTINGS_STORAGE_KEY,
  // Gene - Dec, 15, 2026: import local fallback storage key and field rule check for store persistence
  MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY,
  MENU_TABLE_SETTINGS_STORAGE_KEY,
  buildCrudRuleKey,
  buildScopedFieldKey,
  encodeCrudDisabledFlags,
  hasFieldRuleEntries,
  hasFormRuleEntries,
  normalizeFieldVisibilityRule,
  normalizeFormFieldRule,
  packChunkedConfigMap,
  parseChunkedConfigMap,
  resolveEffectiveFieldVisibility,
  resolveEffectiveFormFieldConfig,
  resolveMenuTableKey,
  resolveTableCrudPermissions
} from '../utils/menuTableSettings.js'

const PREFIX_DESCRIPTIONS = {
  [MENU_CRUD_CONFIG_PREFIX]: 'Per-menu table Add/Edit/Delete permissions by access level',
  [MENU_FIELD_GLOBAL_PREFIX]: 'Global menu table field visibility settings',
  [MENU_FIELD_USER_PREFIX]: 'Per-user menu table field visibility settings',
  [MENU_FIELD_OVERRIDE_PREFIX]: 'Admin Always Override menu table field visibility settings',
  [MENU_FORM_GLOBAL_PREFIX]: 'Global form field show/archive/hide settings',
  [MENU_FORM_USER_PREFIX]: 'Per-user form field show/archive/hide settings',
  [MENU_FORM_OVERRIDE_PREFIX]: 'Admin Always Override form field show/archive/hide settings'
}

const escapeRegExp = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// const readCachedSettings = () => {
//   if (typeof localStorage === 'undefined') {
//     return { crud: {}, global: {}, user: {}, override: {} }
//   }
//   try {
//     const raw = localStorage.getItem(MENU_TABLE_SETTINGS_STORAGE_KEY)
//     if (!raw) return { crud: {}, global: {}, user: {}, override: {} }
//     const parsed = JSON.parse(raw)
//     return {
//       crud: parsed?.crud && typeof parsed.crud === 'object' ? parsed.crud : {},
//       global: parsed?.global && typeof parsed.global === 'object' ? parsed.global : {},
//       user: parsed?.user && typeof parsed.user === 'object' ? parsed.user : {},
//       override: parsed?.override && typeof parsed.override === 'object' ? parsed.override : {}
//     }
//   } catch {
//     return { crud: {}, global: {}, user: {}, override: {} }
//   }
// }

// Gene - Dec, 15, 2026: include formGlobal, formUser, and formOverride maps in local settings cache
const readCachedSettings = () => {
  const empty = { crud: {}, global: {}, user: {}, override: {}, formGlobal: {}, formUser: {}, formOverride: {} }
  if (typeof localStorage === 'undefined') return empty
  try {
    const raw = localStorage.getItem(MENU_TABLE_SETTINGS_STORAGE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw)
    return {
      crud: parsed?.crud && typeof parsed.crud === 'object' ? parsed.crud : {},
      global: parsed?.global && typeof parsed.global === 'object' ? parsed.global : {},
      user: parsed?.user && typeof parsed.user === 'object' ? parsed.user : {},
      override: parsed?.override && typeof parsed.override === 'object' ? parsed.override : {},
      formGlobal: parsed?.formGlobal && typeof parsed.formGlobal === 'object' ? parsed.formGlobal : {},
      formUser: parsed?.formUser && typeof parsed.formUser === 'object' ? parsed.formUser : {},
      formOverride: parsed?.formOverride && typeof parsed.formOverride === 'object' ? parsed.formOverride : {}
    }
  } catch {
    return empty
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

// Gene - Dec, 15, 2026: persist per-user local fallbacks in localStorage so non-admin saves survive reloads
const readLocalFallbackStorage = () => {
  if (typeof localStorage === 'undefined') return { user: null, formUser: null }
  try {
    const raw = localStorage.getItem(MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY)
    if (!raw) return { user: null, formUser: null }
    const parsed = JSON.parse(raw)
    return {
      user: parsed?.user && typeof parsed.user === 'object' ? parsed.user : null,
      formUser: parsed?.formUser && typeof parsed.formUser === 'object' ? parsed.formUser : null
    }
  } catch {
    return { user: null, formUser: null }
  }
}

const writeLocalFallbackStorage = (userMap, formUserMap) => {
  if (typeof localStorage === 'undefined') return
  try {
    if (!userMap && !formUserMap) {
      localStorage.removeItem(MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY)
      return
    }
    localStorage.setItem(
      MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY,
      JSON.stringify({ user: userMap || null, formUser: formUserMap || null })
    )
  } catch {
    // ignore storage errors in private mode
  }
}

export const useMenuTableSettingsStore = defineStore('menuTableSettings', () => {
  const appConfigStore = useAppConfigStore()
  const authStore = useAuthStore()

  const cachedState = ref(readCachedSettings())
//   const optimisticByScope = ref({
//     crud: null,
//     global: null,
//     user: null,
//     override: null
//   })
//   const localUserFallback = ref(null)
//   const isSaving = ref(false)
//   const lastError = ref(null)
//
//   const serverCrudMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_CRUD_CONFIG_PREFIX))
//   const serverGlobalMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_GLOBAL_PREFIX))
//   const serverUserMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_USER_PREFIX))
//   const serverOverrideMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_OVERRIDE_PREFIX))
//
//   const hasServerRows = (prefix) => {
//     const re = new RegExp(`^${escapeRegExp(prefix)}\\d+$`, 'i')
//     return (appConfigStore.configs || []).some((c) => re.test(String(c?.name || '').trim()) && c?.isEnable !== false)
//   }
//
//   watch(
//     [serverCrudMap, serverGlobalMap, serverUserMap, serverOverrideMap, () => appConfigStore.isLoaded],
//     ([crud, global, user, override, loaded]) => {
//       if (!loaded) return
//       const next = {
//         crud,
//         global,
//         user: localUserFallback.value ? { ...user, ...localUserFallback.value } : user,
//         override
//       }
//       cachedState.value = next
//       writeCachedSettings(next)
//     },
//     { immediate: true }
//   )
//
//   const crudMap = computed(() => {
//     if (optimisticByScope.value.crud) return optimisticByScope.value.crud
//     if (appConfigStore.isLoaded || hasServerRows(MENU_CRUD_CONFIG_PREFIX)) return serverCrudMap.value
//     return cachedState.value.crud
//   })
//
//   const globalFieldsMap = computed(() => {
//     if (optimisticByScope.value.global) return optimisticByScope.value.global
//     if (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_GLOBAL_PREFIX)) return serverGlobalMap.value
//     return cachedState.value.global
//   })
//
//   const userFieldsMap = computed(() => {
//     if (optimisticByScope.value.user) return optimisticByScope.value.user
//     const base = (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_USER_PREFIX))
//       ? serverUserMap.value
//       : cachedState.value.user
//     return localUserFallback.value ? { ...base, ...localUserFallback.value } : base
//   })
//
//   const overrideFieldsMap = computed(() => {
//     if (optimisticByScope.value.override) return optimisticByScope.value.override
//     if (appConfigStore.isLoaded || hasServerRows(MENU_FIELD_OVERRIDE_PREFIX)) return serverOverrideMap.value
//     return cachedState.value.override
//   })

  // Gene - Dec, 15, 2026: add reactive form field maps across global, per-user, and admin override scopes
  const optimisticByScope = ref({
    crud: null,
    global: null,
    user: null,
    override: null,
    formGlobal: null,
    formUser: null,
    formOverride: null
  })
  // const localUserFallback = ref(null)
  // const localFormUserFallback = ref(null)
  // const isSaving = ref(false)
  // const lastError = ref(null)
  // Gene - Dec, 15, 2026: restore persisted user fallback maps and track local-only save state
  const initialLocalFallback = readLocalFallbackStorage()
  const localUserFallback = ref(initialLocalFallback.user)
  const localFormUserFallback = ref(initialLocalFallback.formUser)
  const isSaving = ref(false)
  const lastError = ref(null)
  const lastSaveWasLocalOnly = ref(false)

  watch(
    () => authStore.user?.id,
    () => {
      optimisticByScope.value = {
        crud: null,
        global: null,
        user: null,
        override: null,
        formGlobal: null,
        formUser: null,
        formOverride: null
      }
      lastSaveWasLocalOnly.value = false
    }
  )

  const serverCrudMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_CRUD_CONFIG_PREFIX))
  const serverGlobalMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_GLOBAL_PREFIX))
  const serverUserMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_USER_PREFIX))
  const serverOverrideMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FIELD_OVERRIDE_PREFIX))
  const serverFormGlobalMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FORM_GLOBAL_PREFIX))
  const serverFormUserMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FORM_USER_PREFIX))
  const serverFormOverrideMap = computed(() => parseChunkedConfigMap(appConfigStore.configs, MENU_FORM_OVERRIDE_PREFIX))

  const hasServerRows = (prefix) => {
    const re = new RegExp(`^${escapeRegExp(prefix)}\\d+$`, 'i')
    return (appConfigStore.configs || []).some((c) => re.test(String(c?.name || '').trim()) && c?.isEnable !== false)
  }

  watch(
    [
      serverCrudMap,
      serverGlobalMap,
      serverUserMap,
      serverOverrideMap,
      serverFormGlobalMap,
      serverFormUserMap,
      serverFormOverrideMap,
      () => appConfigStore.isLoaded
    ],
    ([crud, global, user, override, formGlobal, formUser, formOverride, loaded]) => {
      if (!loaded) return
      const next = {
        crud,
        global,
        user: localUserFallback.value ? { ...user, ...localUserFallback.value } : user,
        override,
        formGlobal,
        formUser: localFormUserFallback.value ? { ...formUser, ...localFormUserFallback.value } : formUser,
        formOverride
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

  const formGlobalMap = computed(() => {
    if (optimisticByScope.value.formGlobal) return optimisticByScope.value.formGlobal
    if (appConfigStore.isLoaded || hasServerRows(MENU_FORM_GLOBAL_PREFIX)) return serverFormGlobalMap.value
    return cachedState.value.formGlobal
  })

  const formUserMap = computed(() => {
    if (optimisticByScope.value.formUser) return optimisticByScope.value.formUser
    const base = (appConfigStore.isLoaded || hasServerRows(MENU_FORM_USER_PREFIX))
      ? serverFormUserMap.value
      : cachedState.value.formUser
    return localFormUserFallback.value ? { ...base, ...localFormUserFallback.value } : base
  })

  const formOverrideMap = computed(() => {
    if (optimisticByScope.value.formOverride) return optimisticByScope.value.formOverride
    if (appConfigStore.isLoaded || hasServerRows(MENU_FORM_OVERRIDE_PREFIX)) return serverFormOverrideMap.value
    return cachedState.value.formOverride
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

//   const snapshotCacheFromCurrent = (overrides = {}) => {
//     const next = {
//       crud: overrides.crud ?? crudMap.value,
//       global: overrides.global ?? globalFieldsMap.value,
//       user: overrides.user ?? userFieldsMap.value,
//       override: overrides.override ?? overrideFieldsMap.value
//     }
//     cachedState.value = next
//     writeCachedSettings(next)
//   }

  // Gene - Dec, 15, 2026: resolve and snapshot form field configs alongside table column settings
  const getFormFieldConfig = ({
    endpoint,
    routePath,
    tableKey,
    menuCode,
    allFields = [],
    // Gene - Dec, 15, 2026: pass requiredFields so active required fields cannot be hidden or archived
    requiredFields = [],
    defaultArchivedSet = null,
    userId
  } = {}) => {
    const effectiveUserId = userId !== undefined ? userId : (authStore.user?.id ?? null)
    return resolveEffectiveFormFieldConfig({
      tableKey,
      endpoint,
      routePath,
      menuCode,
      userId: effectiveUserId,
      allFields,
      requiredFields,
      defaultArchivedSet,
      globalMap: formGlobalMap.value,
      userMap: formUserMap.value,
      overrideMap: formOverrideMap.value
    })
  }

  const snapshotCacheFromCurrent = (overrides = {}) => {
    const next = {
      crud: overrides.crud ?? crudMap.value,
      global: overrides.global ?? globalFieldsMap.value,
      user: overrides.user ?? userFieldsMap.value,
      override: overrides.override ?? overrideFieldsMap.value,
      formGlobal: overrides.formGlobal ?? formGlobalMap.value,
      formUser: overrides.formUser ?? formUserMap.value,
      formOverride: overrides.formOverride ?? formOverrideMap.value
    }
    cachedState.value = next
    writeCachedSettings(next)
  }

  const persistChunkedPrefix = async (prefix, mapObj, scopeKey, { allowLocalFallback = false } = {}) => {
    isSaving.value = true
    lastError.value = null
    // Gene - Dec, 15, 2026: reset local-only flag before each persist attempt
    lastSaveWasLocalOnly.value = false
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

//       if (scopeKey === 'user') {
//         localUserFallback.value = null
//       }
//       optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
//       if (typeof window !== 'undefined') {
//         window.dispatchEvent(new CustomEvent('menu-table-settings-updated', { detail: { prefix, scopeKey } }))
//       }
//       return mapObj
//     } catch (err) {
//       optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
//       if (allowLocalFallback && scopeKey === 'user') {
//         localUserFallback.value = mapObj
//         snapshotCacheFromCurrent({ user: mapObj })
//         lastError.value = null
//         if (typeof window !== 'undefined') {
//           window.dispatchEvent(new CustomEvent('menu-table-settings-updated', { detail: { prefix, scopeKey, localOnly: true } }))
//         }
//         return mapObj
//       }

      // Gene - Dec, 15, 2026: support local user fallback for formUser alongside table column user scope
      // if (scopeKey === 'user') {
      //   localUserFallback.value = null
      // } else if (scopeKey === 'formUser') {
      //   localFormUserFallback.value = null
      // }
      // Gene - Dec, 15, 2026: clear stored local fallback after server save succeeds
      if (scopeKey === 'user') {
        localUserFallback.value = null
        writeLocalFallbackStorage(null, localFormUserFallback.value)
      } else if (scopeKey === 'formUser') {
        localFormUserFallback.value = null
        writeLocalFallbackStorage(localUserFallback.value, null)
      }
      optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('menu-table-settings-updated', { detail: { prefix, scopeKey } }))
      }
      return mapObj
    } catch (err) {
      optimisticByScope.value = { ...optimisticByScope.value, [scopeKey]: null }
      if (allowLocalFallback && (scopeKey === 'user' || scopeKey === 'formUser')) {
        // if (scopeKey === 'formUser') {
        //   localFormUserFallback.value = mapObj
        // } else {
        //   localUserFallback.value = mapObj
        // }
        // Gene - Dec, 15, 2026: persist local fallback to localStorage and mark save as local-only
        if (scopeKey === 'formUser') {
          localFormUserFallback.value = mapObj
        } else {
          localUserFallback.value = mapObj
        }
        writeLocalFallbackStorage(localUserFallback.value, localFormUserFallback.value)
        lastSaveWasLocalOnly.value = true
        snapshotCacheFromCurrent({ [scopeKey]: mapObj })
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

  // const saveFieldVisibility = async ({ scope = 'global', tableKey, endpoint, routePath, userId, hidden = [], shown = [] } = {}) => {
  // Gene - Dec, 15, 2026: support lockDefaults on table column saves so defaults can override global rules
  const saveFieldVisibility = async ({ scope = 'global', tableKey, endpoint, routePath, userId, hidden = [], shown = [], lockDefaults = false } = {}) => {
    const resolvedKey = resolveMenuTableKey({ tableKey, endpoint, routePath })
    if (!resolvedKey) throw new Error('Menu table key is required.')

    const { scopeKey, prefix, currentMap } = scopeDescriptor(scope)
    const nextMap = { ...currentMap }
    const mapEntryKey = scopeKey === 'global'
      ? resolvedKey
      : buildScopedFieldKey(userId ?? authStore.user?.id, resolvedKey)

    if (!mapEntryKey) throw new Error('User ID is required for user-scoped field visibility.')

    // const normalized = normalizeFieldVisibilityRule({ hidden, shown })
    // if (normalized.h.length === 0 && normalized.s.length === 0) {
    //   delete nextMap[mapEntryKey]
    // } else {
    //   const compact = {}
    //   if (normalized.h.length > 0) compact.h = normalized.h
    //   if (normalized.s.length > 0) compact.s = normalized.s
    //   nextMap[mapEntryKey] = compact
    // }
    const normalized = normalizeFieldVisibilityRule({ hidden, shown, lockDefaults })
    if (!hasFieldRuleEntries(normalized)) {
      delete nextMap[mapEntryKey]
    } else {
      const compact = {}
      if (normalized.h.length > 0) compact.h = normalized.h
      if (normalized.s.length > 0) compact.s = normalized.s
      if (normalized.d) compact.d = 1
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
      shown: [],
      lockDefaults: false
    })
  }

//   return {
//     crudMap,
//     globalFieldsMap,
//     userFieldsMap,
//     overrideFieldsMap,
//     isSaving,
//     lastError,
//     ensureLoaded,
//     getCrudPermissions,
//     getFieldVisibility,
//     saveCrudPermission,
//     saveCrudPermissionsBatch,
//     saveFieldVisibility,
//     clearFieldVisibility
//   }

  // Gene - Dec, 15, 2026: persist and clear per-table form field rules across global, per-user, and override scopes
  const formScopeDescriptor = (scope) => {
    const clean = String(scope || 'global').trim().toLowerCase()
    if (clean === 'override') {
      return {
        scopeKey: 'formOverride',
        prefix: MENU_FORM_OVERRIDE_PREFIX,
        currentMap: formOverrideMap.value
      }
    }
    if (clean === 'user') {
      return {
        scopeKey: 'formUser',
        prefix: MENU_FORM_USER_PREFIX,
        currentMap: formUserMap.value
      }
    }
    return {
      scopeKey: 'formGlobal',
      prefix: MENU_FORM_GLOBAL_PREFIX,
      currentMap: formGlobalMap.value
    }
  }

  const saveFormFieldConfig = async ({
    scope = 'global',
    tableKey,
    endpoint,
    routePath,
    userId,
    archived = [],
    unarchived = [],
    hidden = [],
    lockDefaults = false
  } = {}) => {
    const resolvedKey = resolveMenuTableKey({ tableKey, endpoint, routePath })
    if (!resolvedKey) throw new Error('Menu table key is required.')

    const { scopeKey, prefix, currentMap } = formScopeDescriptor(scope)
    const nextMap = { ...currentMap }
    const mapEntryKey = scopeKey === 'formGlobal'
      ? resolvedKey
      : buildScopedFieldKey(userId ?? authStore.user?.id, resolvedKey)

    if (!mapEntryKey) throw new Error('User ID is required for user-scoped form field rules.')

    const normalized = normalizeFormFieldRule({ a: archived, u: unarchived, h: hidden, l: lockDefaults })
    if (!hasFormRuleEntries(normalized)) {
      delete nextMap[mapEntryKey]
    } else {
      const compact = {}
      if (normalized.a.length > 0) compact.a = normalized.a
      if (normalized.u.length > 0) compact.u = normalized.u
      if (normalized.h.length > 0) compact.h = normalized.h
      if (normalized.l) compact.l = 1
      nextMap[mapEntryKey] = compact
    }

    return persistChunkedPrefix(prefix, nextMap, scopeKey, { allowLocalFallback: scopeKey === 'formUser' })
  }

  const clearFormFieldConfig = async ({ scope = 'global', tableKey, endpoint, routePath, userId } = {}) => {
    return saveFormFieldConfig({
      scope,
      tableKey,
      endpoint,
      routePath,
      userId,
      archived: [],
      unarchived: [],
      hidden: [],
      lockDefaults: false
    })
  }

  return {
    crudMap,
    globalFieldsMap,
    userFieldsMap,
    overrideFieldsMap,
    formGlobalMap,
    formUserMap,
    formOverrideMap,
    isSaving,
    lastError,
    // Gene - Dec, 15, 2026: expose local-only fallback flag for accurate save toasts
    lastSaveWasLocalOnly,
    ensureLoaded,
    getCrudPermissions,
    getFieldVisibility,
    getFormFieldConfig,
    saveCrudPermission,
    saveCrudPermissionsBatch,
    saveFieldVisibility,
    clearFieldVisibility,
    saveFormFieldConfig,
    clearFormFieldConfig
  }
})
