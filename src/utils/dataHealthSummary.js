// Gene - Dec, 5, 2026: aggregates live data-health and silent-trap warnings for the Executive Dashboard
import { findDuplicateUserEmails, summarizeDuplicateUserEmails } from './userEmailDuplicates.js'
import { findUsersMissingEmail, resolveAssignedEmailStatus } from './userAssignmentGuards.js'
import { findUsersWithOrphanedAccessLevel } from './configPermissionGuards.js'
import { evaluateApplicationsBatch } from './applicationKycChecker.js'
import { normalizeStatusToken } from './applicationJobOrderAutomation.js'
import { normalizeRadiusUserRow } from './radiusUserNormalizer.js'

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

const SEVERITY_RANK = Object.freeze({
  danger: 0,
  warn: 1,
  info: 2
})

const TERMINAL_JOB_ORDER_TOKENS = new Set([
  'activated',
  'completed',
  'done',
  'cancelled',
  'canceled',
  'failed'
])

/**
 * Compute prioritized actionable health items across Users, Job Orders, Applications, RADIUS, Plant, and Permissions.
 */
export function buildDataHealthItems({
  users = [],
  accessLevels = [],
  jobOrders = [],
  applications = [],
  kycOverrides = {},
  radiusUsers = [],
  unmappedLocationCount = 0,
  unmatchedServerMenus = [],
  unresolvedMenuCodes = [],
  statusUsingFallback = false
} = {}) {
  const safeUsers = Array.isArray(users) ? users : []
  const safeAccessLevels = Array.isArray(accessLevels) ? accessLevels : []
  const safeJobOrders = Array.isArray(jobOrders) ? jobOrders : []
  const safeApplications = Array.isArray(applications) ? applications : []
  const safeRadiusUsers = Array.isArray(radiusUsers) ? radiusUsers : []
  const items = []

  // 1. Duplicate user emails (breaks Assigned Email dropdown and mobile app sync)
  const dupGroups = findDuplicateUserEmails(safeUsers)
  if (dupGroups.length > 0) {
    const dupSummary = summarizeDuplicateUserEmails(dupGroups)
    items.push({
      id: 'duplicate-user-emails',
      severity: 'danger',
      title: 'Duplicate User Emails',
      count: dupSummary.groupCount,
      detail: `${dupSummary.affectedUserCount} user(s) share ${dupSummary.groupCount} email(s), hiding ${dupSummary.hiddenUserCount} user(s) from assignee pickers.`,
      routePath: '/user',
      routeQuery: { search: dupGroups[0].email },
      permissionCode: 'users-management.user',
      icon: 'pi-users'
    })
  }

  // 2. Active users missing an email
  const missingEmailUsers = findUsersMissingEmail(safeUsers)
  if (missingEmailUsers.length > 0) {
    items.push({
      id: 'users-missing-email',
      severity: 'warn',
      title: 'Active Users Without Email',
      count: missingEmailUsers.length,
      detail: `${missingEmailUsers.length} active user(s) have no email and will not appear in Job/Service Order assignment dropdowns.`,
      routePath: '/user',
      routeQuery: {},
      permissionCode: 'users-management.user',
      icon: 'pi-envelope'
    })
  }

  // 3. Open Job Orders with blank, inactive, or unmatched assignedEmail
  if (safeJobOrders.length > 0) {
    const hasUsers = safeUsers.length > 0
    let badOpenJoCount = 0
    for (const jo of safeJobOrders) {
      if (!jo || typeof jo !== 'object') continue
      const token = normalizeStatusToken(jo.status)
      if (TERMINAL_JOB_ORDER_TOKENS.has(token)) continue
      const email = toTrimmed(jo.assignedEmail ?? jo.assigned_email)
      if (!email) {
        badOpenJoCount += 1
        continue
      }
      if (hasUsers) {
        const status = resolveAssignedEmailStatus({
          email,
          users: safeUsers,
          duplicateGroups: dupGroups
        })
        if (status.allInactive || status.isUnmatched) {
          badOpenJoCount += 1
        }
      }
    }
    if (badOpenJoCount > 0) {
      items.push({
        id: 'open-jo-bad-assignee',
        severity: 'warn',
        title: 'Open Job Orders Need Assignee Attention',
        count: badOpenJoCount,
        detail: `${badOpenJoCount} open Job Order(s) have a blank, inactive, or unmatched Assigned Email and may not sync to field apps.`,
        routePath: '/job-orders',
        routeQuery: {},
        permissionCode: 'job-orders.all',
        icon: 'pi-wrench'
      })
    }
  }

  // 4. High-risk unverified Applications
  if (safeApplications.length > 0) {
    const { summary } = evaluateApplicationsBatch(safeApplications, kycOverrides)
    if (summary.high > 0) {
      items.push({
        id: 'high-risk-applications',
        severity: 'danger',
        title: 'High-Risk KYC Applications',
        count: summary.high,
        detail: `${summary.high} application(s) in the active window flagged high-risk KYC red flags and need review.`,
        routePath: '/application',
        routeQuery: {},
        permissionCode: 'application.all',
        icon: 'pi-flag-fill'
      })
    }
  }

  // 5. Activated Job Orders missing in RadiusUser / Subscribers
  if (safeJobOrders.length > 0 && safeRadiusUsers.length > 0) {
    const knownAccounts = new Set()
    const knownUsernames = new Set()
    for (const rawRow of safeRadiusUsers) {
      const flat = normalizeRadiusUserRow(rawRow)
      if (!flat || typeof flat !== 'object') continue
      const acct = toTrimmed(flat.accountNo ?? flat.accountNumber ?? flat.accountno).toLowerCase()
      const uname = toTrimmed(flat.username ?? flat.name).toLowerCase()
      if (acct) knownAccounts.add(acct)
      if (uname) knownUsernames.add(uname)
    }

    let unprovisionedCount = 0
    for (const jo of safeJobOrders) {
      if (!jo || typeof jo !== 'object') continue
      if (normalizeStatusToken(jo.status) !== 'activated') continue
      const joAcct = toTrimmed(jo.accountNo ?? jo.applicationId).toLowerCase()
      const joUser = toTrimmed(jo.username).toLowerCase()
      const matched = (joAcct && knownAccounts.has(joAcct)) || (joUser && knownUsernames.has(joUser))
      if (!matched) {
        unprovisionedCount += 1
      }
    }
    if (unprovisionedCount > 0) {
      items.push({
        id: 'activated-jo-unprovisioned',
        severity: 'warn',
        title: 'Activated Job Orders Not Yet in Subscribers',
        count: unprovisionedCount,
        detail: `${unprovisionedCount} Activated Job Order(s) have no matching account or username in RADIUS Subscribers.`,
        routePath: '/job-orders/activated',
        routeQuery: {},
        permissionCode: 'job-orders.activated',
        icon: 'pi-credit-card'
      })
    }
  }

  // 6. Users pointing to missing or deleted Access Levels
  if (safeUsers.length > 0 && safeAccessLevels.length > 0) {
    const orphaned = findUsersWithOrphanedAccessLevel({
      users: safeUsers,
      accessLevels: safeAccessLevels
    })
    if (orphaned.length > 0) {
      items.push({
        id: 'orphaned-user-access-levels',
        severity: 'danger',
        title: 'Orphaned User Access Levels',
        count: orphaned.length,
        detail: `${orphaned.length} user(s) reference a missing or deleted Access Level and fall back to limited menus.`,
        routePath: '/user',
        routeQuery: {},
        permissionCode: 'users-management.user',
        icon: 'pi-shield'
      })
    }
  }

  // 7. LCP NAP locations missing valid GPS coordinates
  const unmappedCount = Number(unmappedLocationCount) || 0
  if (unmappedCount > 0) {
    items.push({
      id: 'unmapped-lcp-nap-sites',
      severity: 'warn',
      title: 'Unmapped LCP NAP Locations',
      count: unmappedCount,
      detail: `${unmappedCount} LCP NAP site(s) lack valid coordinates and cannot be plotted on the map.`,
      routePath: '/lcp-nap-locations/map',
      routeQuery: {},
      permissionCode: 'file-maintenance.lcp-nap-map',
      icon: 'pi-map-marker'
    })
  }

  // 8. Unmatched /api/Menus rows or unseeded app screens
  const unmatchedCount = Array.isArray(unmatchedServerMenus) ? unmatchedServerMenus.length : 0
  const unresolvedCount = Array.isArray(unresolvedMenuCodes) ? unresolvedMenuCodes.length : 0
  if (unmatchedCount + unresolvedCount > 0) {
    items.push({
      id: 'unmatched-menu-permissions',
      severity: 'warn',
      title: 'Menu Permission Diagnostics',
      count: unmatchedCount + unresolvedCount,
      detail: `${unmatchedCount} unmatched server menu(s) and ${unresolvedCount} unseeded app screen(s) need attention.`,
      routePath: '/access_level',
      routeQuery: {},
      permissionCode: 'users-management.access-level',
      icon: 'pi-lock'
    })
  }

  // 9. Status store running on fallback JSON catalog
  if (statusUsingFallback) {
    items.push({
      id: 'status-fallback-active',
      severity: 'info',
      title: 'Status Dropdowns Using Fallback Catalog',
      count: 1,
      detail: 'Live /api/Status returned empty or failed, so dropdowns are currently using built-in defaults.',
      routePath: '/status',
      routeQuery: {},
      permissionCode: 'file-maintenance.status',
      icon: 'pi-flag'
    })
  }

  return items.sort(
    (a, b) => (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) || b.count - a.count
  )
}

/**
 * Aggregate severity and total counts over built Data Health items.
 */
export function summarizeDataHealth(items = []) {
  const list = Array.isArray(items) ? items : []
  let totalIssues = 0
  let dangerCount = 0
  let warnCount = 0
  let infoCount = 0

  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    totalIssues += Number(item.count) || 0
    if (item.severity === 'danger') dangerCount += 1
    else if (item.severity === 'warn') warnCount += 1
    else infoCount += 1
  }

  return {
    totalIssues,
    itemCount: list.length,
    dangerCount,
    warnCount,
    infoCount,
    isAllClear: list.length === 0
  }
}
