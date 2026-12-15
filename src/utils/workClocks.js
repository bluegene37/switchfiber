// Gene - Dec, 14, 2026: pure normalization, formatting, timer, and return-route helpers for WorkClocks v2
// Gene - Dec, 15, 2026: merge staging user-grouping, session merge, and timestamp helpers alongside v2 helpers
import { parseAuditTimestamp } from './auditTrail.js'

export const WORK_CLOCK_ENTITY_TYPES = Object.freeze(['JOB_ORDER', 'SERVICE_ORDER'])

export const WORK_CLOCK_STATUSES = Object.freeze(['RUNNING', 'COMPLETED', 'CANCELLED'])

const RETURN_TO_LOCATE_KEYS = ['locateJobOrderId', 'locateServiceOrderId', 'locateApplicationId', 'locateSubscriberKey']

const toCleanString = (value) => {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

const toNullableString = (value) => {
  const clean = toCleanString(value)
  return clean || null
}

const toNullableNonNegInt = (value) => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return Math.max(0, Math.floor(num))
}

const toPositiveInt = (value) => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.trunc(num)
}

/**
 * Normalize an endpoint name, alias, or entity type into JOB_ORDER or SERVICE_ORDER.
 */
export function normalizeWorkClockEntityType(value) {
  const token = toCleanString(value)
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  if (!token) return ''
  if (token === 'joborder' || token === 'joborders' || token === 'jo') return 'JOB_ORDER'
  if (token === 'serviceorder' || token === 'serviceorders' || token === 'so') return 'SERVICE_ORDER'
  return ''
}

/**
 * True when an endpoint supports Stop Clock history (Job Orders or Service Orders).
 */
export function isWorkClockSupportedEndpoint(endpoint) {
  return Boolean(normalizeWorkClockEntityType(endpoint))
}

export function formatWorkClockEntityLabel(entityType) {
  const normalized = normalizeWorkClockEntityType(entityType)
  if (normalized === 'JOB_ORDER') return 'Job Order'
  if (normalized === 'SERVICE_ORDER') return 'Service Order'
  return toCleanString(entityType) || 'Order'
}

export function formatWorkClockEntityShortLabel(entityType) {
  const normalized = normalizeWorkClockEntityType(entityType)
  if (normalized === 'JOB_ORDER') return 'JO'
  if (normalized === 'SERVICE_ORDER') return 'SO'
  return ''
}

export function formatWorkClockStatus(status) {
  const raw = toCleanString(status).toUpperCase()
  const normalized = raw === 'CANCELED' ? 'CANCELLED' : raw
  if (normalized === 'RUNNING') {
    return {
      value: 'RUNNING',
      label: 'Running',
      badgeClass: 'bg-success bg-opacity-15 text-success border-success border-opacity-25',
      icon: 'pi-play-circle',
      isRunning: true
    }
  }
  if (normalized === 'COMPLETED') {
    return {
      value: 'COMPLETED',
      label: 'Completed',
      badgeClass: 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25',
      icon: 'pi-check-circle',
      isRunning: false
    }
  }
  if (normalized === 'CANCELLED') {
    return {
      value: 'CANCELLED',
      label: 'Cancelled',
      badgeClass: 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25',
      icon: 'pi-times-circle',
      isRunning: false
    }
  }
  const fallbackLabel = normalized
    ? normalized.toLowerCase().split('_').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    : 'Unknown'
  return {
    value: normalized,
    label: fallbackLabel,
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
    icon: 'pi-clock',
    isRunning: false
  }
}

export function formatWorkClockSource(source) {
  const raw = toCleanString(source)
  if (!raw) return '-'
  const upper = raw.toUpperCase()
  if (upper === 'MOBILE_TECH_APP') return 'Mobile Tech App'
  if (upper === 'ADMIN_PORTAL') return 'Admin Portal'
  if (upper === 'API') return 'API'
  return upper
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map(part => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ')
}

export function formatClockDuration(seconds) {
  const num = Number(seconds)
  if (!Number.isFinite(num) || num <= 0) return '0s'
  const total = Math.floor(num)
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad2 = (n) => String(n).padStart(2, '0')
  if (hrs > 0) {
    return `${hrs}h ${pad2(mins)}m ${pad2(secs)}s`
  }
  if (mins > 0) {
    return `${mins}m ${pad2(secs)}s`
  }
  return `${secs}s`
}

export function formatClockTimer(seconds) {
  const num = Number(seconds)
  const total = Number.isFinite(num) && num > 0 ? Math.floor(num) : 0
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad2 = (n) => String(n).padStart(2, '0')
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`
}

export function formatClockTimestamp(isoUtc) {
  if (!isoUtc) return '—'
  const date = new Date(isoUtc)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Manila'
  }).format(date)
}

export function computeLiveElapsedSeconds(session, nowMs = Date.now()) {
  if (!session || typeof session !== 'object') return 0
  const statusInfo = formatWorkClockStatus(session.status)
  if (statusInfo.isRunning) {
    const started = parseAuditTimestamp(session.startedAtUtc, { assumeUtc: true })
    if (started && Number.isFinite(nowMs)) {
      return Math.max(0, Math.floor((nowMs - started.getTime()) / 1000))
    }
    return Math.max(0, Math.floor(Number(session.elapsedSeconds) || 0))
  }
  const finished = session.durationSeconds ?? session.elapsedSeconds ?? 0
  return Math.max(0, Math.floor(Number(finished) || 0))
}

function sessionDedupKey(session) {
  if (!session || typeof session !== 'object') return ''
  if (session.sessionUid) return `uid:${String(session.sessionUid).trim()}`
  if (session.id !== undefined && session.id !== null) return `id:${String(session.id)}`
  return ''
}

export function mergeWorkClockSessions(activeItems = [], historyItems = []) {
  const byKey = new Map()
  const addItems = (list, preferIncoming) => {
    if (!Array.isArray(list)) return
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const key = sessionDedupKey(item)
      if (!key) continue
      if (preferIncoming || !byKey.has(key)) {
        byKey.set(key, item)
      }
    }
  }
  addItems(activeItems, true)
  addItems(historyItems, false)
  return Array.from(byKey.values())
}

function normalizeStatusFilter(raw) {
  const token = String(raw || 'ALL').trim().toUpperCase()
  if (token === 'STOPPED') return 'COMPLETED'
  return token || 'ALL'
}

function sessionMatchesSearch(session, needle) {
  if (!needle) return true
  const haystacks = [
    session.userFullName,
    session.userEmail,
    session.username,
    session.orderReference,
    session.customerName,
    session.entityId !== undefined && session.entityId !== null ? `#${session.entityId} ${session.entityId}` : '',
    session.startNotes,
    session.stopNotes,
    session.pauseReason,
    session.orderStatus
  ]
  return haystacks.some((val) => String(val || '').toLowerCase().includes(needle))
}

function sessionActivityMs(session) {
  const raw = session?.stoppedAtUtc || session?.modifiedAtUtc || session?.startedAtUtc || ''
  const ms = raw ? Date.parse(raw) : NaN
  return Number.isFinite(ms) ? ms : 0
}

function sessionUserKey(session) {
  const uid = session?.userId
  if (uid !== undefined && uid !== null && String(uid).trim() !== '' && Number(uid) !== 0) {
    return `id:${String(uid).trim()}`
  }
  const email = String(session?.userEmail || '').trim().toLowerCase()
  if (email) return `email:${email}`
  const username = String(session?.username || '').trim().toLowerCase()
  if (username) return `user:${username}`
  return 'unassigned'
}

export function groupWorkClocksByUser(
  sessions = [],
  { nowMs = Date.now(), statusFilter = 'ALL', search = '' } = {}
) {
  const wantedStatus = normalizeStatusFilter(statusFilter)
  const needle = String(search || '').trim().toLowerCase()
  const groupsMap = new Map()

  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session || typeof session !== 'object') continue
    const st = String(session.status || '').trim().toUpperCase() || 'COMPLETED'
    if (wantedStatus !== 'ALL' && st !== wantedStatus) continue
    if (!sessionMatchesSearch(session, needle)) continue

    const userKey = sessionUserKey(session)
    if (!groupsMap.has(userKey)) {
      const fallbackName = session.userEmail || session.username || (session.userId ? `User #${session.userId}` : 'Unassigned User')
      groupsMap.set(userKey, {
        userKey,
        userId: session.userId ?? null,
        userFullName: String(session.userFullName || '').trim() || fallbackName,
        userEmail: String(session.userEmail || '').trim(),
        username: String(session.username || '').trim(),
        runningCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        totalSessions: 0,
        totalSeconds: 0,
        latestActivityUtc: null,
        _latestActivityMs: 0,
        sessions: []
      })
    }

    const group = groupsMap.get(userKey)
    const elapsed = computeLiveElapsedSeconds(session, nowMs)
    group.sessions.push(session)
    group.totalSessions += 1
    if (st === 'RUNNING') group.runningCount += 1
    else if (st === 'CANCELLED') group.cancelledCount += 1
    else group.completedCount += 1

    if (st !== 'CANCELLED') {
      group.totalSeconds += elapsed
    }

    const actMs = sessionActivityMs(session)
    if (actMs >= group._latestActivityMs) {
      group._latestActivityMs = actMs
      group.latestActivityUtc = session.stoppedAtUtc || session.modifiedAtUtc || session.startedAtUtc || group.latestActivityUtc
    }
  }

  const groups = Array.from(groupsMap.values())
  for (const group of groups) {
    group.sessions.sort((a, b) => {
      const aRunning = String(a?.status || '').toUpperCase() === 'RUNNING' ? 1 : 0
      const bRunning = String(b?.status || '').toUpperCase() === 'RUNNING' ? 1 : 0
      if (aRunning !== bRunning) return bRunning - aRunning
      const aStart = a?.startedAtUtc ? Date.parse(a.startedAtUtc) : 0
      const bStart = b?.startedAtUtc ? Date.parse(b.startedAtUtc) : 0
      return (Number.isFinite(bStart) ? bStart : 0) - (Number.isFinite(aStart) ? aStart : 0)
    })
    delete group._latestActivityMs
  }

  groups.sort((a, b) => {
    const aHasRunning = a.runningCount > 0 ? 1 : 0
    const bHasRunning = b.runningCount > 0 ? 1 : 0
    if (aHasRunning !== bHasRunning) return bHasRunning - aHasRunning
    if (a.runningCount !== b.runningCount) return b.runningCount - a.runningCount
    if (a.totalSeconds !== b.totalSeconds) return b.totalSeconds - a.totalSeconds
    return String(a.userFullName || '').localeCompare(String(b.userFullName || ''))
  })

  return groups
}

export function indexWorkClocksByOrder(sessions = [], { nowMs = Date.now() } = {}) {
  const index = {}
  for (const session of Array.isArray(sessions) ? sessions : []) {
    if (!session || typeof session !== 'object') continue
    const id = session.entityId
    if (id === undefined || id === null || String(id).trim() === '') continue
    const orderKey = String(id).trim()
    if (!index[orderKey]) {
      index[orderKey] = {
        runningCount: 0,
        completedCount: 0,
        totalSeconds: 0,
        activeUsers: [],
        latestStoppedAtUtc: null,
        _latestStoppedMs: 0,
        _activeUserKeys: new Set(),
        sessions: []
      }
    }

    const entry = index[orderKey]
    const st = String(session.status || '').trim().toUpperCase() || 'COMPLETED'
    entry.sessions.push(session)

    if (st === 'RUNNING') {
      entry.runningCount += 1
      const label = String(session.userFullName || session.userEmail || session.username || `User #${session.userId || '?'}`).trim()
      if (label && !entry._activeUserKeys.has(label)) {
        entry._activeUserKeys.add(label)
        entry.activeUsers.push(label)
      }
    } else if (st !== 'CANCELLED') {
      entry.completedCount += 1
      if (session.stoppedAtUtc) {
        const ms = Date.parse(session.stoppedAtUtc)
        if (Number.isFinite(ms) && ms >= entry._latestStoppedMs) {
          entry._latestStoppedMs = ms
          entry.latestStoppedAtUtc = session.stoppedAtUtc
        }
      }
    }

    if (st !== 'CANCELLED') {
      entry.totalSeconds += computeLiveElapsedSeconds(session, nowMs)
    }
  }

  for (const entry of Object.values(index)) {
    delete entry._latestStoppedMs
    delete entry._activeUserKeys
  }

  return index
}

export function normalizeWorkClockSession(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const entityType = normalizeWorkClockEntityType(row.entityType) || toCleanString(row.entityType)
  const status = formatWorkClockStatus(row.status).value || toCleanString(row.status)
  return {
    id: toPositiveInt(row.id) ?? toCleanString(row.id),
    sessionUid: toCleanString(row.sessionUid),
    entityType,
    entityId: toPositiveInt(row.entityId) ?? toCleanString(row.entityId),
    orderReference: toNullableString(row.orderReference),
    customerName: toNullableString(row.customerName),
    orderStatus: toNullableString(row.orderStatus),
    userId: toPositiveInt(row.userId),
    userFullName: toNullableString(row.userFullName),
    userEmail: toNullableString(row.userEmail),
    username: toNullableString(row.username),
    status,
    startedAtUtc: toNullableString(row.startedAtUtc),
    stoppedAtUtc: toNullableString(row.stoppedAtUtc),
    durationSeconds: toNullableNonNegInt(row.durationSeconds),
    elapsedSeconds: toNullableNonNegInt(row.elapsedSeconds) ?? 0,
    startNotes: toNullableString(row.startNotes),
    stopNotes: toNullableString(row.stopNotes),
    pauseReason: toNullableString(row.pauseReason),
    source: toCleanString(row.source),
    createdAtUtc: toNullableString(row.createdAtUtc),
    modifiedAtUtc: toNullableString(row.modifiedAtUtc)
  }
}

const sortSessionsNewestFirst = (list) => {
  return [...list].sort((a, b) => {
    const aMs = parseAuditTimestamp(a?.startedAtUtc, { assumeUtc: true })?.getTime() || 0
    const bMs = parseAuditTimestamp(b?.startedAtUtc, { assumeUtc: true })?.getTime() || 0
    if (bMs !== aMs) return bMs - aMs
    return (Number(b?.id) || 0) - (Number(a?.id) || 0)
  })
}

export function normalizeWorkClockOrderSummary(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const activeSessionsRaw = Array.isArray(row.activeSessions) ? row.activeSessions : []
  const sessionsRaw = Array.isArray(row.sessions) ? row.sessions : []
  const activeSessions = sortSessionsNewestFirst(activeSessionsRaw.map(normalizeWorkClockSession))
  const sessions = sortSessionsNewestFirst(sessionsRaw.map(normalizeWorkClockSession))
  const myActiveSession = row.myActiveSession && typeof row.myActiveSession === 'object'
    ? normalizeWorkClockSession(row.myActiveSession)
    : null
  const hasActiveClock = typeof row.hasActiveClock === 'boolean'
    ? row.hasActiveClock
    : activeSessions.length > 0

  return {
    entityType: normalizeWorkClockEntityType(row.entityType) || toCleanString(row.entityType),
    entityId: toPositiveInt(row.entityId) ?? toCleanString(row.entityId),
    orderReference: toNullableString(row.orderReference),
    customerName: toNullableString(row.customerName),
    orderStatus: toNullableString(row.orderStatus),
    hasActiveClock,
    activeSessions,
    myActiveSession,
    totalCompletedSeconds: toNullableNonNegInt(row.totalCompletedSeconds) ?? 0,
    totalElapsedSeconds: toNullableNonNegInt(row.totalElapsedSeconds) ?? 0,
    sessionCount: toNullableNonNegInt(row.sessionCount) ?? sessions.length,
    firstStartedAtUtc: toNullableString(row.firstStartedAtUtc),
    latestStoppedAtUtc: toNullableString(row.latestStoppedAtUtc),
    sessions
  }
}

export function normalizeWorkClockHistoryResponse(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const rawItems = Array.isArray(raw)
    ? raw
    : (Array.isArray(row.items) ? row.items : (Array.isArray(row.data?.items) ? row.data.items : []))
  const items = rawItems.map(normalizeWorkClockSession)
  const pageSize = toPositiveInt(row.pageSize) ?? 25
  const pageNumber = toPositiveInt(row.pageNumber ?? row.page) ?? 1
  const totalCount = toNullableNonNegInt(row.totalCount) ?? items.length
  const totalPages = toNullableNonNegInt(row.totalPages) ?? (totalCount > 0 ? Math.ceil(totalCount / pageSize) : 0)

  return {
    items,
    totalCount,
    pageNumber,
    pageSize,
    totalPages,
    totalDurationSeconds: toNullableNonNegInt(row.totalDurationSeconds) ?? 0
  }
}

/**
 * Validate internal relative return paths and strip stale locate params.
 */
export function sanitizeReturnToPath(rawPath) {
  const clean = toCleanString(rawPath)
  if (!clean || !clean.startsWith('/') || clean.startsWith('//') || clean.startsWith('/\\')) {
    return ''
  }
  if (/^\/+[a-z][a-z0-9+.-]*:/i.test(clean)) {
    return ''
  }
  try {
    const parsed = new URL(clean, 'https://switchfiber.local')
    if (parsed.origin !== 'https://switchfiber.local') return ''
    const params = new URLSearchParams(parsed.search)
    for (const key of RETURN_TO_LOCATE_KEYS) {
      params.delete(key)
    }
    const qs = params.toString()
    return qs ? `${parsed.pathname}?${qs}` : parsed.pathname
  } catch {
    return ''
  }
}

export function buildRecordStopClockRoute({ endpoint, entityType, record, entityId, returnTo } = {}) {
  const resolvedType = normalizeWorkClockEntityType(entityType || endpoint)
  const resolvedId = toCleanString(entityId ?? record?.id ?? record?.Id ?? record?.ID)
  if (!resolvedType || !resolvedId) return null

  const safeReturnTo = sanitizeReturnToPath(returnTo)
  return {
    path: '/stop-clock',
    query: {
      entityType: resolvedType,
      entityId: resolvedId,
      ...(safeReturnTo ? { returnTo: safeReturnTo } : {})
    }
  }
}

export function buildOrderDetailRoute(entityType, entityId) {
  const resolvedType = normalizeWorkClockEntityType(entityType)
  const resolvedId = toCleanString(entityId)
  if (!resolvedType || !resolvedId) return null
  if (resolvedType === 'JOB_ORDER') {
    return { path: '/job-orders', query: { locateJobOrderId: resolvedId } }
  }
  if (resolvedType === 'SERVICE_ORDER') {
    return { path: '/service-orders', query: { locateServiceOrderId: resolvedId } }
  }
  return null
}

export function buildReturnToOriginRecordRoute({ returnTo, entityType, entityId } = {}) {
  const safeReturnTo = sanitizeReturnToPath(returnTo)
  const resolvedType = normalizeWorkClockEntityType(entityType)
  const resolvedId = toCleanString(entityId)

  if (safeReturnTo) {
    try {
      const parsed = new URL(safeReturnTo, 'https://switchfiber.local')
      const query = {}
      parsed.searchParams.forEach((value, key) => {
        query[key] = value
      })
      if (resolvedId) {
        if (resolvedType === 'JOB_ORDER') query.locateJobOrderId = resolvedId
        else if (resolvedType === 'SERVICE_ORDER') query.locateServiceOrderId = resolvedId
      }
      return Object.keys(query).length > 0
        ? { path: parsed.pathname, query }
        : { path: parsed.pathname }
    } catch {
      // Fall through to default route
    }
  }

  const direct = buildOrderDetailRoute(resolvedType, resolvedId)
  if (direct) return direct
  if (resolvedType === 'JOB_ORDER') return { path: '/job-orders' }
  if (resolvedType === 'SERVICE_ORDER') return { path: '/service-orders' }
  return { path: '/stop-clock' }
}
