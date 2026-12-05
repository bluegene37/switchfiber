// Gene - Dec, 5, 2026: checks for Status code scoping, canonical statuses, orphaned/protected access levels, and hard-delete impact
import { normalizeStatusToken } from './applicationJobOrderAutomation.js'
import { isSuperAdminAccessLevel } from '../constants/accessLevelCatalog.js'
import { matchesAccessLevelTargetNames } from './accessLevelUserFilter.js'
import { countOpenAssignmentsForEmail } from './userAssignmentGuards.js'
import { resolveUserDisplayName } from './userEmailDuplicates.js'

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

const normalizeEndpointKey = (endpoint) => (
  String(endpoint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '').replace(/[-_]/g, '')
)

const CANONICAL_STATUS_TOKENS = new Set([
  'inprogress',
  'scheduled',
  'schedule',
  'activated',
  'completed',
  'done',
  'cancelled',
  'canceled',
  'duplicate',
  'nofacility',
  'noslot',
  'failed',
  'pending',
  'dispatched',
  'resolved',
  'closed',
  'active',
  'paid',
  'unpaid'
])

/**
 * Find another row sharing the submitted name, scoped by type when endpoint is Status.
 */
export function findDuplicateRecordByScopedName({
  rows = [],
  endpoint = '',
  form = {},
  nameCol = 'name',
  excludeId = null,
  getRecordId = (row) => row?.id ?? row?.Id ?? row?.ID ?? null
} = {}) {
  if (!nameCol || !form || typeof form !== 'object') return null

  const candidateName = toTrimmed(form[nameCol] ?? form.name ?? form.Name)
  if (!candidateName) return null
  const candidateLower = candidateName.toLowerCase()

  const ep = normalizeEndpointKey(endpoint)
  const isStatus = ep === 'status' || ep === 'statuses'
  const candidateType = isStatus ? toTrimmed(form.type ?? form.Type).toUpperCase() : ''
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''

  const list = Array.isArray(rows) ? rows : []
  for (const row of list) {
    if (!row || typeof row !== 'object') continue
    const rowId = getRecordId(row)
    if (excludeStr && rowId !== null && rowId !== undefined && toTrimmed(rowId) === excludeStr) {
      continue
    }

    const rowName = toTrimmed(row[nameCol] ?? row.name ?? row.Name)
    if (rowName.toLowerCase() !== candidateLower) continue

    if (isStatus) {
      const rowType = toTrimmed(row.type ?? row.Type).toUpperCase()
      if (rowType !== candidateType) continue
      return {
        id: rowId,
        name: rowName,
        type: rowType || candidateType
      }
    }

    return {
      id: rowId,
      name: rowName
    }
  }

  return null
}

/**
 * Warn before renaming or deleting a core status code used by filters, tabs, or automation.
 */
export function getCanonicalStatusEditWarning({
  record = null,
  nextName = null,
  action = 'edit'
} = {}) {
  if (!record || typeof record !== 'object') return null
  const origName = toTrimmed(record.name ?? record.Name)
  const origToken = normalizeStatusToken(origName)
  if (!origToken || !CANONICAL_STATUS_TOKENS.has(origToken)) return null

  if (action === 'delete') {
    return {
      code: 'CANONICAL_STATUS_DELETE',
      severity: 'warn',
      title: 'Core status code',
      message: `Status "${origName}" is used by built-in tabs, filters, or workflows. Deleting it can drop options from dropdowns.`
    }
  }

  if (action === 'edit' && nextName !== null && nextName !== undefined) {
    const nextTrimmed = toTrimmed(nextName)
    const nextToken = normalizeStatusToken(nextTrimmed)
    if (nextToken && nextToken !== origToken) {
      return {
        code: 'CANONICAL_STATUS_RENAME',
        severity: 'warn',
        title: 'Renaming core status code',
        message: `Changing "${origName}" to "${nextTrimmed}" can break status tabs and automated checks. Update Display Label (Description) instead if you only want to change how it reads.`
      }
    }
  }

  return null
}

/**
 * Find users whose accesslevel_id is missing or points to a deleted Access Level.
 */
export function findUsersWithOrphanedAccessLevel({
  users = [],
  accessLevels = []
} = {}) {
  const levels = Array.isArray(accessLevels) ? accessLevels : []
  const validIds = new Set(
    levels
      .map(l => toTrimmed(l?.value ?? l?.id ?? l?.Id ?? l?.ID))
      .filter(Boolean)
  )
  if (validIds.size === 0) return []

  const orphaned = []
  const seen = new Set()

  for (const u of Array.isArray(users) ? users : []) {
    if (!u || typeof u !== 'object') continue
    const idStr = u.id !== undefined && u.id !== null ? toTrimmed(u.id) : ''
    const username = toTrimmed(u.username)
    const dedupeKey = idStr ? `id:${idStr}` : `anon:${username.toLowerCase()}|${toTrimmed(u.email).toLowerCase()}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)

    const levelId = toTrimmed(u.accesslevel_id ?? u.accessLevelId ?? u.accessLevel_id)
    if (!levelId || !validIds.has(levelId)) {
      orphaned.push({
        id: u.id ?? null,
        name: resolveUserDisplayName(u),
        username,
        email: toTrimmed(u.email ?? u.userEmail),
        accesslevel_id: levelId || null
      })
    }
  }

  return orphaned
}

/**
 * Count users currently assigned to an Access Level ID.
 */
export function countUsersInAccessLevel({ accessLevelId, users = [] } = {}) {
  const target = toTrimmed(accessLevelId)
  if (!target) return 0

  let count = 0
  const seen = new Set()
  for (const u of Array.isArray(users) ? users : []) {
    if (!u || typeof u !== 'object') continue
    const idStr = u.id !== undefined && u.id !== null ? toTrimmed(u.id) : ''
    if (idStr) {
      if (seen.has(idStr)) continue
      seen.add(idStr)
    }
    const levelId = toTrimmed(u.accesslevel_id ?? u.accessLevelId ?? u.accessLevel_id)
    if (levelId === target) count += 1
  }
  return count
}

/**
 * Warn before deleting or renaming Super Admin (SA1) or Field Installation Team (FIT1).
 */
export function getProtectedAccessLevelWarning({
  record = null,
  nextName = null,
  action = 'delete'
} = {}) {
  if (!record || typeof record !== 'object') return null

  const isSA = isSuperAdminAccessLevel(record)
  const isFit = matchesAccessLevelTargetNames(record, ['FIT1', 'Field Installation Team'])
  if (!isSA && !isFit) return null

  const origName = toTrimmed(record.name ?? record.Name)
  if (action === 'delete') {
    const note = isSA
      ? 'Super Admin controls full system access.'
      : 'The Tech (/tech) page matches users by FIT1 / Field Installation Team.'
    return {
      code: 'PROTECTED_ACCESS_LEVEL_DELETE',
      severity: 'danger',
      title: 'Protected role',
      message: `Deleting "${origName || 'this role'}" can break permissions. ${note}`
    }
  }

  if (action === 'edit' && nextName !== null && nextName !== undefined) {
    const nextTrimmed = toTrimmed(nextName)
    if (!nextTrimmed) return null

    if (isSA && !isSuperAdminAccessLevel({ name: nextTrimmed })) {
      return {
        code: 'PROTECTED_ACCESS_LEVEL_RENAME',
        severity: 'danger',
        title: 'Renaming Super Admin role',
        message: 'Renaming this role away from Super Admin removes its automatic full-access lock.'
      }
    }
    if (isFit && !matchesAccessLevelTargetNames({ name: nextTrimmed }, ['FIT1', 'Field Installation Team'])) {
      return {
        code: 'PROTECTED_ACCESS_LEVEL_RENAME',
        severity: 'warn',
        title: 'Renaming Field Installation Team',
        message: 'The /tech view filters users by FIT1 / Field Installation Team. Renaming this role will hide its technicians from /tech.'
      }
    }
  }

  return null
}

/**
 * Summarize downstream references before hard-deleting a master or account record.
 */
export function analyzeDeleteImpact({
  endpoint = '',
  record = null,
  lookups = {},
  currentUserId = null
} = {}) {
  if (!record || typeof record !== 'object') return []
  const ep = normalizeEndpointKey(endpoint)
  const warnings = []

  if (ep === 'accesslevel' || ep === 'accesslevels') {
    const protectedWarn = getProtectedAccessLevelWarning({ record, action: 'delete' })
    if (protectedWarn) warnings.push(protectedWarn)

    const levelId = record.id ?? record.Id ?? record.ID
    const assignedCount = countUsersInAccessLevel({
      accessLevelId: levelId,
      users: lookups.users
    })
    if (assignedCount > 0) {
      warnings.push({
        code: 'DELETE_ACCESS_LEVEL_HAS_USERS',
        severity: 'danger',
        title: 'Users assigned to this role',
        message: `${assignedCount} user account(s) still use this Access Level and will fall back to Dashboard and Settings only.`
      })
    }
  } else if (ep === 'users' || ep === 'user') {
    const targetId = toTrimmed(record.id ?? record.Id)
    const selfId = toTrimmed(currentUserId)
    if (targetId && selfId && targetId === selfId) {
      warnings.push({
        code: 'DELETE_SELF_USER',
        severity: 'danger',
        title: 'This is your signed-in account',
        message: 'Deleting your own account will lock you out on the next request.'
      })
    }

    const email = toTrimmed(record.email ?? record.userEmail)
    if (email) {
      const openCounts = countOpenAssignmentsForEmail({
        email,
        jobOrders: lookups.jobOrders,
        serviceOrders: lookups.serviceOrders
      })
      if (openCounts.total > 0) {
        warnings.push({
          code: 'DELETE_USER_OPEN_ASSIGNMENTS',
          severity: 'warn',
          title: 'Open tickets assigned',
          message: `This user still has ${openCounts.total} open ticket(s) (${openCounts.jobOrderCount} Job Orders, ${openCounts.serviceOrderCount} Service Orders) assigned to ${email}.`
        })
      }
    }
  } else if (ep === 'status' || ep === 'statuses') {
    const statusWarn = getCanonicalStatusEditWarning({ record, action: 'delete' })
    if (statusWarn) warnings.push(statusWarn)
  } else if (ep === 'discounttypes' || ep === 'discounttype') {
    const targetId = toTrimmed(record.id ?? record.discountTypeId)
    if (targetId) {
      const planRefs = (Array.isArray(lookups.plans) ? lookups.plans : [])
        .filter(p => toTrimmed(p?.discountId) === targetId).length
      const promoRefs = (Array.isArray(lookups.promotions) ? lookups.promotions : [])
        .filter(p => toTrimmed(p?.discountTypeId ?? p?.discounttype_id) === targetId).length
      if (planRefs > 0 || promoRefs > 0) {
        warnings.push({
          code: 'DELETE_DISCOUNT_TYPE_IN_USE',
          severity: 'warn',
          title: 'Referenced by plans or promos',
          message: `Used by ${planRefs} plan(s) and ${promoRefs} promotion(s). Deleting it leaves those references orphaned.`
        })
      }
    }
  } else if (ep === 'lcps' || ep === 'lcp' || ep === 'naps' || ep === 'nap') {
    const isLcp = ep === 'lcps' || ep === 'lcp'
    const nameLower = toTrimmed(record.name ?? record.Name).toLowerCase()
    if (nameLower) {
      const refCount = (Array.isArray(lookups.lcpNapLocations) ? lookups.lcpNapLocations : [])
        .filter(loc => toTrimmed(isLcp ? loc?.lcp : loc?.nap).toLowerCase() === nameLower).length
      if (refCount > 0) {
        warnings.push({
          code: 'DELETE_PLANT_NODE_IN_USE',
          severity: 'warn',
          title: `Referenced by ${refCount} LCP-NAP site(s)`,
          message: `${refCount} LCP NAP location record(s) reference "${toTrimmed(record.name ?? record.Name)}".`
        })
      }
    }
  } else if (ep === 'plans' || ep === 'plan') {
    const planId = toTrimmed(record.id)
    const planName = toTrimmed(record.name).toLowerCase()
    const billingRefs = (Array.isArray(lookups.billingDetails) ? lookups.billingDetails : [])
      .filter(b => toTrimmed(b?.plan).toLowerCase() === planName && planName !== '').length
    const joRefs = (Array.isArray(lookups.jobOrders) ? lookups.jobOrders : [])
      .filter(j => {
        const jPlan = toTrimmed(j?.planId ?? j?.plan)
        return (planId && jPlan === planId) || (planName && jPlan.toLowerCase() === planName)
      }).length
    if (billingRefs > 0 || joRefs > 0) {
      warnings.push({
        code: 'DELETE_PLAN_IN_USE',
        severity: 'warn',
        title: 'Plan still referenced',
        message: `Used by ${billingRefs} billing account(s) and ${joRefs} job order(s).`
      })
    }
  } else if (ep === 'menus' || ep === 'menu') {
    const menuId = toTrimmed(record.id ?? record.Id)
    if (menuId) {
      const linkCount = (Array.isArray(lookups.accessLevelMenus) ? lookups.accessLevelMenus : [])
        .filter(rel => toTrimmed(rel?.menuId ?? rel?.menu_id ?? rel?.MenuId) === menuId).length
      if (linkCount > 0) {
        warnings.push({
          code: 'DELETE_MENU_HAS_LINKS',
          severity: 'warn',
          title: 'Menu linked to roles',
          message: `Linked to ${linkCount} access-level permission rule(s). Deleting it removes sidebar access for those roles.`
        })
      }
    }
  }

  return warnings
}
