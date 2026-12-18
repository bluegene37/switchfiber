// Gene - Dec, 18, 2026: pure helpers to detect active work clocks on JO/SO rows and guard status changes
import {
  normalizeWorkClockEntityType,
  formatWorkClockStatus,
  formatWorkClockEntityShortLabel,
  formatClockTimer,
  formatClockTimestamp,
  computeLiveElapsedSeconds,
  indexWorkClocksByOrder,
  normalizeWorkClockSession
} from './workClocks.js'
import { normalizeStatusToken } from '../services/status.js'
import { parseAuditTimestamp } from './auditTrail.js'

export const ORDER_WORK_STATUS_FIELDS = Object.freeze({
  JOB_ORDER: Object.freeze(['status', 'onsitestatus']),
  SERVICE_ORDER: Object.freeze(['visitstatus', 'supportstatus'])
})

export const PRIMARY_ORDER_WORK_STATUS_FIELD = Object.freeze({
  JOB_ORDER: 'status',
  SERVICE_ORDER: 'visitstatus'
})

export const DEFAULT_FORCE_STOP_CLOCK_NOTE = 'Stopped from admin portal before forced status change'

/**
 * Compact a field or column name for case- and separator-insensitive matching.
 */
export function normalizeOrderFieldKey(col) {
  return String(col ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '')
}

/**
 * Extract a trimmed string record ID from an order object or raw ID value.
 */
export function resolveWorkClockOrderId(recordOrId) {
  if (recordOrId === null || recordOrId === undefined) return ''
  if (typeof recordOrId === 'object') {
    const raw = recordOrId.id ?? recordOrId.Id ?? recordOrId.ID
    if (raw === null || raw === undefined) return ''
    return String(raw).trim()
  }
  return String(recordOrId).trim()
}

/**
 * Return true when a column is an operational work status guarded while clocked in.
 */
export function isOrderWorkStatusColumn(endpointOrType, col) {
  const entityType = normalizeWorkClockEntityType(endpointOrType)
  if (!entityType) return false
  const allowed = ORDER_WORK_STATUS_FIELDS[entityType]
  if (!allowed) return false
  return allowed.includes(normalizeOrderFieldKey(col))
}

/**
 * Return true when a column is the primary work status column for JO or SO.
 */
export function isPrimaryOrderWorkStatusColumn(endpointOrType, col) {
  const entityType = normalizeWorkClockEntityType(endpointOrType)
  if (!entityType) return false
  return PRIMARY_ORDER_WORK_STATUS_FIELD[entityType] === normalizeOrderFieldKey(col)
}

/**
 * Filter a column list down to the guarded work status fields for JO or SO.
 */
export function getOrderWorkStatusColumns(endpointOrType, columns = []) {
  if (!Array.isArray(columns)) return []
  return columns.filter((col) => isOrderWorkStatusColumn(endpointOrType, col))
}

/**
 * True when a WorkClocks request failed because the endpoint is not available yet.
 */
export function shouldTreatClockFetchAsUnavailable(err) {
  const status = Number(err?.status ?? err?.response?.status ?? 0)
  return status === 404 || status === 405 || status === 501
}

const sessionDedupKey = (session, fallbackIdx) => {
  if (session?.sessionUid) return `uid:${String(session.sessionUid).trim()}`
  if (session?.id !== undefined && session?.id !== null && String(session.id).trim() !== '') {
    return `id:${String(session.id).trim()}`
  }
  return `idx:${fallbackIdx}`
}

const sessionStartMs = (session) => {
  const parsed = parseAuditTimestamp(session?.startedAtUtc, { assumeUtc: true })
  return parsed ? parsed.getTime() : 0
}

/**
 * Collect deduplicated RUNNING sessions from either a session array or an order summary payload.
 */
export function extractRunningSessionsForOrder(sessionsOrSummary, { entityType = '', entityId = null } = {}) {
  if (!sessionsOrSummary) return []

  const expectedType = normalizeWorkClockEntityType(entityType)
  const expectedId = resolveWorkClockOrderId(entityId)
  const isSummaryObj = !Array.isArray(sessionsOrSummary) && typeof sessionsOrSummary === 'object'
  const summaryEntityId = isSummaryObj ? resolveWorkClockOrderId(sessionsOrSummary.entityId) : ''

  const rawList = Array.isArray(sessionsOrSummary)
    ? sessionsOrSummary
    : [
        ...(Array.isArray(sessionsOrSummary.activeSessions) ? sessionsOrSummary.activeSessions : []),
        ...(Array.isArray(sessionsOrSummary.sessions) ? sessionsOrSummary.sessions : [])
      ]

  const byKey = new Map()
  rawList.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return
    const normalized = normalizeWorkClockSession(raw)
    if (!formatWorkClockStatus(normalized.status).isRunning) return

    if (expectedType && normalized.entityType) {
      const sessType = normalizeWorkClockEntityType(normalized.entityType) || normalized.entityType
      if (sessType !== expectedType) return
    }

    if (expectedId) {
      const sessId = resolveWorkClockOrderId(normalized.entityId) || summaryEntityId
      if (sessId && sessId !== expectedId) return
      if (!sessId && !isSummaryObj) return
    }

    const key = sessionDedupKey(normalized, idx)
    if (!byKey.has(key)) {
      byKey.set(key, normalized)
    }
  })

  return Array.from(byKey.values()).sort((a, b) => {
    const diff = sessionStartMs(b) - sessionStartMs(a)
    if (diff !== 0) return diff
    return (Number(b?.id) || 0) - (Number(a?.id) || 0)
  })
}

/**
 * Index RUNNING work clock sessions by string order ID for a single entity type.
 */
export function indexActiveWorkClocksByOrder(sessions = [], entityType = '', { nowMs = Date.now() } = {}) {
  const running = extractRunningSessionsForOrder(sessions, { entityType })
  return indexWorkClocksByOrder(running, { nowMs })
}

const sessionUserLabel = (session) => {
  const full = String(session?.userFullName ?? '').trim()
  if (full) return full
  const email = String(session?.userEmail ?? '').trim()
  if (email) return email
  const username = String(session?.username ?? '').trim()
  if (username) return username
  if (session?.userId) return `User #${session.userId}`
  return ''
}

const formatUserNamesList = (names, runningCount, maxNames) => {
  if (names.length === 0) {
    return runningCount === 1 ? 'A technician' : `${runningCount} technicians`
  }
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  if (names.length > maxNames) {
    return `${names.slice(0, maxNames).join(', ')}, +${names.length - maxNames} more`
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * Format an active clock entry, order summary, or session list into UI labels and tooltips.
 */
export function formatActiveClockSummary(
  entryOrSummaryOrSessions,
  { entityType = '', nowMs = Date.now(), maxNames = 2, includeElapsedInTooltip = false } = {}
) {
  const empty = {
    isClockedIn: false,
    runningCount: 0,
    sessions: [],
    activeUsers: [],
    usersSummary: '',
    earliestStartedAtUtc: null,
    startedAtLabel: '',
    elapsedSeconds: 0,
    elapsedLabel: '00:00:00',
    chipLabel: '',
    tooltip: ''
  }

  if (!entryOrSummaryOrSessions) return empty

  const isObj = !Array.isArray(entryOrSummaryOrSessions) && typeof entryOrSummaryOrSessions === 'object'
  const sessions = extractRunningSessionsForOrder(entryOrSummaryOrSessions, { entityType })
  const flaggedActive = Boolean(
    isObj && (entryOrSummaryOrSessions.hasActiveClock === true || Number(entryOrSummaryOrSessions.runningCount) > 0)
  )
  const runningCount = Math.max(
    sessions.length,
    isObj ? (Number(entryOrSummaryOrSessions.runningCount) || (flaggedActive ? 1 : 0)) : 0
  )

  if (runningCount <= 0) return empty

  const seenLower = new Set()
  const activeUsers = []
  const addUser = (rawName) => {
    const clean = String(rawName ?? '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seenLower.has(key)) return
    seenLower.add(key)
    activeUsers.push(clean)
  }

  sessions.forEach((sess) => addUser(sessionUserLabel(sess)))
  if (isObj && Array.isArray(entryOrSummaryOrSessions.activeUsers)) {
    entryOrSummaryOrSessions.activeUsers.forEach(addUser)
  }

  const usersSummary = formatUserNamesList(activeUsers, runningCount, maxNames)

  let earliestMs = null
  let earliestStartedAtUtc = null
  for (const sess of sessions) {
    if (!sess.startedAtUtc) continue
    const parsed = parseAuditTimestamp(sess.startedAtUtc, { assumeUtc: true })
    if (!parsed) continue
    const ms = parsed.getTime()
    if (earliestMs === null || ms < earliestMs) {
      earliestMs = ms
      earliestStartedAtUtc = parsed.toISOString()
    }
  }

  let startedAtLabel = ''
  if (earliestStartedAtUtc) {
    const formatted = formatClockTimestamp(earliestStartedAtUtc)
    if (formatted && formatted !== '—') {
      startedAtLabel = formatted
    }
  }

  let elapsedSeconds = 0
  if (earliestMs !== null && Number.isFinite(nowMs)) {
    elapsedSeconds = Math.max(0, Math.floor((nowMs - earliestMs) / 1000))
  } else {
    elapsedSeconds = sessions.reduce(
      (maxSec, sess) => Math.max(maxSec, computeLiveElapsedSeconds(sess, nowMs)),
      0
    )
  }

  const elapsedLabel = formatClockTimer(elapsedSeconds)
  const chipLabel = runningCount > 1 ? `${runningCount} clocked in` : 'Clocked in'

  const details = []
  if (startedAtLabel) details.push(`started ${startedAtLabel}`)
  if (includeElapsedInTooltip && elapsedSeconds > 0) details.push(`${elapsedLabel} elapsed`)
  const detailSuffix = details.length > 0 ? ` (${details.join(', ')})` : ''
  const tooltip = `Clocked in by ${usersSummary}${detailSuffix}. Status changes are locked unless forced.`

  return {
    isClockedIn: true,
    runningCount,
    sessions,
    activeUsers,
    usersSummary,
    earliestStartedAtUtc,
    startedAtLabel,
    elapsedSeconds,
    elapsedLabel,
    chipLabel,
    tooltip
  }
}

/**
 * Return 'are' when multiple techs are clocked in, otherwise 'is'.
 */
export function formatClockedInUsersVerb(summary) {
  if (!summary || typeof summary !== 'object') return 'is'
  const userCount = Array.isArray(summary.activeUsers) ? summary.activeUsers.length : 0
  const runningCount = Number(summary.runningCount) || 0
  return userCount > 1 || runningCount > 1 ? 'are' : 'is'
}

const findFieldKey = (obj, normTarget) => {
  if (!obj || typeof obj !== 'object') return ''
  return Object.keys(obj).find((k) => normalizeOrderFieldKey(k) === normTarget) || ''
}

/**
 * Detect whether any guarded JO or SO status field changed between before and after records.
 */
export function hasWorkStatusChanged({ endpoint, before = {}, after = {}, columns = [] } = {}) {
  const entityType = normalizeWorkClockEntityType(endpoint)
  if (!entityType) return { changed: false, fields: [] }

  const watchedNorms = ORDER_WORK_STATUS_FIELDS[entityType] || []
  const colByNorm = new Map()
  for (const col of getOrderWorkStatusColumns(entityType, columns)) {
    const norm = normalizeOrderFieldKey(col)
    if (!colByNorm.has(norm)) colByNorm.set(norm, col)
  }

  const fields = []
  for (const normKey of watchedNorms) {
    const beforeKey = findFieldKey(before, normKey)
    const afterKey = findFieldKey(after, normKey)
    const colName = afterKey || beforeKey || colByNorm.get(normKey) || normKey
    const beforeVal = beforeKey ? before[beforeKey] : undefined
    const afterVal = afterKey ? after[afterKey] : undefined

    if (normalizeStatusToken(beforeVal) !== normalizeStatusToken(afterVal)) {
      fields.push({
        col: colName,
        fieldKey: normKey,
        from: beforeVal !== null && beforeVal !== undefined ? String(beforeVal).trim() : '',
        to: afterVal !== null && afterVal !== undefined ? String(afterVal).trim() : ''
      })
    }
  }

  return {
    changed: fields.length > 0,
    fields
  }
}

/**
 * Format a short summary list of clocked-in orders for the toolbar pill tooltip.
 */
export function formatToolbarActiveClockTooltip(activeByOrderId = {}, entityType = '', maxItems = 5) {
  if (!activeByOrderId || typeof activeByOrderId !== 'object') return ''
  const entries = Object.entries(activeByOrderId).filter(([, entry]) => Number(entry?.runningCount) > 0)
  if (entries.length === 0) return 'No active clocked-in orders'

  entries.sort(([a], [b]) => {
    const numA = Number(a)
    const numB = Number(b)
    if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
      return numA - numB
    }
    return String(a).localeCompare(String(b))
  })

  const prefix = formatWorkClockEntityShortLabel(entityType) || 'Order'
  const shown = entries.slice(0, maxItems).map(([orderId, entry]) => {
    const summary = formatActiveClockSummary(entry, { entityType })
    return `${prefix} #${orderId} (${summary.usersSummary})`
  })
  const extra = entries.length - shown.length
  if (extra > 0) {
    shown.push(`+${extra} more`)
  }
  return `Active clocks: ${shown.join(', ')}. Click to open Stop Clock.`
}
