import { menuCodeForPath, normalizeMenuName, resolveMenuCodesFromName } from '../constants/menuCatalog.js'
// Gene - Dec, 15, 2026: reuse built-in archive sets as defaults when resolving per-table form rules
import { getArchivedFieldSet } from './formFieldArchive.js'

export const MENU_CRUD_CONFIG_PREFIX = 'MENU_CRUD_PERM'
export const MENU_FIELD_GLOBAL_PREFIX = 'MENU_FLD_GLOB'
export const MENU_FIELD_USER_PREFIX = 'MENU_FLD_USR'
export const MENU_FIELD_OVERRIDE_PREFIX = 'MENU_FLD_OVR'
// Gene - Dec, 15, 2026: store per-table form field rules (active/archived/hidden) across global, user, and override scopes
export const MENU_FORM_GLOBAL_PREFIX = 'MENU_FRM_GLOB'
export const MENU_FORM_USER_PREFIX = 'MENU_FRM_USR'
export const MENU_FORM_OVERRIDE_PREFIX = 'MENU_FRM_OVR'
export const MENU_TABLE_SETTINGS_STORAGE_KEY = 'sfa_menu_table_settings_v1'
// Gene - Dec, 15, 2026: persist per-user local fallback and mark custom/read-only tables for settings tabs
export const MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY = 'sfa_menu_table_local_fallback_v1'
export const CUSTOM_LAYOUT_TABLE_KEYS = Object.freeze(['status', 'teams'])
export const READ_ONLY_TABLE_KEYS = Object.freeze(['subscribers'])

export const MENU_TABLE_CATALOG = Object.freeze([
  {
    key: 'applications',
    menuCode: 'application.all',
    label: 'Applications',
    endpoint: 'Applications',
    route: '/application',
    aliases: ['applications', 'all application', 'application', 'aa1', 'ip1', 'd1', 'ap1', 'application.in-progress', 'application.done', 'application.approved']
  },
  {
    key: 'job_orders',
    menuCode: 'job-orders.all',
    label: 'Job Orders',
    endpoint: 'JobOrders',
    route: '/job-orders',
    aliases: ['job orders', 'all job orders', 'job order', 'ajo1', 'joip1', 'joc1', 'joa1', 'job-orders.in-progress', 'job-orders.completed', 'job-orders.activated']
  },
  {
    key: 'service_orders',
    menuCode: 'service-orders.all',
    label: 'Service Orders',
    endpoint: 'ServiceOrders',
    route: '/service-orders',
    aliases: ['service orders', 'all service orders', 'service order', 'aso1', 'ip2', 'sos1', 'd2', 'service-orders.in-progress', 'service-orders.scheduled', 'service-orders.done']
  },
  {
    key: 'subscribers',
    menuCode: 'subscribers.list',
    label: 'Subscribers',
    endpoint: 'RadiusUser',
    route: '/subscribers',
    aliases: ['subscribers', 'radiususer', 'radiususers', 'disconnection', 'subs1', 'dis1', 'sub1']
  },
  {
    key: 'billing',
    menuCode: 'transaction.billing',
    label: 'Billing',
    endpoint: 'BillingDetails',
    route: '/billing',
    aliases: ['billing', 'billingdetails', 'bil1']
  },
  {
    key: 'invoices',
    menuCode: 'transaction.invoice',
    label: 'Invoices',
    endpoint: 'Invoice',
    route: '/invoice',
    aliases: ['invoice', 'invoices', 'inv1']
  },
  {
    key: 'payments',
    menuCode: 'transaction.payments',
    label: 'Payments',
    endpoint: 'Payments',
    route: '/payments',
    aliases: ['payments', 'payment', 'pay1']
  },
  {
    key: 'payment_methods',
    menuCode: 'transaction.payment-methods',
    label: 'Payment Methods',
    endpoint: 'PaymentMethods',
    route: '/payment-methods',
    aliases: ['payment methods', 'paymentmethods', 'paymentmethod', 'pm1']
  },
  {
    key: 'payment_types',
    menuCode: 'transaction.payment-types',
    label: 'Payment Types',
    endpoint: 'PaymentTypes',
    route: '/payment-types',
    aliases: ['payment types', 'paymenttypes', 'paymenttype', 'pt1']
  },
  {
    key: 'discounts',
    menuCode: 'file-maintenance.discounts',
    label: 'Discounts',
    endpoint: 'Discounts',
    route: '/discounts',
    aliases: ['discounts', 'discount', 'disc1']
  },
  {
    key: 'discount_types',
    menuCode: 'file-maintenance.discount-types',
    label: 'Discount Types',
    endpoint: 'DiscountTypes',
    route: '/discount-types',
    aliases: ['discount types', 'discounttypes', 'discounttype', 'dt1']
  },
  {
    key: 'promotions',
    menuCode: 'file-maintenance.promo',
    label: 'Promotions',
    endpoint: 'Promotions',
    route: '/promo',
    aliases: ['promotions', 'promo', 'pr1']
  },
  {
    key: 'plans',
    menuCode: 'file-maintenance.plan',
    label: 'Plans',
    endpoint: 'Plans',
    route: '/plan',
    aliases: ['plans', 'plan', 'pl1']
  },
  {
    key: 'lcp_nap_locations',
    menuCode: 'lcp-nap-locations.records',
    label: 'LCP NAP Records',
    endpoint: 'LCPNapLocations',
    route: '/lcp-nap-locations/records',
    aliases: ['lcp nap records', 'lcpnaplocations', 'lnr1', 'lcpnapr']
  },
  {
    key: 'lcps',
    menuCode: 'file-maintenance.lcp',
    label: 'LCP',
    endpoint: 'Lcps',
    route: '/lcp',
    aliases: ['lcp', 'lcps', 'lcp1']
  },
  {
    key: 'lcpnaps',
    menuCode: 'file-maintenance.lcnap',
    label: 'LCNAP',
    endpoint: 'Lcpnaps',
    route: '/lcnap',
    aliases: ['lcnap', 'lcpnaps', 'lcnap1']
  },
  {
    key: 'lcpnapports',
    menuCode: 'file-maintenance.lcnap-port',
    label: 'LCNAP Port',
    endpoint: 'Lcpnapports',
    route: '/lcnap_port',
    aliases: ['lcnap port', 'lcpnapports', 'lnp1']
  },
  {
    key: 'naps',
    menuCode: 'file-maintenance.nap',
    label: 'NAP',
    endpoint: 'Naps',
    route: '/nap',
    aliases: ['nap', 'naps', 'nap1']
  },
  {
    key: 'ports',
    menuCode: 'file-maintenance.port',
    label: 'Port',
    endpoint: 'Ports',
    route: '/port',
    aliases: ['port', 'ports', 'p1']
  },
  {
    key: 'vlans',
    menuCode: 'file-maintenance.vlan',
    label: 'VLAN',
    endpoint: 'Vlans',
    route: '/vlan',
    aliases: ['vlan', 'vlans', 'v1']
  },
  {
    key: 'routers',
    menuCode: 'file-maintenance.router',
    label: 'Router',
    endpoint: 'Routers',
    route: '/router',
    aliases: ['router', 'routers', 'r1']
  },
  {
    key: 'users',
    menuCode: 'users-management.user',
    label: 'Users',
    endpoint: 'Users',
    route: '/user',
    aliases: ['user', 'users', 'u1']
  },
  {
    key: 'tech',
    menuCode: 'users-management.tech',
    label: 'Technicians',
    endpoint: 'Users',
    route: '/tech',
    aliases: ['tech', 'techs', 'technician', 'technicians', 'tech1']
  },
  {
    key: 'access_level',
    menuCode: 'users-management.access-level',
    label: 'Access Level',
    endpoint: 'AccessLevel',
    route: '/access_level',
    aliases: ['access level', 'accesslevel', 'al1']
  },
  {
    key: 'menus',
    menuCode: 'menus',
    label: 'Menus',
    endpoint: 'Menus',
    route: '/menu',
    aliases: ['menu', 'menus']
  },
  {
    key: 'access_level_menu',
    menuCode: 'access_level_menu',
    label: 'Access Level Menu',
    endpoint: 'AccesslevelMenu',
    route: '/access_level_menu',
    aliases: ['access level menu', 'accesslevelmenu']
  },
  {
    key: 'status',
    menuCode: 'file-maintenance.status',
    label: 'Status',
    endpoint: 'Status',
    route: '/status',
    aliases: ['status', 'statuses', 'st1']
  },
  {
    key: 'teams',
    menuCode: 'users-management.teams',
    label: 'Teams',
    endpoint: 'Teams',
    route: '/teams',
    aliases: ['team', 'teams', 'tm1']
  },
  {
    key: 'inventory_category',
    menuCode: 'file-maintenance.inventory-category',
    label: 'Inventory Category',
    endpoint: 'InventoryCategory',
    route: '/inventory-category',
    aliases: ['inventory category', 'inventorycategory', 'ic1']
  },
  {
    key: 'inventory_item',
    menuCode: 'file-maintenance.inventory-item',
    label: 'Inventory Item',
    endpoint: 'InventoryItem',
    route: '/inventory-item',
    aliases: ['inventory item', 'inventoryitem', 'ii1']
  },
  {
    key: 'inventory_logs',
    menuCode: 'file-maintenance.inventory-logs',
    label: 'Inventory Logs',
    endpoint: 'InventoryLogs',
    route: '/inventory-logs',
    aliases: ['inventory logs', 'inventorylogs', 'il1']
  }
])

const TABLE_BY_KEY = new Map(MENU_TABLE_CATALOG.map((entry) => [entry.key, entry]))

const TABLE_BY_MENU_CODE = new Map()
for (const entry of MENU_TABLE_CATALOG) {
  TABLE_BY_MENU_CODE.set(entry.menuCode.toLowerCase(), entry.key)
  for (const alias of entry.aliases || []) {
    if (alias.includes('.') || alias.includes('-')) {
      TABLE_BY_MENU_CODE.set(alias.toLowerCase(), entry.key)
    }
  }
}

const ENDPOINT_TOKEN_TO_KEY = new Map([
  ['applications', 'applications'],
  ['application', 'applications'],
  ['joborders', 'job_orders'],
  ['joborder', 'job_orders'],
  ['serviceorders', 'service_orders'],
  ['serviceorder', 'service_orders'],
  ['radiususer', 'subscribers'],
  ['radiususers', 'subscribers'],
  ['billingdetails', 'billing'],
  ['billing', 'billing'],
  ['invoice', 'invoices'],
  ['invoices', 'invoices'],
  ['payments', 'payments'],
  ['payment', 'payments'],
  ['paymentmethods', 'payment_methods'],
  ['paymentmethod', 'payment_methods'],
  ['paymenttypes', 'payment_types'],
  ['paymenttype', 'payment_types'],
  ['discounts', 'discounts'],
  ['discount', 'discounts'],
  ['discounttypes', 'discount_types'],
  ['discounttype', 'discount_types'],
  ['promotions', 'promotions'],
  ['promo', 'promotions'],
  ['plans', 'plans'],
  ['plan', 'plans'],
  ['lcpnaplocations', 'lcp_nap_locations'],
  ['lcps', 'lcps'],
  ['lcp', 'lcps'],
  ['lcpnaps', 'lcpnaps'],
  ['lcnap', 'lcpnaps'],
  ['lcpnapports', 'lcpnapports'],
  ['lcnapports', 'lcpnapports'],
  ['lcnapport', 'lcpnapports'],
  ['naps', 'naps'],
  ['nap', 'naps'],
  ['ports', 'ports'],
  ['port', 'ports'],
  ['vlans', 'vlans'],
  ['vlan', 'vlans'],
  ['routers', 'routers'],
  ['router', 'routers'],
  ['users', 'users'],
  ['user', 'users'],
  ['tech', 'tech'],
  ['techs', 'tech'],
  ['accesslevel', 'access_level'],
  ['accesslevels', 'access_level'],
  ['menus', 'menus'],
  ['menu', 'menus'],
  ['accesslevelmenu', 'access_level_menu'],
  ['status', 'status'],
  ['statuses', 'status'],
  ['teams', 'teams'],
  ['team', 'teams'],
  ['inventorycategory', 'inventory_category'],
  ['inventoryitem', 'inventory_item'],
  ['inventorylogs', 'inventory_logs']
])

const ROUTE_RULES = [
  [/^\/disconnection(?:\/|$)/, 'subscribers'],
  [/^\/subscribers?(?:\/|$)/, 'subscribers'],
  [/^\/tech(?:s|nicians)?(?:\/|$)/, 'tech'],
  [/^\/users?(?:\/|$)/, 'users'],
  [/^\/applications?(?:_list)?(?:\/|$)/, 'applications'],
  [/^\/job[-_]orders?(?:\/|$)/, 'job_orders'],
  [/^\/service[-_]orders?(?:\/|$)/, 'service_orders'],
  [/^\/lcp-nap-locations\/records(?:\/|$)/, 'lcp_nap_locations'],
  [/^\/lcnap_port(?:\/|$)/, 'lcpnapports'],
  [/^\/lcnap(?:\/|$)/, 'lcpnaps'],
  [/^\/lcp(?:\/|$)/, 'lcps'],
  [/^\/nap(?:\/|$)/, 'naps'],
  [/^\/port(?:\/|$)/, 'ports'],
  [/^\/vlan(?:\/|$)/, 'vlans'],
  [/^\/router(?:\/|$)/, 'routers'],
  [/^\/plans?(?:\/|$)/, 'plans'],
  [/^\/payment[-_]?methods?(?:\/|$)/, 'payment_methods'],
  [/^\/payment[-_]?types?(?:\/|$)/, 'payment_types'],
  [/^\/payments?(?:\/|$)/, 'payments'],
  [/^\/billing(?:\/|$)/, 'billing'],
  [/^\/invoices?(?:\/|$)/, 'invoices'],
  [/^\/discount[-_]?types?(?:\/|$)/, 'discount_types'],
  [/^\/discounts?(?:\/|$)/, 'discounts'],
  [/^\/promo(?:tions)?(?:\/|$)/, 'promotions'],
  [/^\/access_level_menu(?:\/|$)/, 'access_level_menu'],
  [/^\/access_level(?:\/|$)/, 'access_level'],
  [/^\/menu(?:\/|$)/, 'menus'],
  [/^\/status(?:es)?(?:\/|$)/, 'status'],
  [/^\/teams?(?:\/|$)/, 'teams'],
  [/^\/inventory[-_]category(?:\/|$)/, 'inventory_category'],
  [/^\/inventory[-_]item(?:\/|$)/, 'inventory_item'],
  [/^\/inventory[-_]logs(?:\/|$)/, 'inventory_logs']
]

export function getMenuTableEntry(key) {
  if (!key) return null
  return TABLE_BY_KEY.get(String(key).trim().toLowerCase()) || null
}

function resolveKeyFromMenuCode(menuCode) {
  const code = String(menuCode || '').trim().toLowerCase()
  if (!code) return null
  if (TABLE_BY_MENU_CODE.has(code)) return TABLE_BY_MENU_CODE.get(code)
  if (code.startsWith('application.')) return 'applications'
  if (code.startsWith('job-orders.')) return 'job_orders'
  if (code.startsWith('service-orders.')) return 'service_orders'
  if (code.startsWith('subscribers')) return 'subscribers'
  if (code === 'disconnection') return 'subscribers'
  return null
}

// export function resolveMenuTableKey({ tableKey, menuCode, endpoint, routePath, menuName } = {}) {
//   const direct = getMenuTableEntry(tableKey)
//   if (direct) return direct.key
//
//   const cleanRoute = String(routePath || '').split('?')[0].split('#')[0].trim().toLowerCase()
//   if (cleanRoute) {
//     for (const [pattern, key] of ROUTE_RULES) {
//       if (pattern.test(cleanRoute)) return key
//     }
//     const routeMenuCode = menuCodeForPath(cleanRoute)
//     const fromRouteCode = resolveKeyFromMenuCode(routeMenuCode)
//     if (fromRouteCode) return fromRouteCode
//   }
//
//   const fromCode = resolveKeyFromMenuCode(menuCode)
//   if (fromCode) return fromCode
//
//   const normEp = String(endpoint || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
//   if (normEp && ENDPOINT_TOKEN_TO_KEY.has(normEp)) {
//     return ENDPOINT_TOKEN_TO_KEY.get(normEp)
//   }
//
//   if (menuName) {
//     const resolvedCodes = resolveMenuCodesFromName(menuName, { expandChildren: false })
//     for (const candidateCode of resolvedCodes) {
//       const matched = resolveKeyFromMenuCode(candidateCode)
//       if (matched) return matched
//     }
//     const normMenu = normalizeMenuName(menuName)
//     if (normMenu && ENDPOINT_TOKEN_TO_KEY.has(normMenu)) {
//       return ENDPOINT_TOKEN_TO_KEY.get(normMenu)
//     }
//     for (const entry of MENU_TABLE_CATALOG) {
//       if (normalizeMenuName(entry.label) === normMenu) return entry.key
//       if ((entry.aliases || []).some((a) => normalizeMenuName(a) === normMenu)) return entry.key
//     }
//   }
//
//   return null
// }

// Gene - Dec, 15, 2026: prefer endpoint over route when a page mounts another table like Menus on /access_level
function normalizeEndpointToken(endpoint) {
  return String(endpoint || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
}

function resolveRouteKey(routePath) {
  const cleanRoute = String(routePath || '').split('?')[0].split('#')[0].trim().toLowerCase()
  if (!cleanRoute) return null
  for (const [pattern, key] of ROUTE_RULES) {
    if (pattern.test(cleanRoute)) return key
  }
  const routeMenuCode = menuCodeForPath(cleanRoute)
  return resolveKeyFromMenuCode(routeMenuCode)
}

export function resolveMenuTableKey({ tableKey, menuCode, endpoint, routePath, menuName } = {}) {
  const direct = getMenuTableEntry(tableKey)
  if (direct) return direct.key

  const normEp = normalizeEndpointToken(endpoint)
  const endpointKey = normEp && ENDPOINT_TOKEN_TO_KEY.has(normEp) ? ENDPOINT_TOKEN_TO_KEY.get(normEp) : null

  const routeKey = resolveRouteKey(routePath)
  if (routeKey) {
    if (!endpointKey) return routeKey
    const routeEp = normalizeEndpointToken(getMenuTableEntry(routeKey)?.endpoint)
    const epEntryEp = normalizeEndpointToken(getMenuTableEntry(endpointKey)?.endpoint)
    if (routeEp && epEntryEp && routeEp === epEntryEp) return routeKey
    return endpointKey
  }

  const fromCode = resolveKeyFromMenuCode(menuCode)
  if (fromCode) return fromCode

  if (endpointKey) return endpointKey

  if (menuName) {
    const resolvedCodes = resolveMenuCodesFromName(menuName, { expandChildren: false })
    for (const candidateCode of resolvedCodes) {
      const matched = resolveKeyFromMenuCode(candidateCode)
      if (matched) return matched
    }
    const normMenu = normalizeMenuName(menuName)
    if (normMenu && ENDPOINT_TOKEN_TO_KEY.has(normMenu)) {
      return ENDPOINT_TOKEN_TO_KEY.get(normMenu)
    }
    for (const entry of MENU_TABLE_CATALOG) {
      if (normalizeMenuName(entry.label) === normMenu) return entry.key
      if ((entry.aliases || []).some((a) => normalizeMenuName(a) === normMenu)) return entry.key
    }
  }

  return null
}

export function normalizeFieldKey(col) {
  return String(col || '').trim().toLowerCase().replace(/_/g, '')
}

// export function normalizeFieldVisibilityRule(raw) {
//   if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
//     return { h: [], s: [] }
//   }
//   const hiddenRaw = Array.isArray(raw.h) ? raw.h : (Array.isArray(raw.hidden) ? raw.hidden : [])
//   const shownRaw = Array.isArray(raw.s) ? raw.s : (Array.isArray(raw.shown) ? raw.shown : [])
//
//   const shownSeen = new Set()
//   const s = []
//   for (const col of shownRaw) {
//     const clean = String(col || '').trim()
//     const norm = normalizeFieldKey(clean)
//     if (!norm || shownSeen.has(norm)) continue
//     shownSeen.add(norm)
//     s.push(clean)
//   }
//
//   const hiddenSeen = new Set()
//   const h = []
//   for (const col of hiddenRaw) {
//     const clean = String(col || '').trim()
//     const norm = normalizeFieldKey(clean)
//     if (!norm || shownSeen.has(norm) || hiddenSeen.has(norm)) continue
//     hiddenSeen.add(norm)
//     h.push(clean)
//   }
//
//   return { h, s }
// }
//
// function isFieldRuleObject(val) {
//   return Boolean(
//     val &&
//     typeof val === 'object' &&
//     !Array.isArray(val) &&
//     (Array.isArray(val.h) || Array.isArray(val.s) || Array.isArray(val.hidden) || Array.isArray(val.shown))
//   )
// }

// Gene - Dec, 15, 2026: track lockDefaults (d) on column rules so user/override defaults override global rules
export function normalizeFieldVisibilityRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { h: [], s: [] }
  }
  const hiddenRaw = Array.isArray(raw.h) ? raw.h : (Array.isArray(raw.hidden) ? raw.hidden : [])
  const shownRaw = Array.isArray(raw.s) ? raw.s : (Array.isArray(raw.shown) ? raw.shown : [])

  const shownSeen = new Set()
  const s = []
  for (const col of shownRaw) {
    const clean = String(col || '').trim()
    const norm = normalizeFieldKey(clean)
    if (!norm || shownSeen.has(norm)) continue
    shownSeen.add(norm)
    s.push(clean)
  }

  const hiddenSeen = new Set()
  const h = []
  for (const col of hiddenRaw) {
    const clean = String(col || '').trim()
    const norm = normalizeFieldKey(clean)
    if (!norm || shownSeen.has(norm) || hiddenSeen.has(norm)) continue
    hiddenSeen.add(norm)
    h.push(clean)
  }

  const d = Boolean(raw.d === true || raw.d === 1 || raw.lockDefaults === true)
  return d ? { h, s, d: true } : { h, s }
}

export function hasFieldRuleEntries(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const norm = normalizeFieldVisibilityRule(raw)
  return norm.h.length > 0 || norm.s.length > 0 || norm.d === true
}

function isFieldRuleObject(val) {
  return Boolean(
    val &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    (
      Array.isArray(val.h) ||
      Array.isArray(val.s) ||
      Array.isArray(val.hidden) ||
      Array.isArray(val.shown) ||
      val.d === true ||
      val.d === 1 ||
      val.lockDefaults === true
    )
  )
}

// function mergeParsedChunkEntry(target, key, val) {
//   if (isFieldRuleObject(val)) {
//     const incoming = normalizeFieldVisibilityRule(val)
//     const prev = target[key]
//     if (isFieldRuleObject(prev)) {
//       const mergedHidden = [...(prev.h || []), ...incoming.h]
//       const mergedShown = [...(prev.s || []), ...incoming.s]
//       target[key] = normalizeFieldVisibilityRule({ h: mergedHidden, s: mergedShown })
//     } else {
//       target[key] = incoming
//     }
//     return
//   }
//   target[key] = val
// }

// Gene - Dec, 15, 2026: normalize and chunk per-table form field overrides (archived, unarchived, hidden, lockDefaults)
export function normalizeFormFieldRule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { a: [], u: [], h: [], l: false }
  }
  const hiddenRaw = Array.isArray(raw.h) ? raw.h : (Array.isArray(raw.hidden) ? raw.hidden : [])
  const unarchivedRaw = Array.isArray(raw.u) ? raw.u : (Array.isArray(raw.unarchived) ? raw.unarchived : [])
  const archivedRaw = Array.isArray(raw.a) ? raw.a : (Array.isArray(raw.archived) ? raw.archived : [])

  const seen = new Set()
  const collectUnique = (list) => {
    const out = []
    for (const col of list) {
      const clean = String(col || '').trim()
      const norm = normalizeFieldKey(clean)
      if (!norm || seen.has(norm)) continue
      seen.add(norm)
      out.push(clean)
    }
    return out
  }

  const h = collectUnique(hiddenRaw)
  const u = collectUnique(unarchivedRaw)
  const a = collectUnique(archivedRaw)
  const l = Boolean(raw.l === true || raw.l === 1 || raw.lockDefaults === true)
  return { a, u, h, l }
}

export function hasFormRuleEntries(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false
  const norm = normalizeFormFieldRule(raw)
  return norm.a.length > 0 || norm.u.length > 0 || norm.h.length > 0 || norm.l === true
}

function isFormRuleObject(val) {
  return Boolean(
    val &&
    typeof val === 'object' &&
    !Array.isArray(val) &&
    (
      Array.isArray(val.a) ||
      Array.isArray(val.u) ||
      Array.isArray(val.archived) ||
      Array.isArray(val.unarchived) ||
      val.l === true ||
      val.l === 1 ||
      val.lockDefaults === true
    )
  )
}

function mergeParsedChunkEntry(target, key, val) {
  const prev = target[key]
  if (isFormRuleObject(val) || isFormRuleObject(prev)) {
    const prevNorm = normalizeFormFieldRule(prev)
    const incNorm = normalizeFormFieldRule(val)
    target[key] = normalizeFormFieldRule({
      a: [...prevNorm.a, ...incNorm.a],
      u: [...prevNorm.u, ...incNorm.u],
      h: [...prevNorm.h, ...incNorm.h],
      l: prevNorm.l || incNorm.l
    })
    return
  }
  // if (isFieldRuleObject(val)) {
  //   const incoming = normalizeFieldVisibilityRule(val)
  //   if (isFieldRuleObject(prev)) {
  //     const mergedHidden = [...(prev.h || []), ...incoming.h]
  //     const mergedShown = [...(prev.s || []), ...incoming.s]
  //     target[key] = normalizeFieldVisibilityRule({ h: mergedHidden, s: mergedShown })
  //   } else {
  //     target[key] = incoming
  //   }
  //   return
  // }
  // Gene - Dec, 15, 2026: preserve lockDefaults flag (d) when merging chunked table column rules
  if (isFieldRuleObject(val) || isFieldRuleObject(prev)) {
    const incoming = normalizeFieldVisibilityRule(val)
    if (isFieldRuleObject(prev)) {
      const mergedHidden = [...(prev.h || []), ...incoming.h]
      const mergedShown = [...(prev.s || []), ...incoming.s]
      target[key] = normalizeFieldVisibilityRule({
        h: mergedHidden,
        s: mergedShown,
        d: Boolean(prev.d || incoming.d)
      })
    } else {
      target[key] = incoming
    }
    return
  }
  target[key] = val
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function parseChunkedConfigMap(configs, prefix) {
  const out = {}
  if (!configs || !prefix) return out

  if (typeof configs === 'string') {
    const trimmed = configs.trim()
    if (!trimmed) return out
    try {
      const parsed = JSON.parse(trimmed)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          mergeParsedChunkEntry(out, k, v)
        }
      }
    } catch {
      return out
    }
    return out
  }

  if (Array.isArray(configs)) {
    const prefixRe = new RegExp(`^${escapeRegExp(prefix)}(\\d+)$`, 'i')
    const chunks = []
    for (const row of configs) {
      if (!row || typeof row !== 'object' || row.isEnable === false) continue
      const name = String(row.name || '').trim()
      const match = name.match(prefixRe)
      if (!match) continue
      chunks.push({ index: Number(match[1]), value: row.value })
    }
    chunks.sort((a, b) => a.index - b.index)
    for (const chunk of chunks) {
      if (typeof chunk.value !== 'string' || !chunk.value.trim()) continue
      try {
        const parsed = JSON.parse(chunk.value)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            mergeParsedChunkEntry(out, k, v)
          }
        }
      } catch {
        // Ignore malformed chunk JSON so one corrupted row cannot break other chunks
      }
    }
    return out
  }

  if (typeof configs === 'object') {
    for (const [k, v] of Object.entries(configs)) {
      mergeParsedChunkEntry(out, k, v)
    }
  }
  return out
}

// function splitFieldRulePieces(key, ruleObj, maxChunkLen) {
//   const norm = normalizeFieldVisibilityRule(ruleObj)
//   const compact = {}
//   if (norm.h.length > 0) compact.h = norm.h
//   if (norm.s.length > 0) compact.s = norm.s
//   if (Object.keys(compact).length === 0) return []
//   if (JSON.stringify({ [key]: compact }).length <= maxChunkLen) {
//     return [[key, compact]]
//   }
//
//   const pieces = []
//   const packList = (propName, items) => {
//     let bucket = []
//     for (const item of items) {
//       const candidate = [...bucket, item]
//       if (bucket.length > 0 && JSON.stringify({ [key]: { [propName]: candidate } }).length > maxChunkLen) {
//         pieces.push([key, { [propName]: bucket }])
//         bucket = [item]
//       } else {
//         bucket = candidate
//       }
//     }
//     if (bucket.length > 0) {
//       pieces.push([key, { [propName]: bucket }])
//     }
//   }
//
//   packList('h', norm.h)
//   packList('s', norm.s)
//   return pieces
// }

// Gene - Dec, 15, 2026: include d: 1 when packing column rules that lock table defaults
function splitFieldRulePieces(key, ruleObj, maxChunkLen) {
  const norm = normalizeFieldVisibilityRule(ruleObj)
  const compact = {}
  if (norm.h.length > 0) compact.h = norm.h
  if (norm.s.length > 0) compact.s = norm.s
  if (norm.d) compact.d = 1
  if (Object.keys(compact).length === 0) return []
  if (JSON.stringify({ [key]: compact }).length <= maxChunkLen) {
    return [[key, compact]]
  }

  const pieces = []
  const packList = (propName, items) => {
    let bucket = []
    for (const item of items) {
      const candidate = [...bucket, item]
      if (bucket.length > 0 && JSON.stringify({ [key]: { [propName]: candidate } }).length > maxChunkLen) {
        pieces.push([key, { [propName]: bucket }])
        bucket = [item]
      } else {
        bucket = candidate
      }
    }
    if (bucket.length > 0) {
      pieces.push([key, { [propName]: bucket }])
    }
  }

  packList('h', norm.h)
  packList('s', norm.s)
  if (norm.d) {
    pieces.push([key, { d: 1 }])
  }
  return pieces
}

// export function packChunkedConfigMap(mapObj = {}, prefix, maxChunkLen = 220) {
//   const expanded = []
//   if (mapObj && typeof mapObj === 'object') {
//     const sortedKeys = Object.keys(mapObj).sort()
//     for (const rawKey of sortedKeys) {
//       const key = String(rawKey || '').trim()
//       if (!key) continue
//       const val = mapObj[rawKey]
//       if (val === undefined || val === null) continue
//       if (isFieldRuleObject(val)) {
//         const norm = normalizeFieldVisibilityRule(val)
//         if (norm.h.length === 0 && norm.s.length === 0) continue
//         expanded.push(...splitFieldRulePieces(key, norm, maxChunkLen))
//       } else if (typeof val === 'string') {
//         if (!val.trim()) continue
//         expanded.push([key, val.trim()])
//       } else {
//         expanded.push([key, val])
//       }
//     }
//   }

// Gene - Dec, 15, 2026: split large form field rules across ApplicationConfiguration chunks
function splitFormRulePieces(key, ruleObj, maxChunkLen) {
  const norm = normalizeFormFieldRule(ruleObj)
  const compact = {}
  if (norm.a.length > 0) compact.a = norm.a
  if (norm.u.length > 0) compact.u = norm.u
  if (norm.h.length > 0) compact.h = norm.h
  if (norm.l) compact.l = 1
  if (Object.keys(compact).length === 0) return []
  if (JSON.stringify({ [key]: compact }).length <= maxChunkLen) {
    return [[key, compact]]
  }

  const pieces = []
  const packList = (propName, items) => {
    let bucket = []
    for (const item of items) {
      const candidate = [...bucket, item]
      if (bucket.length > 0 && JSON.stringify({ [key]: { [propName]: candidate } }).length > maxChunkLen) {
        pieces.push([key, { [propName]: bucket }])
        bucket = [item]
      } else {
        bucket = candidate
      }
    }
    if (bucket.length > 0) {
      pieces.push([key, { [propName]: bucket }])
    }
  }

  packList('a', norm.a)
  packList('u', norm.u)
  packList('h', norm.h)
  if (norm.l) {
    pieces.push([key, { l: 1 }])
  }
  return pieces
}

export function packChunkedConfigMap(mapObj = {}, prefix, maxChunkLen = 220) {
  const expanded = []
  if (mapObj && typeof mapObj === 'object') {
    const sortedKeys = Object.keys(mapObj).sort()
    for (const rawKey of sortedKeys) {
      const key = String(rawKey || '').trim()
      if (!key) continue
      const val = mapObj[rawKey]
      if (val === undefined || val === null) continue
      if (isFormRuleObject(val)) {
        const norm = normalizeFormFieldRule(val)
        if (!hasFormRuleEntries(norm)) continue
        expanded.push(...splitFormRulePieces(key, norm, maxChunkLen))
      } else if (isFieldRuleObject(val)) {
        const norm = normalizeFieldVisibilityRule(val)
        // if (norm.h.length === 0 && norm.s.length === 0) continue
        // Gene - Dec, 15, 2026: keep column rules that only set lockDefaults (d: true)
        if (!hasFieldRuleEntries(norm)) continue
        expanded.push(...splitFieldRulePieces(key, norm, maxChunkLen))
      } else if (typeof val === 'string') {
        if (!val.trim()) continue
        expanded.push([key, val.trim()])
      } else {
        expanded.push([key, val])
      }
    }
  }

  if (expanded.length === 0) {
    return [{ name: `${prefix}1`, value: '{}' }]
  }

  const chunks = []
  let currentObj = {}
  let currentCount = 0

  for (const [key, val] of expanded) {
    const keyAlreadyInChunk = Object.prototype.hasOwnProperty.call(currentObj, key)
    const candidate = { ...currentObj, [key]: val }
    const serialized = JSON.stringify(candidate)
    if ((keyAlreadyInChunk || serialized.length > maxChunkLen) && currentCount > 0) {
      chunks.push({
        name: `${prefix}${chunks.length + 1}`,
        value: JSON.stringify(currentObj)
      })
      currentObj = { [key]: val }
      currentCount = 1
    } else {
      currentObj = candidate
      currentCount += 1
    }
  }

  if (currentCount > 0) {
    chunks.push({
      name: `${prefix}${chunks.length + 1}`,
      value: JSON.stringify(currentObj)
    })
  }

  return chunks
}

export function encodeCrudDisabledFlags({ add = true, edit = true, delete: del = true } = {}) {
  let out = ''
  if (!add) out += 'a'
  if (!edit) out += 'e'
  if (!del) out += 'd'
  return out
}

export function decodeCrudDisabledFlags(flags) {
  const s = String(flags || '').toLowerCase()
  return {
    add: !s.includes('a'),
    edit: !s.includes('e'),
    delete: !s.includes('d')
  }
}

export function buildCrudRuleKey(accessLevelId, tableKey) {
  const acc = String(accessLevelId ?? '').trim()
  const key = String(tableKey ?? '').trim().toLowerCase()
  if (!acc || !key) return ''
  return `${acc}:${key}`
}

export function resolveTableCrudPermissions({
  accessLevelId,
  isSuperAdmin = false,
  tableKey,
  endpoint,
  routePath,
  menuCode,
  menuName,
  crudMap = {}
} = {}) {
  const resolvedKey = resolveMenuTableKey({ tableKey, menuCode, endpoint, routePath, menuName })

  if (isSuperAdmin) {
    return {
      canAdd: true,
      canEdit: true,
      canDelete: true,
      isSuperAdminExempt: true,
      tableKey: resolvedKey
    }
  }

  if (!resolvedKey || accessLevelId === undefined || accessLevelId === null || String(accessLevelId).trim() === '') {
    return {
      canAdd: true,
      canEdit: true,
      canDelete: true,
      isSuperAdminExempt: false,
      tableKey: resolvedKey
    }
  }

  const ruleKey = buildCrudRuleKey(accessLevelId, resolvedKey)
  const rawFlags = crudMap && typeof crudMap === 'object' ? crudMap[ruleKey] : undefined
  const decoded = decodeCrudDisabledFlags(rawFlags)

  return {
    canAdd: decoded.add,
    canEdit: decoded.edit,
    canDelete: decoded.delete,
    isSuperAdminExempt: false,
    tableKey: resolvedKey
  }
}

export function buildScopedFieldKey(userId, tableKey) {
  const uid = String(userId ?? '').trim()
  const key = String(tableKey ?? '').trim().toLowerCase()
  if (!uid || !key) return ''
  return `${uid}:${key}`
}

export function resolveEffectiveFieldVisibility({
  tableKey,
  endpoint,
  routePath,
  menuCode,
  userId,
  allColumns = [],
  defaultColumns = [],
  globalMap = {},
  userMap = {},
  overrideMap = {}
} = {}) {
  const resolvedKey = resolveMenuTableKey({ tableKey, menuCode, endpoint, routePath })
  const baseDefaults = Array.isArray(defaultColumns) && defaultColumns.length > 0
    ? [...defaultColumns]
    : (Array.isArray(allColumns) ? [...allColumns] : [])
  const fullPool = Array.isArray(allColumns) && allColumns.length > 0
    ? [...allColumns]
    : baseDefaults

  const scopedKey = resolvedKey ? buildScopedFieldKey(userId, resolvedKey) : ''
  const rawOverride = scopedKey && overrideMap && typeof overrideMap === 'object' ? overrideMap[scopedKey] : null
  const rawUser = scopedKey && userMap && typeof userMap === 'object' ? userMap[scopedKey] : null
  const rawGlobal = resolvedKey && globalMap && typeof globalMap === 'object' ? globalMap[resolvedKey] : null

  // const hasEntries = (raw) => {
  //   if (!raw || typeof raw !== 'object') return false
  //   const norm = normalizeFieldVisibilityRule(raw)
  //   return norm.h.length > 0 || norm.s.length > 0
  // }
  // Gene - Dec, 15, 2026: treat lockDefaults-only column rules as active overrides
  const hasEntries = (raw) => hasFieldRuleEntries(raw)

  let source = 'default'
  let isLockedByAdmin = false
  let activeRule = { h: [], s: [] }

  if (hasEntries(rawOverride)) {
    source = 'override'
    isLockedByAdmin = true
    activeRule = normalizeFieldVisibilityRule(rawOverride)
  } else if (hasEntries(rawUser)) {
    source = 'user'
    activeRule = normalizeFieldVisibilityRule(rawUser)
  } else if (hasEntries(rawGlobal)) {
    source = 'global'
    activeRule = normalizeFieldVisibilityRule(rawGlobal)
  }

  const hiddenSet = new Set(activeRule.h.map(normalizeFieldKey).filter(Boolean))
  const shownSet = new Set(activeRule.s.map(normalizeFieldKey).filter(Boolean))

  const visibleColumns = []
  const includedNorm = new Set()

  for (const col of baseDefaults) {
    const norm = normalizeFieldKey(col)
    if (!norm) continue
    if (hiddenSet.has(norm) && !shownSet.has(norm)) continue
    if (includedNorm.has(norm)) continue
    visibleColumns.push(col)
    includedNorm.add(norm)
  }

  for (const col of fullPool) {
    const norm = normalizeFieldKey(col)
    if (!norm || !shownSet.has(norm) || includedNorm.has(norm)) continue
    visibleColumns.push(col)
    includedNorm.add(norm)
  }

  if (visibleColumns.length === 0 && (baseDefaults.length > 0 || fullPool.length > 0)) {
    visibleColumns.push(baseDefaults[0] || fullPool[0])
  }

  return {
    tableKey: resolvedKey,
    source,
    isLockedByAdmin,
    hiddenSet,
    shownSet,
    visibleColumns
  }
}

export const DEFAULT_TABLE_COLUMNS_BY_KEY = Object.freeze({
  applications: [
    'id', 'status', 'kycRisk', 'dateTime', 'timestamp', 'firstName', 'lastName',
    'mobileNumber', 'emailAddress', 'city', 'barangay', 'installationAddress',
    'desiredPlan', 'applyingFor'
  ],
  job_orders: [
    'id', 'status', 'accountNo', 'applicationId', 'firstName', 'lastName',
    'contactNumber', 'address', 'planId', 'onsiteStatus', 'billingStatus',
    'assignedEmail', 'modifiedBy', 'modifiedDate'
  ],
  service_orders: [
    'id', 'accountNumber', 'fullName', 'contactNumber', 'emailAddress',
    'plan', 'concern', 'supportStatus', 'visitStatus', 'assignedEmail'
  ],
  subscribers: [
    'id', 'accountNo', 'username', 'fullName', 'status', 'plan',
    'contactNumber', 'city', 'barangay', 'address', 'disabled'
  ],
  billing: [
    'id', 'accountNo', 'status', 'fullName', 'contactNumber', 'plan',
    'accountBalance', 'billingDay', 'billingStatus', 'city', 'username', 'dateInstalled'
  ],
  payments: [
    'id', 'transactionID', 'accountNo', 'fullName', 'contactNo',
    'receivedPayment', 'paymentDate', 'paymentMethod', 'plan', 'status'
  ],
  plans: ['id', 'name', 'description', 'amount', 'discountId'],
  promotions: ['id', 'promoCode', 'title', 'subtitle', 'discountTypeId', 'badgeText', 'placement', 'priority', 'isActive'],
  payment_methods: ['id', 'name', 'description'],
  payment_types: ['id', 'name', 'description'],
  status: ['id', 'code', 'type', 'name', 'description'],
  discount_types: ['id', 'name', 'description', 'amount', 'planId', 'startDate', 'endDate', 'isActive'],
  discounts: ['id', 'accountNo', 'fullName', 'plan', 'discounttype_id', 'discountId', 'discountAmount', 'remaining', 'discountStatus', 'usedDate'],
  lcp_nap_locations: ['id', 'lcpnap', 'lcp', 'nap', 'portTotal', 'coordinates', 'street', 'barangay', 'city', 'region']
})

// Gene - Dec, 15, 2026: filter audit fields from unpreset table defaults and normalize Settings Tab 2 column pools
const TABLE_AUDIT_FIELDS = new Set([
  'rowversion',
  'created',
  'createdat',
  'createdby',
  'createdbyuserid',
  'createddate',
  'modifiedat',
  'modifiedby',
  'modifiedbyuserid',
  'modifieddate',
  'lastmodified',
  'lastmodifiedby',
  'updatedat',
  'updatedby',
  'updateddate'
])

export function isTableAuditColumn(col, tableKey = '') {
  const norm = normalizeFieldKey(col)
  if (!norm) return false
  const resolved = resolveMenuTableKey({ tableKey }) || String(tableKey || '').trim().toLowerCase()
  if (resolved === 'job_orders' && (norm === 'modifiedby' || norm === 'modifieddate')) {
    return false
  }
  return TABLE_AUDIT_FIELDS.has(norm)
}

export function getAvailableTableColumnsForMenu(tableKey, rawColumns = []) {
  const resolved = resolveMenuTableKey({ tableKey })
  const raw = Array.isArray(rawColumns) ? rawColumns : []
  const isUsersTable = resolved === 'users' || resolved === 'tech'
  const seen = new Set()
  const list = []

  const pushCol = (col) => {
    const clean = String(col || '').trim()
    const norm = normalizeFieldKey(clean)
    if (!norm || seen.has(norm)) return
    if (norm === 'password' || norm === 'pass' || norm === 'pwd' || norm === 'confirmpassword') return
    if (isUsersTable && norm === 'address') return
    seen.add(norm)
    list.push(clean)
  }

  for (const col of raw) {
    pushCol(col)
  }

  if (resolved === 'applications') {
    const injectAfter = (virtualCol, anchorCol) => {
      const vNorm = normalizeFieldKey(virtualCol)
      if (seen.has(vNorm)) return
      const anchorNorm = normalizeFieldKey(anchorCol)
      const idx = list.findIndex((c) => normalizeFieldKey(c) === anchorNorm)
      seen.add(vNorm)
      if (idx >= 0) {
        list.splice(idx + 1, 0, virtualCol)
      } else {
        list.unshift(virtualCol)
      }
    }
    injectAfter('kycRisk', 'status')
    injectAfter('dateTime', 'timestamp')
  }

  return list
}

export function getDefaultColumnsForTable(tableKey, allFields = []) {
  const key = resolveMenuTableKey({ tableKey })
  const preset = key ? DEFAULT_TABLE_COLUMNS_BY_KEY[key] : null
  if (!preset || preset.length === 0) {
    // return Array.isArray(allFields) ? [...allFields] : []
    // Gene - Dec, 15, 2026: omit table audit columns when computing unpreset default columns
    const rawList = Array.isArray(allFields) ? [...allFields] : []
    const nonAudit = rawList.filter((col) => !isTableAuditColumn(col, key))
    return nonAudit.length > 0 ? nonAudit : rawList
  }
  if (!Array.isArray(allFields) || allFields.length === 0) {
    return [...preset]
  }
  const byNorm = new Map()
  for (const f of allFields) {
    const norm = normalizeFieldKey(f)
    if (norm && !byNorm.has(norm)) byNorm.set(norm, f)
  }
  const matched = []
  for (const p of preset) {
    const norm = normalizeFieldKey(p)
    if (byNorm.has(norm)) matched.push(byNorm.get(norm))
  }
  return matched.length > 0 ? matched : [...allFields]
}

// Gene - Dec, 15, 2026: filter configurable form fields and resolve 3-tier form field states (active, archived, hidden)
const CONFIGURABLE_FORM_EXCLUDED_FIELDS = new Set([
  'id',
  'password',
  'pass',
  'pwd',
  'confirmpassword',
  'rowversion',
  'timestamp',
  'created',
  'createdat',
  'createdby',
  'createdbyuserid',
  'createddate',
  'modifiedat',
  'modifiedby',
  'modifiedbyuserid',
  'modifieddate',
  'lastmodified',
  'lastmodifiedby',
  'updatedat',
  'updatedby',
  'updateddate'
])

export function getConfigurableFormFields(endpoint, rawColumns = []) {
  const ep = String(endpoint || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  const list = Array.isArray(rawColumns) ? rawColumns : []
  const seen = new Set()
  const out = []

  for (const col of list) {
    const clean = String(col || '').trim()
    const norm = normalizeFieldKey(clean)
    if (!norm || seen.has(norm)) continue
    if (CONFIGURABLE_FORM_EXCLUDED_FIELDS.has(norm)) continue
    if ((ep === 'applications' || ep === 'application') && (norm === 'applicationid' || norm === 'applicationidvalue')) continue
    if ((ep === 'status' || ep === 'statuses') && norm === 'code') continue
    // if ((ep === 'joborders' || ep === 'joborder') && (norm === 'remarks' || norm === 'statusremarks' || norm === 'assignedteamid')) continue
    // Gene - Dec, 15, 2026: also exclude retired signedContractImage from configurable JO form fields
    if ((ep === 'joborders' || ep === 'joborder') && (norm === 'remarks' || norm === 'statusremarks' || norm === 'assignedteamid' || norm === 'signedcontractimage')) continue
    if ((ep === 'serviceorders' || ep === 'serviceorder') && norm === 'assignedteamid') continue
    seen.add(norm)
    out.push(clean)
  }

  return out
}

export function buildFormFieldRuleDiff(stateByField = {}, defaultArchivedSet = new Set(), { preserveDefaultOverride = false } = {}) {
  const defArchived = defaultArchivedSet instanceof Set ? defaultArchivedSet : new Set()
  const a = []
  const u = []
  const h = []

  for (const [field, state] of Object.entries(stateByField || {})) {
    const norm = normalizeFieldKey(field)
    if (!norm) continue
    const isDefArchived = defArchived.has(norm)
    if (state === 'hidden') {
      h.push(field)
    } else if (state === 'archived' && !isDefArchived) {
      a.push(field)
    } else if (state === 'active' && isDefArchived) {
      u.push(field)
    }
  }

  const l = Boolean(preserveDefaultOverride && a.length === 0 && u.length === 0 && h.length === 0)
  return { a, u, h, l }
}

// export function resolveEffectiveFormFieldConfig({
//   tableKey,
//   endpoint,
//   routePath,
//   menuCode,
//   userId,
//   allFields = [],
//   defaultArchivedSet = null,
//   globalMap = {},
//   userMap = {},
//   overrideMap = {}
// } = {}) {
// Gene - Dec, 15, 2026: accept requiredFields to keep active required fields locked from Archive/Hide
export function resolveEffectiveFormFieldConfig({
  tableKey,
  endpoint,
  routePath,
  menuCode,
  userId,
  allFields = [],
  requiredFields = [],
  defaultArchivedSet = null,
  globalMap = {},
  userMap = {},
  overrideMap = {}
} = {}) {
  const resolvedKey = resolveMenuTableKey({ tableKey, menuCode, endpoint, routePath })
  const resolvedEndpoint = endpoint || getMenuTableEntry(resolvedKey)?.endpoint || ''
  const baseArchived = defaultArchivedSet instanceof Set
    ? new Set(defaultArchivedSet)
    : new Set(getArchivedFieldSet(resolvedEndpoint))

  // Gene - Dec, 15, 2026: lock active required fields unless already archived in legacy defaults
  const lockedRequiredSet = new Set()
  if (Array.isArray(requiredFields)) {
    for (const reqCol of requiredFields) {
      const reqNorm = normalizeFieldKey(reqCol)
      if (!reqNorm || baseArchived.has(reqNorm)) continue
      lockedRequiredSet.add(reqNorm)
    }
  }

  const scopedKey = resolvedKey ? buildScopedFieldKey(userId, resolvedKey) : ''
  const rawOverride = scopedKey && overrideMap && typeof overrideMap === 'object' ? overrideMap[scopedKey] : null
  const rawUser = scopedKey && userMap && typeof userMap === 'object' ? userMap[scopedKey] : null
  const rawGlobal = resolvedKey && globalMap && typeof globalMap === 'object' ? globalMap[resolvedKey] : null

  let source = 'default'
  let isLockedByAdmin = false
  let activeRule = { a: [], u: [], h: [], l: false }

  if (hasFormRuleEntries(rawOverride)) {
    source = 'override'
    isLockedByAdmin = true
    activeRule = normalizeFormFieldRule(rawOverride)
  } else if (hasFormRuleEntries(rawUser)) {
    source = 'user'
    activeRule = normalizeFormFieldRule(rawUser)
  } else if (hasFormRuleEntries(rawGlobal)) {
    source = 'global'
    activeRule = normalizeFormFieldRule(rawGlobal)
  }

  const hiddenSet = new Set(activeRule.h.map(normalizeFieldKey).filter(Boolean))
  const unarchivedSet = new Set(activeRule.u.map(normalizeFieldKey).filter(Boolean))
  const archivedAddSet = new Set(activeRule.a.map(normalizeFieldKey).filter(Boolean))

  const archivedSet = new Set()
  for (const key of baseArchived) {
    if (!unarchivedSet.has(key) && !hiddenSet.has(key)) {
      archivedSet.add(key)
    }
  }
  for (const key of archivedAddSet) {
    if (!hiddenSet.has(key)) {
      archivedSet.add(key)
    }
  }

  // Gene - Dec, 15, 2026: strip locked required fields from hidden/archived sets so required inputs stay visible
  for (const reqNorm of lockedRequiredSet) {
    hiddenSet.delete(reqNorm)
    archivedSet.delete(reqNorm)
  }

  const fields = Array.isArray(allFields) ? allFields : []
  const stateByField = {}
  let activeFields = []
  let archivedFields = []
  let hiddenFields = []

  const rebuildLists = () => {
    activeFields = []
    archivedFields = []
    hiddenFields = []
    for (const col of fields) {
      const st = stateByField[col] || 'active'
      if (st === 'hidden') hiddenFields.push(col)
      else if (st === 'archived') archivedFields.push(col)
      else activeFields.push(col)
    }
  }

  for (const col of fields) {
    const norm = normalizeFieldKey(col)
    if (!norm) continue
    // if (hiddenSet.has(norm)) {
    //   stateByField[col] = 'hidden'
    // } else if (archivedSet.has(norm)) {
    //   stateByField[col] = 'archived'
    // } else {
    //   stateByField[col] = 'active'
    // }
    if (lockedRequiredSet.has(norm)) {
      stateByField[col] = 'active'
    } else if (hiddenSet.has(norm)) {
      stateByField[col] = 'hidden'
    } else if (archivedSet.has(norm)) {
      stateByField[col] = 'archived'
    } else {
      stateByField[col] = 'active'
    }
  }
  rebuildLists()

  if (fields.length > 0 && activeFields.length === 0) {
    const fallbackCol = fields.find((col) => !baseArchived.has(normalizeFieldKey(col))) || fields[0]
    const fallbackNorm = normalizeFieldKey(fallbackCol)
    stateByField[fallbackCol] = 'active'
    if (fallbackNorm) {
      hiddenSet.delete(fallbackNorm)
      archivedSet.delete(fallbackNorm)
    }
    rebuildLists()
  }

  // return {
  //   tableKey: resolvedKey,
  //   source,
  //   isLockedByAdmin,
  //   defaultArchivedSet: baseArchived,
  //   archivedSet,
  //   hiddenSet,
  //   unarchivedSet,
  //   stateByField,
  //   activeFields,
  //   archivedFields,
  //   hiddenFields
  // }
  return {
    tableKey: resolvedKey,
    source,
    isLockedByAdmin,
    defaultArchivedSet: baseArchived,
    lockedRequiredSet,
    archivedSet,
    hiddenSet,
    unarchivedSet,
    stateByField,
    activeFields,
    archivedFields,
    hiddenFields
  }
}

