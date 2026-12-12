// Gene - Dec, 12, 2026: helper to detect and seed missing leaf screens into /api/Menus
import {
  LEAF_MENU_CATALOG_ENTRIES,
  extractExplicitMenuCode,
  resolveMenuCodesFromName,
  isParentMenu
} from '../constants/menuCatalog.js'

const unwrapMenuList = (raw) => {
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object') {
    const arrayKey = Object.keys(raw).find(k => Array.isArray(raw[k]))
    if (arrayKey) return raw[arrayKey]
  }
  return []
}

/**
 * Compute catalog leaf menu entries that are missing from existing /api/Menus rows.
 *
 * @param {Array<Object>} existingRows
 * @param {Array<Object>} [entries]
 * @returns {Array<{ code: string, shortCode: string, name: string, description: string }>}
 */
export function buildMissingMenusToSeed(existingRows = [], entries = LEAF_MENU_CATALOG_ENTRIES) {
  const rows = unwrapMenuList(existingRows)
  const existingCodes = new Set()

  rows.forEach(row => {
    const rawName = String(row?.name ?? row?.Name ?? '').trim()
    if (!rawName) return
    const explicitCode = extractExplicitMenuCode(rawName)
    const codes = explicitCode
      ? [explicitCode]
      : resolveMenuCodesFromName(rawName, { expandChildren: false })
    codes.forEach(code => existingCodes.add(code))
  })

  const missing = []
  const seenCodes = new Set()

  ;(Array.isArray(entries) ? entries : []).forEach(entry => {
    if (!entry || !entry.code || !entry.serverMenu) return
    if (isParentMenu(entry.code) || seenCodes.has(entry.code)) return
    if (existingCodes.has(entry.code)) return
    seenCodes.add(entry.code)

    const shortCode = String(entry.shortCode || '').trim()
    const displayName = shortCode ? `${entry.serverMenu} (${shortCode})` : entry.serverMenu
    const target = entry.path || entry.code
    missing.push({
      code: entry.code,
      shortCode,
      name: displayName,
      description: `${entry.name || entry.serverMenu} (${target})`
    })
  })

  return missing
}

// Gene - Dec, 12, 2026: link menu IDs to access levels idempotently via AccesslevelMenu
export async function linkMenusToAccessLevels({
  menuIds = [],
  accessLevelIds = [],
  listAccessLevelMenus,
  createAccessLevelMenu
} = {}) {
  if (typeof listAccessLevelMenus !== 'function' || typeof createAccessLevelMenu !== 'function') {
    throw new Error('listAccessLevelMenus and createAccessLevelMenu callbacks are required')
  }

  const rawLinks = await listAccessLevelMenus()
  const existingRows = unwrapMenuList(rawLinks)
  const existingPairs = new Set()

  existingRows.forEach(row => {
    const accId = Number(row?.accessLevelId ?? row?.accesslevel_id ?? row?.AccessLevelId ?? 0)
    const mId = Number(row?.menuId ?? row?.menu_id ?? row?.MenuId ?? 0)
    if (accId > 0 && mId > 0) {
      existingPairs.add(`${accId}:${mId}`)
    }
  })

  const uniqueMenus = [...new Set((Array.isArray(menuIds) ? menuIds : []).map(Number).filter(n => n > 0))]
  const uniqueLevels = [...new Set((Array.isArray(accessLevelIds) ? accessLevelIds : []).map(Number).filter(n => n > 0))]

  const linked = []
  const failed = []
  let skippedCount = 0

  for (const accessLevelId of uniqueLevels) {
    for (const menuId of uniqueMenus) {
      const pairKey = `${accessLevelId}:${menuId}`
      if (existingPairs.has(pairKey)) {
        skippedCount++
        continue
      }
      try {
        const result = await createAccessLevelMenu({
          accesslevel_id: accessLevelId,
          menu_id: menuId
        })
        existingPairs.add(pairKey)
        linked.push({ accessLevelId, menuId, result })
      } catch (err) {
        failed.push({
          accessLevelId,
          menuId,
          error: err?.message || String(err)
        })
      }
    }
  }

  return {
    linked,
    skippedCount,
    failed
  }
}

// /**
//  * Seed any missing leaf catalog menus sequentially via supplied list/create callbacks.
//  *
//  * @param {{
//  *   listMenus: () => Promise<any>,
//  *   createMenu: (payload: Object) => Promise<any>,
//  *   loggedInUserId?: number|string,
//  *   entries?: Array<Object>
//  * }} options
//  */
// export async function seedMissingMenus({
//   listMenus,
//   createMenu,
//   loggedInUserId = 1,
//   entries = LEAF_MENU_CATALOG_ENTRIES
// } = {}) {
//   ...
//   return {
//     created,
//     skippedCount,
//     failed
//   }
// }

// Gene - Dec, 12, 2026: support optional AccesslevelMenu linking for newly created menus
export async function seedMissingMenus({
  listMenus,
  createMenu,
  loggedInUserId = 1,
  entries = LEAF_MENU_CATALOG_ENTRIES,
  grantAccessLevelIds = [],
  listAccessLevelMenus,
  createAccessLevelMenu
} = {}) {
  if (typeof listMenus !== 'function' || typeof createMenu !== 'function') {
    throw new Error('listMenus and createMenu callbacks are required')
  }

  const rawExisting = await listMenus()
  const existingRows = unwrapMenuList(rawExisting)
  const missing = buildMissingMenusToSeed(existingRows, entries)
  const serverBackedCount = (Array.isArray(entries) ? entries : []).filter(
    e => e && e.serverMenu && !isParentMenu(e.code)
  ).length
  const skippedCount = Math.max(0, serverBackedCount - missing.length)

  const numericUserId = Number(loggedInUserId) > 0 ? Math.trunc(Number(loggedInUserId)) : 1
  const created = []
  const failed = []

  for (const item of missing) {
    const nowIso = new Date().toISOString()
    try {
      const result = await createMenu({
        name: item.name,
        description: item.description,
        createdBy: numericUserId,
        createdDate: nowIso,
        modifiedBy: numericUserId,
        modifiedDate: nowIso
      })
      created.push({ ...item, result })
    } catch (err) {
      failed.push({
        ...item,
        error: err?.message || String(err)
      })
    }
  }

  const createdIds = created
    .map(c => Number(c.result?.id ?? c.result?.Id ?? c.result?.data?.id ?? 0))
    .filter(id => id > 0)
  const levelIds = (Array.isArray(grantAccessLevelIds) ? grantAccessLevelIds : [])
    .map(Number)
    .filter(id => id > 0)

  let linked = []
  let linkFailed = []
  if (
    createdIds.length > 0 &&
    levelIds.length > 0 &&
    typeof listAccessLevelMenus === 'function' &&
    typeof createAccessLevelMenu === 'function'
  ) {
    const linkResult = await linkMenusToAccessLevels({
      menuIds: createdIds,
      accessLevelIds: levelIds,
      listAccessLevelMenus,
      createAccessLevelMenu
    })
    linked = linkResult.linked
    linkFailed = linkResult.failed
  }

  return {
    created,
    skippedCount,
    failed,
    linked,
    linkFailed
  }
}
