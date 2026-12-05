// Gene - Dec, 5, 2026: checks for user accounts, missing emails, inactive/unmatched assignees, and unassigned active dispatches
import { resolveUserDisplayName, findDuplicateEmailGroup } from './userEmailDuplicates.js'
import { isServiceOrderActive } from './subscriberServiceOrder.js'
import { normalizeStatusToken } from './applicationJobOrderAutomation.js'

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

const TERMINAL_JOB_ORDER_STATUS_TOKENS = new Set([
  'activated',
  'completed',
  'done',
  'cancelled',
  'canceled',
  'failed'
])

const ACTIVE_JOB_ORDER_DISPATCH_TOKENS = new Set([
  'scheduled',
  'schedule',
  'inprogress',
  'confirmed',
  'rescheduled'
])

const ACTIVE_SERVICE_ORDER_DISPATCH_TOKENS = new Set([
  'scheduled',
  'dispatched',
  'inprogress',
  'reschedule'
])

const normalizeEndpointKey = (endpoint) => (
  String(endpoint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '').replace(/[-_]/g, '')
)

const deduplicateUsersList = (users = []) => {
  const list = Array.isArray(users) ? users : []
  const seen = new Set()
  const out = []

  for (const user of list) {
    if (!user || typeof user !== 'object') continue
    const idStr = user.id !== undefined && user.id !== null ? toTrimmed(user.id) : ''
    const username = toTrimmed(user.username).toLowerCase()
    const email = toTrimmed(user.email ?? user.userEmail).toLowerCase()
    const name = resolveUserDisplayName(user).toLowerCase()
    const key = idStr ? `id:${idStr}` : `anon:${username}|${email}|${name}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(user)
  }

  return out
}

/**
 * Treat null/undefined active as active; only explicit false/0 marks a user inactive.
 * @param {object} user
 * @returns {boolean}
 */
export function isUserActive(user) {
  if (!user || typeof user !== 'object') return false
  const raw = user.active
  if (raw === false || raw === 0) return false
  if (typeof raw === 'string') {
    const lower = raw.trim().toLowerCase()
    if (lower === 'false' || lower === '0' || lower === 'no' || lower === 'inactive') {
      return false
    }
  }
  return true
}

/**
 * Find other user records that already use the candidate email or username.
 */
export function findUserEmailAndUsernameConflicts({
  email = '',
  username = '',
  users = [],
  excludeUserId = null
} = {}) {
  const cleanEmail = toTrimmed(email).toLowerCase()
  const cleanUsername = toTrimmed(username).toLowerCase()
  const excludeStr = excludeUserId !== null && excludeUserId !== undefined ? toTrimmed(excludeUserId) : ''

  const emailMatches = []
  const usernameMatches = []

  for (const user of deduplicateUsersList(users)) {
    const idStr = user.id !== undefined && user.id !== null ? toTrimmed(user.id) : ''
    if (excludeStr && idStr && idStr === excludeStr) continue

    const userEmail = toTrimmed(user.email ?? user.userEmail)
    const userUsername = toTrimmed(user.username)
    const summary = {
      id: user.id ?? null,
      name: resolveUserDisplayName(user),
      username: userUsername,
      email: userEmail,
      active: isUserActive(user)
    }

    if (cleanEmail && userEmail.toLowerCase() === cleanEmail) {
      emailMatches.push(summary)
    }
    if (cleanUsername && userUsername.toLowerCase() === cleanUsername) {
      usernameMatches.push(summary)
    }
  }

  return {
    emailConflict: emailMatches.length > 0
      ? { email: toTrimmed(email), users: emailMatches }
      : null,
    usernameConflict: usernameMatches.length > 0
      ? { username: toTrimmed(username), users: usernameMatches }
      : null
  }
}

/**
 * List active users with no email address (they are skipped in Assigned Email dropdowns).
 */
export function findUsersMissingEmail(users = []) {
  const missing = []
  for (const user of deduplicateUsersList(users)) {
    if (!isUserActive(user)) continue
    const email = toTrimmed(user.email ?? user.userEmail)
    if (email) continue
    missing.push({
      id: user.id ?? null,
      name: resolveUserDisplayName(user),
      username: toTrimmed(user.username),
      accesslevel_id: user.accesslevel_id ?? user.accessLevelId ?? null
    })
  }
  return missing
}

/**
 * Inspect whether an Assigned Email resolves to an active user, inactive user(s), or no user.
 */
export function resolveAssignedEmailStatus({
  email = '',
  users = [],
  duplicateGroups = []
} = {}) {
  const cleanEmail = toTrimmed(email)
  if (!cleanEmail) {
    return {
      isEmpty: true,
      duplicateGroup: null,
      matchedUsers: [],
      hasActiveUser: false,
      allInactive: false,
      isUnmatched: false,
      inactiveUsers: []
    }
  }

  const wanted = cleanEmail.toLowerCase()
  const matchedUsers = []

  for (const user of deduplicateUsersList(users)) {
    const userEmail = toTrimmed(user.email ?? user.userEmail).toLowerCase()
    if (!userEmail || userEmail !== wanted) continue
    matchedUsers.push({
      id: user.id ?? null,
      name: resolveUserDisplayName(user),
      username: toTrimmed(user.username),
      email: toTrimmed(user.email ?? user.userEmail),
      active: isUserActive(user)
    })
  }

  const inactiveUsers = matchedUsers.filter(u => !u.active)
  const hasActiveUser = matchedUsers.some(u => u.active)
  const duplicateGroup = findDuplicateEmailGroup(duplicateGroups, cleanEmail)

  return {
    isEmpty: false,
    duplicateGroup,
    matchedUsers,
    hasActiveUser,
    allInactive: matchedUsers.length > 0 && !hasActiveUser,
    isUnmatched: matchedUsers.length === 0,
    inactiveUsers
  }
}

/**
 * Return true when a Job Order or Service Order status expects field dispatch.
 */
export function isActiveDispatchStatus(status = '', endpoint = '') {
  const token = normalizeStatusToken(status)
  if (!token) return false
  const ep = normalizeEndpointKey(endpoint)
  if (ep === 'serviceorders' || ep === 'serviceorder') {
    return ACTIVE_SERVICE_ORDER_DISPATCH_TOKENS.has(token)
  }
  return ACTIVE_JOB_ORDER_DISPATCH_TOKENS.has(token)
}

/**
 * Warn when an active/scheduled Job Order or Service Order has no technician assigned.
 */
export function getUnassignedDispatchWarning({
  endpoint = '',
  status = '',
  visitStatus = '',
  assignedEmail = ''
} = {}) {
  const ep = normalizeEndpointKey(endpoint)
  const isServiceOrder = ep === 'serviceorders' || ep === 'serviceorder'
  const effectiveStatus = toTrimmed(isServiceOrder ? (visitStatus || status) : status)
  const assignee = toTrimmed(assignedEmail)

  if (!assignee && isActiveDispatchStatus(effectiveStatus, endpoint)) {
    return {
      show: true,
      statusLabel: effectiveStatus,
      message: `Status is "${effectiveStatus}" with no technician assigned. Pick an Assigned Email so this ticket syncs to a field app.`
    }
  }

  return {
    show: false,
    statusLabel: '',
    message: ''
  }
}

/**
 * True when a scoped user view (like /tech) does not hold every member of a duplicate email group.
 */
export function shouldRouteDuplicateEmailToAllUsers({ group = null, scopedUsers = null } = {}) {
  if (!group || !Array.isArray(scopedUsers)) return false
  const targetKey = toTrimmed(group.key || group.email).toLowerCase()
  if (!targetKey) return false

  let scopedCount = 0
  for (const user of deduplicateUsersList(scopedUsers)) {
    const email = toTrimmed(user.email ?? user.userEmail).toLowerCase()
    if (email === targetKey) scopedCount += 1
  }

  const totalCount = Number(group.count) || (Array.isArray(group.users) ? group.users.length : 0)
  return scopedCount < totalCount
}

/**
 * Count open Job Orders and active Service Orders assigned to an email address.
 */
export function countOpenAssignmentsForEmail({
  email = '',
  jobOrders = [],
  serviceOrders = []
} = {}) {
  const wanted = toTrimmed(email).toLowerCase()
  if (!wanted) {
    return { jobOrderCount: 0, serviceOrderCount: 0, total: 0 }
  }

  let jobOrderCount = 0
  for (const jo of Array.isArray(jobOrders) ? jobOrders : []) {
    if (!jo || typeof jo !== 'object') continue
    const assigned = toTrimmed(jo.assignedEmail ?? jo.assigned_email).toLowerCase()
    if (assigned !== wanted) continue
    const token = normalizeStatusToken(jo.status)
    if (TERMINAL_JOB_ORDER_STATUS_TOKENS.has(token)) continue
    jobOrderCount += 1
  }

  let serviceOrderCount = 0
  for (const so of Array.isArray(serviceOrders) ? serviceOrders : []) {
    if (!so || typeof so !== 'object') continue
    const assigned = toTrimmed(so.assignedEmail ?? so.assigned_email).toLowerCase()
    if (assigned !== wanted) continue
    if (!isServiceOrderActive(so)) continue
    serviceOrderCount += 1
  }

  return {
    jobOrderCount,
    serviceOrderCount,
    total: jobOrderCount + serviceOrderCount
  }
}

/**
 * Build non-blocking form warnings for Users Create/Edit dialogs.
 */
export function buildUserFormWarnings({
  scope = 'create',
  form = {},
  baseSnapshot = null,
  users = [],
  hasAccessLevelNameScope = false,
  matchedScopedAccessLevelIds = null,
  jobOrders = [],
  serviceOrders = []
} = {}) {
  if (!form || typeof form !== 'object') return []

  const warnings = []
  const excludeUserId = scope === 'edit' ? (form.id ?? baseSnapshot?.id ?? null) : null
  const email = toTrimmed(form.email ?? form.userEmail)
  const username = toTrimmed(form.username)

  const { emailConflict, usernameConflict } = findUserEmailAndUsernameConflicts({
    email,
    username,
    users,
    excludeUserId
  })

  if (emailConflict) {
    const names = emailConflict.users.map(u => u.name).join(', ')
    warnings.push({
      code: 'USER_DUPLICATE_EMAIL',
      severity: 'warn',
      title: 'Email already in use',
      message: `${emailConflict.email} is already assigned to ${names}. Job and Service Orders sync to the mobile app by email, so shared emails can hide users or sync to the wrong person.`
    })
  }

  if (usernameConflict) {
    const names = usernameConflict.users.map(u => u.name).join(', ')
    warnings.push({
      code: 'USER_DUPLICATE_USERNAME',
      severity: 'warn',
      title: 'Username already in use',
      message: `Username "${usernameConflict.username}" is already used by ${names}. Duplicate usernames can block login or overwrite the wrong session.`
    })
  }

  if (isUserActive(form) && !email) {
    warnings.push({
      code: 'USER_MISSING_EMAIL',
      severity: 'warn',
      title: 'No email on active account',
      message: 'Active users without an email address will not show up in Job Order or Service Order assignment dropdowns.'
    })
  }

  if (scope === 'edit' && baseSnapshot && typeof baseSnapshot === 'object') {
    const oldEmail = toTrimmed(baseSnapshot.email ?? baseSnapshot.userEmail)
    if (oldEmail && oldEmail.toLowerCase() !== email.toLowerCase()) {
      const counts = countOpenAssignmentsForEmail({
        email: oldEmail,
        jobOrders,
        serviceOrders
      })
      const ticketSummary = counts.total > 0
        ? `${counts.total} open ticket(s) (${counts.jobOrderCount} Job Orders, ${counts.serviceOrderCount} Service Orders) are still assigned to ${oldEmail} and will stop syncing to this user's app.`
        : `Any open Job Orders or Service Orders still assigned to ${oldEmail} will stop syncing to this user's app because assignments match by email.`
      warnings.push({
        code: 'USER_EMAIL_CHANGED_OPEN_ASSIGNMENTS',
        severity: 'warn',
        title: 'Email change affects app sync',
        message: ticketSummary
      })
    }
  }

  if (scope === 'edit' && hasAccessLevelNameScope) {
    const allowedIds = matchedScopedAccessLevelIds instanceof Set
      ? matchedScopedAccessLevelIds
      : new Set(Array.from(matchedScopedAccessLevelIds || []).map(v => String(v)))
    if (allowedIds.size > 0) {
      const selectedLevel = toTrimmed(form.accesslevel_id ?? form.accessLevelId)
      if (!selectedLevel || !allowedIds.has(selectedLevel)) {
        warnings.push({
          code: 'TECH_ROLE_MOVED_OUT',
          severity: 'info',
          title: 'Account will leave this list',
          message: 'Saving this Access Level moves the user out of the Tech table. You can still find them under Users.'
        })
      }
    }
  }

  return warnings
}
