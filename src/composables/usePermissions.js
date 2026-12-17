import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useAuthStore } from '../stores/auth.js'
import apiClient from '../services/api.js'
import {
  ALL_MENU_CODES,
  MENU_CODE_TO_SERVER_KEY,
  SERVER_BACKED_MENU_CODES,
  PARENT_TO_CHILD_CODES,
  normalizeMenuName,
  resolveMenuCodesFromName,
  isSuperAdminName,
  extractExplicitMenuCode,
  getShortCodeForCatalogCode,
  MENU_CODE_MAP,
  // Gene - Dec, 12, 2026: exclude folder headers when computing unresolved leaf menus
  isParentMenu
} from '../constants/menuCatalog.js'
// Gene - Oct 13, 2026: Import access level code helpers and display formatters
import {
  getAccessLevelShortCode,
  getAccessLevelCode,
  hasAccessLevel,
  isSuperAdminAccessLevel,
  isAdminAccessLevel
} from '../constants/accessLevelCatalog.js'
// Gene - Dec, 11, 2026: role helper for Live/Staging quick-switch visibility
import { isEnvironmentSwitchAdminRole } from '../utils/appEnvironment.js'

// Gene - Oct, 16, 2026: Added client-side localStorage access level permission helpers for menus not yet seeded in backend /api/Menus
export const getClientAccessLevelMenuPermissions = () => {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem('client_access_level_menus') : null
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export const setClientAccessLevelMenuPermission = (accessLevelId, menuCodeOrShortCode, isLinked) => {
  try {
    if (typeof window === 'undefined') return
    const data = getClientAccessLevelMenuPermissions()
    const key = `${accessLevelId}_${menuCodeOrShortCode}`
    data[key] = !!isLinked
    window.localStorage.setItem('client_access_level_menus', JSON.stringify(data))
  } catch (e) {
    console.error('Failed to save client access level menu permission:', e)
  }
}

// Shared reactive state across all components
const allowedMenuCodes = ref(new Set())
const isLoadingPermissions = ref(false)
const hasLoadedOnce = ref(false)

// Live registry mappings: rebuilt from `/api/Menus` on every permission load.
// Database IDs can shift, get re-seeded or deleted, so everything resolves
// dynamically through parsed menu names.
const menuIdByServerKey = ref(new Map())
const serverKeyByMenuId = ref(new Map())
const menuIdToCodes = ref(new Map())
const codeToMenuIds = ref(new Map())
const menuIdToName = ref(new Map())

// Why the restricted fallback set was applied instead of stored permissions:
// 'error' = the access level API could not be reached / failed, 'empty' = the
// API responded but held no usable rows. `null` = real permissions are active.
const permissionsFallbackReason = ref(null)
const isApiDown = ref(false)
const apiErrorDetails = ref(null)

// Menu names present in `/api/Menus` that no catalog entry claims, and catalog
// entries that found no matching row. Surfaced for diagnostics.
const unmatchedServerMenus = ref([])
const unresolvedMenuCodes = ref([])

const unwrap = (val) => {
  if (!val) return []
  if (Array.isArray(val)) return val
  if (typeof val === 'object') {
    const key = Object.keys(val).find(k => Array.isArray(val[k]))
    if (key) return val[key]
  }
  return []
}

// The name of the user's access level, resolved from the API. Lets a level
// NAMED "Super Admin" stored under any ID (e.g. ID 3) still be treated as a super admin.
const resolvedLevelName = ref('')

// Everything below is module scope, not per-component: the route guard has to
// ask the same questions the sidebar does, and it runs outside any component.

const currentUser = () => useAuthStore().user

const userAccessLevel = computed(() => {
  const user = currentUser()
  return Number(user?.accesslevel_id || user?.accessLevelId || 0)
})

/**
 * Super Admin is decided by NAME, never by ID.
 *
 * The IDs are not stable — the client deletes and recreates access levels, and
 * the live data shows it: 28 AccesslevelMenu rows still point at level 1, a level
 * that no longer exists, and the current Super Admin sits at ID 3. Trusting
 * `id === 1 || id === 3` means the next re-seed hands the whole menu to whichever
 * level lands on that ID.
 *
 * The match is also a whole-name match (`isSuperAdminName`), not a substring one:
 * a substring test on 'super' gives "Supervisor" and "Superintendent" full access,
 * and a level named "Developer" is an ordinary level whose menus are granted row
 * by row like everyone else's.
 */
/*
const isSuperAdmin = computed(() => {
  const user = currentUser()
  return (
    isSuperAdminName(resolvedLevelName.value) ||
    isSuperAdminName(user?.role) ||
    isSuperAdminName(user?.accessLevelName)
  )
})
*/
// Gene - Oct 13, 2026: Enhanced Super Admin check using code matching (SA1 / super_admin) and name matching
const isSuperAdmin = computed(() => {
  const user = currentUser()
  return (
    isSuperAdminAccessLevel(resolvedLevelName.value) ||
    isSuperAdminAccessLevel(user) ||
    isSuperAdminName(resolvedLevelName.value) ||
    isSuperAdminName(user?.role) ||
    isSuperAdminName(user?.accessLevelName)
  )
})

const isAdmin = computed(() => {
  const user = currentUser()
  return isAdminAccessLevel(resolvedLevelName.value) || isAdminAccessLevel(user)
})

const canManageIntegrations = computed(() => {
  const authStore = useAuthStore()
  if (!authStore.isAuthenticated) return false
  return isSuperAdmin.value || isAdmin.value
})

// Gene - Oct 13, 2026: Reactive current user access level shortCode ('SA1') and code slug ('super_admin')
const currentAccessLevelCode = computed(() => {
  return getAccessLevelShortCode(resolvedLevelName.value || currentUser())
})

const currentAccessLevelSlug = computed(() => {
  return getAccessLevelCode(resolvedLevelName.value || currentUser())
})

/**
 * Flexible condition / if-statement helper for checking the current user's role:
 * E.g. if (hasRole('SA1', 'DEV1')) { ... }
 *      if (hasRole('billing_manager')) { ... }
 */
const hasRole = (...codes) => {
  return hasAccessLevel(resolvedLevelName.value || currentUser(), ...codes)
}

// Gene - Dec, 11, 2026: allow Super Admin, Developer, and Admin roles to switch between Live and Staging
const canSwitchEnvironment = computed(() => {
  const authStore = useAuthStore()
  if (!authStore.isAuthenticated) return false
  if (isSuperAdmin.value) return true
  const roleSource = resolvedLevelName.value || authStore.user
  return (
    hasRole('SA1', 'super_admin', 'DEV1', 'developer') ||
    isEnvironmentSwitchAdminRole(roleSource)
  )
})

// Fallback menu when no stored permissions are usable:
// When the API is down ('error'): only Settings (+ settings actions). Dashboard is strictly excluded.
// When the API is reachable but returns empty permissions ('empty'): Dashboard + Settings.
const buildFallbackMenuSet = (reason = permissionsFallbackReason.value) => {
  if (reason === 'error' || isApiDown.value) {
    return new Set(['settings', 'settings.theme', 'settings.modify-password', 'settings.unmask-password'])
  }
  return new Set(['dashboard', 'dashboard.main', 'dashboard.accounting', 'settings', 'settings.theme'])
}

/**
 * Adopt the server's CURRENT idea of this user before resolving permissions.
 *
 * The stored session is a login-time snapshot: change a user's access level on
 * the User screen and, without this, their menu stays whatever it was when they
 * logged in — through any number of reloads — until they log out. Re-reading
 * `/Users/{id}` here makes the level change land on the next permission load
 * instead. A failed read keeps the snapshot: offline must not demote anyone
 * to the fallback menu by accident.
 */
const refreshUserFromServer = async () => {
  const authStore = useAuthStore()
  const userId = Number(authStore.user?.id || 0)
  if (!userId) return

  try {
    const row = await apiClient.get(`/Users/${userId}`, { cancelOnNavigate: false })
    const fresh = Number(row?.accesslevel_id ?? row?.accessLevelId ?? 0)
    if (fresh > 0 && fresh !== Number(authStore.user?.accesslevel_id || 0)) {
      // The stored level name/role belongs to the old level — drop them so the
      // super-admin test cannot answer from stale data while the new name loads.
      resolvedLevelName.value = ''
      authStore.updateUser({ accesslevel_id: fresh, role: undefined, accessLevelName: undefined })
    }
    // Gene - Nov, 11, 2026: Sync user profile fields (fname, lname, username, email) from /Users/{id} into authStore.user so processedBy, modifiedBy, and userEmail audit fields resolve accurately from the logged-in user
    if (row && typeof row === 'object') {
      const profilePatch = {}
      if (row.fname && row.fname !== authStore.user?.fname) profilePatch.fname = row.fname
      if (row.lname && row.lname !== authStore.user?.lname) profilePatch.lname = row.lname
      if (row.username && row.username !== authStore.user?.username) profilePatch.username = row.username
      if (row.email && row.email !== authStore.user?.email) profilePatch.email = row.email
      if (Object.keys(profilePatch).length > 0) {
        authStore.updateUser(profilePatch)
      }
    }
  } catch {
    // Keep the snapshot — the API being unreachable is already handled downstream.
  }
}

const resolveLevelName = async () => {
  const levelId = userAccessLevel.value
  const user = currentUser()
  if (user?.role || user?.accessLevelName) {
    resolvedLevelName.value = String(user.role || user.accessLevelName)
  }

  if (!levelId) return

  try {
    const level = await apiClient.get(`/AccessLevel/${levelId}`, { cancelOnNavigate: false })
    const name = String(level?.name || level?.Name || level?.data?.name || '')
    if (name) {
      resolvedLevelName.value = name
      return
    }
  } catch {
    // Endpoint fallback
  }

  try {
    const levels = await apiClient.get('/AccessLevel', { cancelOnNavigate: false })
    const arr = unwrap(levels)
    const matched = arr.find(l => Number(l.id || l.Id) === levelId)
    if (matched && (matched.name || matched.Name)) {
      resolvedLevelName.value = String(matched.name || matched.Name)
    }
  } catch {
    // Retain existing name
  }
}

/**
 * Pull `/api/Menus` and index it by intelligently parsed name.
 * Maps live row IDs to catalog codes and vice versa.
 */
const loadMenuRegistry = async () => {
  let rows = []
  try {
    rows = unwrap(await apiClient.get('/Menus', { cancelOnNavigate: false }))
    isApiDown.value = false
    apiErrorDetails.value = null
  } catch (err) {
    isApiDown.value = true
    apiErrorDetails.value = {
      message: err.message || 'API server unreachable',
      status: err.status || 0,
      url: err.url || '/api/Menus',
      // baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'https://103.249.198.50:8090',
      // Gene - Oct 5, 2026: Updated fallback API URL to https://admin.switchfiber.ph
      // baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'https://admin.switchfiber.ph',
      // Gene - Dec, 7, 2026: fall back to api.switchfiber.ph for API error details
      baseURL: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || 'https://api.switchfiber.ph',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    }
    menuIdByServerKey.value = new Map()
    serverKeyByMenuId.value = new Map()
    menuIdToCodes.value = new Map()
    codeToMenuIds.value = new Map()
    menuIdToName.value = new Map()
    return false
  }

  const byKey = new Map()
  const byId = new Map()
  const idToCodesMap = new Map()
  const codeToIdsMap = new Map()
  const idToNameMap = new Map()

  rows.forEach(row => {
    const id = Number(row?.id ?? row?.Id)
    const rawName = String(row?.name ?? row?.Name ?? '').trim()
    const key = normalizeMenuName(rawName)
    if (!key || isNaN(id) || id <= 0) return

    if (!byKey.has(key) || byKey.get(key) > id) byKey.set(key, id)
    byId.set(id, key)
    idToNameMap.set(id, rawName)

    // Intelligently parse and resolve codes for this row name.
    // Prioritize explicit code in name (e.g. "Main Dashboard (MD1)" -> "dashboard.main")
    const explicitCode = extractExplicitMenuCode(rawName)
    const codes = explicitCode 
      ? [explicitCode] 
      : resolveMenuCodesFromName(rawName, { expandChildren: false })
    idToCodesMap.set(id, codes)

    codes.forEach(code => {
      if (!codeToIdsMap.has(code)) codeToIdsMap.set(code, [])
      codeToIdsMap.get(code).push(id)
      const shortCode = getShortCodeForCatalogCode(code)
      if (shortCode) {
        if (!codeToIdsMap.has(shortCode)) codeToIdsMap.set(shortCode, [])
        codeToIdsMap.get(shortCode).push(id)
      }
    })
  })

  menuIdByServerKey.value = byKey
  serverKeyByMenuId.value = byId
  menuIdToCodes.value = idToCodesMap
  codeToMenuIds.value = codeToIdsMap
  menuIdToName.value = idToNameMap

  // Diagnostics
  const matchedServerNames = new Set()
  rows.forEach(r => {
    const name = String(r?.name ?? r?.Name ?? '').trim()
    const codes = resolveMenuCodesFromName(name)
    if (codes.length > 0) matchedServerNames.add(name)
  })

  unmatchedServerMenus.value = rows
    .map(r => String(r?.name ?? r?.Name ?? '').trim())
    .filter(name => name && !matchedServerNames.has(name))

  // unresolvedMenuCodes.value = SERVER_BACKED_MENU_CODES
  //   .filter(code => !codeToIdsMap.has(code))
  // Gene - Dec, 12, 2026: ignore parent folder groups because /api/Menus only stores leaf screens
  unresolvedMenuCodes.value = SERVER_BACKED_MENU_CODES
    .filter(code => !isParentMenu(code) && !codeToIdsMap.has(code))

  return idToCodesMap.size > 0 || rows.length > 0
}

/** The `/api/Menus` id currently representing this code, or null. */
const serverIdForCode = (code) => {
  const ids = codeToMenuIds.value.get(code)
  if (ids && ids.length > 0) return ids[0]
  const key = MENU_CODE_TO_SERVER_KEY.get(code)
  if (!key) return null
  const id = menuIdByServerKey.value.get(key)
  return id === undefined ? null : id
}

// The in-flight load, so the route guard can wait for the answer instead of
// deciding against a half-built permission set. Cleared when the load settles.
let pendingFetch = null

const runFetch = async () => {
  const authStore = useAuthStore()
  if (!authStore.isAuthenticated) {
    allowedMenuCodes.value = new Set()
    permissionsFallbackReason.value = null
    hasLoadedOnce.value = true
    return
  }

  isLoadingPermissions.value = true
  try {
    await refreshUserFromServer()
    await resolveLevelName()

    const registryLoaded = await loadMenuRegistry()
    if (!registryLoaded) {
      isApiDown.value = true
      allowedMenuCodes.value = buildFallbackMenuSet('error')
      permissionsFallbackReason.value = 'error'
      return
    }

    isApiDown.value = false
    apiErrorDetails.value = null

    // Super Admin has every menu by definition when the API is online
    if (isSuperAdmin.value) {
      allowedMenuCodes.value = new Set(ALL_MENU_CODES)
      permissionsFallbackReason.value = null
      return
    }

    // const levelId = userAccessLevel.value
    // const requests = []
    // if (levelId) {
    //   requests.push(apiClient.get(`/AccesslevelMenu/${levelId}`, { cancelOnNavigate: false }))
    //   requests.push(apiClient.get(`/AccessLevelMenu/${levelId}`, { cancelOnNavigate: false }))
    // }
    // requests.push(apiClient.get('/AccesslevelMenu', { cancelOnNavigate: false }))
    // requests.push(apiClient.get('/AccessLevelMenu', { cancelOnNavigate: false }))
    //
    // const responses = await Promise.allSettled(requests)
    // const anyFulfilled = responses.some(r => r.status === 'fulfilled')
    // const combined = []
    // responses.forEach(r => {
    //   if (r.status === 'fulfilled') {
    //     const arr = unwrap(r.value)
    //     if (Array.isArray(arr)) combined.push(...arr)
    //   }
    // })
    // Gene - Dec, 12, 2026: query /AccesslevelMenu once instead of firing 4 requests with 204s on /{levelId}
    const levelId = userAccessLevel.value
    let anyFulfilled = false
    let combined = []
    try {
      const res = await apiClient.get('/AccesslevelMenu', { cancelOnNavigate: false })
      anyFulfilled = true
      const arr = unwrap(res)
      if (Array.isArray(arr)) combined = arr
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status === 404) {
        try {
          const fallbackRes = await apiClient.get('/AccessLevelMenu', { cancelOnNavigate: false })
          anyFulfilled = true
          const arr = unwrap(fallbackRes)
          if (Array.isArray(arr)) combined = arr
        } catch {
          // Leave anyFulfilled false so offline fallback applies below
        }
      }
    }

    const targetIdStr = String(levelId).trim()
    const grantedIds = combined
      .filter(r => {
        if (!r || typeof r !== 'object') return false
        const accId = String(r.accessLevelId ?? r.accesslevel_id ?? r.AccessLevelId ?? '').trim()
        return !accId || accId === targetIdStr
      })
      .map(r => Number(r.menuId ?? r.menu_id ?? r.MenuId))
      .filter(id => !isNaN(id) && id > 0)

    if (grantedIds.length > 0) {
      const allowed = new Set()

      // Turn granted menu IDs into their resolved catalog codes via name parsing
      grantedIds.forEach(id => {
        const codes = menuIdToCodes.value.get(id)
        if (codes && codes.length > 0) {
          codes.forEach(code => {
            allowed.add(code)
            const shortCode = getShortCodeForCatalogCode(code)
            if (shortCode) allowed.add(shortCode)
            // If a parent category is granted, only auto-grant children that do NOT
            // have their own separate row in /api/Menus (like status tabs in Service Orders).
            // Any child that HAS its own row in /api/Menus must be granted via its own row.
            if (PARENT_TO_CHILD_CODES.has(code)) {
              PARENT_TO_CHILD_CODES.get(code).forEach(child => {
                if (!codeToMenuIds.value.has(child)) {
                  allowed.add(child)
                  const childShort = getShortCodeForCatalogCode(child)
                  if (childShort) allowed.add(childShort)
                }
              })
            }
          })
        } else {
          // Fallback via normalized server key
          const key = serverKeyByMenuId.value.get(id)
          if (key) {
            const matched = resolveMenuCodesFromName(key, { expandChildren: false })
            matched.forEach(c => allowed.add(c))
          }
        }
      })

      // Screens with no serverMenu row in the catalog are client features
      // granted unless explicitly denied
      /*
      ALL_MENU_CODES.forEach(code => {
        if (!MENU_CODE_TO_SERVER_KEY.has(code) && !codeToMenuIds.value.has(code)) {
          allowed.add(code)
        }
      })
      */
      // Gene - Oct, 16, 2026: Auto-grant client catalog menus (Promo, Inventory Category, Inventory Item, Inventory Logs) and support client localStorage permission overrides
      const clientPerms = getClientAccessLevelMenuPermissions()
      ALL_MENU_CODES.forEach(code => {
        if (!codeToMenuIds.value.has(code)) {
          const shortCode = getShortCodeForCatalogCode(code)
          const keyByCode = `${levelId}_${code}`
          const keyByShort = shortCode ? `${levelId}_${shortCode}` : null
          const explicit = (keyByShort && clientPerms[keyByShort] !== undefined)
            ? clientPerms[keyByShort]
            : clientPerms[keyByCode]

          if (explicit === true) {
            allowed.add(code)
            if (shortCode) allowed.add(shortCode)
          } else if (explicit === false) {
            // Explicitly unlinked/denied for this access level in client configuration
          } else {
            // Default permission grant when no explicit toggle override exists:
            // 1. Super Admin or Developer (DEV1 / id 4) gets all client features
            // 2. Or if the user has access to sibling menus in the same category
            const isDevOrAdmin = isSuperAdmin.value || Number(levelId) === 4 || hasRole('DEV1', 'developer', 'SA1', 'superadmin')
            let belongsToParent = false
            let hasSiblingAccess = false
            for (const [, children] of PARENT_TO_CHILD_CODES.entries()) {
              if (children.includes(code)) {
                belongsToParent = true
                hasSiblingAccess = children.some(sibling => allowed.has(sibling))
                break
              }
            }

            const hasInventoryRoleOrLegacy = code.startsWith('inventory.') && (
              hasRole('WIO1', 'warehouse_inventory_officer', 'ADM1', 'admin', 'NOC1', 'FPE1', 'ACO1') ||
              ['file-maintenance.inventory-category', 'file-maintenance.inventory-item', 'file-maintenance.inventory-logs'].some(c => allowed.has(c))
            )

            if (isDevOrAdmin || hasSiblingAccess || !belongsToParent || hasInventoryRoleOrLegacy) {
              allowed.add(code)
              if (shortCode) allowed.add(shortCode)
            }
          }
        }
      })

      allowedMenuCodes.value = allowed
      permissionsFallbackReason.value = null
    } else {
      allowedMenuCodes.value = buildFallbackMenuSet()
      permissionsFallbackReason.value = anyFulfilled ? 'empty' : 'error'
    }
  } catch (err) {
    console.warn('[usePermissions] Error fetching access level permissions:', err)
    allowedMenuCodes.value = buildFallbackMenuSet()
    permissionsFallbackReason.value = 'error'
  } finally {
    isLoadingPermissions.value = false
    hasLoadedOnce.value = true
  }
}

const fetchPermissions = () => {
  const run = runFetch().finally(() => {
    if (pendingFetch === run) pendingFetch = null
  })
  pendingFetch = run
  return run
}

/**
 * Resolve to the current permission set, starting a load if none has happened.
 * The route guard awaits this: deciding access against an unloaded set would let
 * every first navigation through.
 */
export const ensurePermissionsLoaded = async () => {
  if (pendingFetch) return pendingFetch
  if (!hasLoadedOnce.value) return fetchPermissions()
  return Promise.resolve()
}

export const canAccess = (code) => {
  if (!code) return false

  // If API is down, only Settings and its sub-controls are accessible
  if (isApiDown.value) {
    return code === 'settings' || (typeof code === 'string' && code.startsWith('settings.'))
  }

  // Home (landing) is always accessible to all authenticated users and is excluded from the menu list
  if (code === 'landing') return true
  if (code === 'H1') return true

  // Resolve canonical code and shortCode via MENU_CODE_MAP
  const norm = normalizeMenuName(code)
  const canonicalCode = MENU_CODE_MAP.get(norm) || code
  const shortCode = getShortCodeForCatalogCode(canonicalCode)

  // Access Level management is always reachable for a Super Admin
  if ((canonicalCode === 'users-management.access-level' || code === 'AL1') && isSuperAdmin.value) return true

  // Super Admin has full access when online
  if (isSuperAdmin.value) return true

  // Parent categories automatically inherit access if at least one child submenu is permitted
  if (PARENT_TO_CHILD_CODES.has(code)) {
    const children = PARENT_TO_CHILD_CODES.get(code)
    if (children && children.length > 0) {
      return children.some(childCode => canAccess(childCode))
    }
  }
  if (PARENT_TO_CHILD_CODES.has(canonicalCode)) {
    const children = PARENT_TO_CHILD_CODES.get(canonicalCode)
    if (children && children.length > 0) {
      return children.some(childCode => canAccess(childCode))
    }
  }

  if (hasLoadedOnce.value) {
    return (
      allowedMenuCodes.value.has(canonicalCode) ||
      (shortCode && allowedMenuCodes.value.has(shortCode)) ||
      allowedMenuCodes.value.has(code)
    )
  }
  return true
}


// export { isApiDown, apiErrorDetails }
// Gene - Dec, 11, 2026: export canSwitchEnvironment at module scope so auth banner reads it without re-fetching permissions
export { isApiDown, apiErrorDetails, canSwitchEnvironment, isSuperAdmin }

const handleUpdateEvent = (event) => {
  if (event?.detail && typeof event.detail === 'object') {
    const { accessLevelId, menuId, menuName, linked } = event.detail
    if (Number(accessLevelId) !== userAccessLevel.value) return

    let codes = []
    if (menuName) {
      const explicitCode = extractExplicitMenuCode(menuName)
      codes = explicitCode ? [explicitCode] : resolveMenuCodesFromName(menuName, { expandChildren: false })
    } else if (menuId && menuIdToCodes.value.has(Number(menuId))) {
      codes = menuIdToCodes.value.get(Number(menuId))
    } else {
      const key = serverKeyByMenuId.value.get(Number(menuId))
      if (key) {
        const explicitCode = extractExplicitMenuCode(key)
        codes = explicitCode ? [explicitCode] : resolveMenuCodesFromName(key, { expandChildren: false })
      }
    }

    if (!codes || !codes.length) return

    const nextSet = new Set(allowedMenuCodes.value)
    codes.forEach(code => {
      const shortCode = getShortCodeForCatalogCode(code)
      if (linked) {
        nextSet.add(code)
        if (shortCode) nextSet.add(shortCode)
        if (PARENT_TO_CHILD_CODES.has(code)) {
          PARENT_TO_CHILD_CODES.get(code).forEach(child => {
            if (!codeToMenuIds.value.has(child)) {
              nextSet.add(child)
              const childShort = getShortCodeForCatalogCode(child)
              if (childShort) nextSet.add(childShort)
            }
          })
        }
      } else {
        nextSet.delete(code)
        if (shortCode) nextSet.delete(shortCode)
        if (PARENT_TO_CHILD_CODES.has(code)) {
          PARENT_TO_CHILD_CODES.get(code).forEach(child => {
            if (!codeToMenuIds.value.has(child)) {
              nextSet.delete(child)
              const childShort = getShortCodeForCatalogCode(child)
              if (childShort) nextSet.delete(childShort)
            }
          })
        }
      }
    })
    allowedMenuCodes.value = nextSet
  }
}

export function usePermissions() {
  const authStore = useAuthStore()

  const canAccessSettings = computed(() => canAccess('settings'))
  const canAccessTheme = computed(() => canAccess('settings.theme'))
  const canAccessModifyPassword = computed(() => canAccess('settings.modify-password'))
  const canAccessUnmaskPassword = computed(() => canAccess('settings.unmask-password'))

  // The User screen announces a save of the logged-in user's own row; the whole
  // permission pipeline reruns so a changed access level takes effect right away.
  const handleOwnUserSaved = () => fetchPermissions()

  onMounted(() => {
    if (!hasLoadedOnce.value) {
      fetchPermissions()
    }
    window.addEventListener('accesslevelmenu-updated', handleUpdateEvent)
    window.addEventListener('current-user-updated', handleOwnUserSaved)
  })

  onUnmounted(() => {
    window.removeEventListener('accesslevelmenu-updated', handleUpdateEvent)
    window.removeEventListener('current-user-updated', handleOwnUserSaved)
  })

  watch(() => authStore.user, () => {
    fetchPermissions()
  }, { deep: true })

  return {
    allowedMenuCodes,
    isLoadingPermissions,
    hasLoadedPermissions: hasLoadedOnce,
    permissionsFallbackReason,
    isApiDown,
    apiErrorDetails,
    retryConnection: fetchPermissions,
    unmatchedServerMenus,
    unresolvedMenuCodes,
    isSuperAdmin,
    isAdmin,
    canManageIntegrations,
    fetchPermissions,
    serverIdForCode,
    canAccess,
    canAccessSettings,
    canAccessTheme,
    canAccessModifyPassword,
    canAccessUnmaskPassword,
    // Gene - Oct 13, 2026: Export reactive access level short code, code slug, and flexible condition checker
    currentAccessLevelCode,
    currentAccessLevelSlug,
    hasRole,
    hasAccessLevel,
    // Gene - Oct, 16, 2026: Export client access level menu permission helpers
    getClientAccessLevelMenuPermissions,
    setClientAccessLevelMenuPermission,
    // Gene - Dec, 11, 2026: expose quick-switch role gate from usePermissions
    canSwitchEnvironment
  }
}
