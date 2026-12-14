export function normalizeWorkClockEntityType(value) {
  const token = String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[-\s]+/g, '_')
  if (
    token === 'JO' ||
    token === 'JOB_ORDER' ||
    token === 'JOBORDER' ||
    token === 'JOB_ORDERS' ||
    token === 'JOBORDERS'
  ) {
    return 'JOB_ORDER'
  }
  if (
    token === 'SO' ||
    token === 'SERVICE_ORDER' ||
    token === 'SERVICEORDER' ||
    token === 'SERVICE_ORDERS' ||
    token === 'SERVICEORDERS'
  ) {
    return 'SERVICE_ORDER'
  }
  return token
}

export function computeLiveElapsedSeconds(session, nowMs = Date.now()) {
  if (!session || typeof session !== 'object') return 0
  const status = String(session.status || '').trim().toUpperCase()
  if (status === 'RUNNING') {
    const startedMs = session.startedAtUtc ? Date.parse(session.startedAtUtc) : NaN
    if (Number.isFinite(startedMs)) {
      return Math.max(0, Math.floor((nowMs - startedMs) / 1000))
    }
    return Math.max(0, Math.floor(Number(session.elapsedSeconds || 0)))
  }
  const rawDuration = session.durationSeconds ?? session.elapsedSeconds ?? 0
  const numeric = Number(rawDuration)
  return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : 0
}

export function formatClockDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const hh = String(hours).padStart(2, '0')
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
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
