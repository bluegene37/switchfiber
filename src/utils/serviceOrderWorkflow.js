// Gene - Dec, 15, 2026: pure workflow helpers for Service Order canonical dropdowns, conditional equipment visibility, and Reschedule/Failed visit details
import { normalizeStatusToken, normalizeStatusType } from '../services/status.js'
import { isRescheduledOrFailedStatus } from './jobOrderWorkflow.js'

export const REQUIRED_CANONICAL_STATUS_OPTIONS = Object.freeze({
  CONCERN: Object.freeze([
    { label: 'Transfer LCP/NAP', value: 'Transfer LCP/NAP' }
  ]),
  REPAIR_CATEGORY: Object.freeze([
    { label: 'Replace Modem', value: 'Replace Modem' },
    { label: 'Upgrade/Downgrade', value: 'Upgrade/Downgrade' },
    { label: 'Disconnect', value: 'Disconnect' },
    { label: 'Reconnect', value: 'Reconnect' }
  ])
})

export function deriveSupportStatusFromVisitStatus(visitStatus) {
  const token = normalizeStatusToken(visitStatus)
  if (!token || token === 'inprogress') return 'In Progress'
  if (token === 'pending') return 'Pending'
  if (token === 'scheduled' || token === 'dispatched' || token === 'reschedule' || token === 'rescheduled') return 'For Visit'
  if (token === 'done' || token === 'completed') return 'Resolved'
  if (token === 'cancelled' || token === 'canceled') return 'Cancelled'
  if (token === 'failed') return 'Failed'
  return 'In Progress'
}

export const SERVICE_ORDER_EQUIPMENT_FIELDS = Object.freeze([
  'pulloutRouterModel',
  'pulloutRouterModelSN',
  'pulloutCPESN',
  'pulloutRemarks',
  'newRouterModemSN',
  'newPLAN',
  'newLCP',
  'newNAP',
  'newPORT',
  'newVLAN'
])

/**
 * Append required canonical options when missing from live /api/Status data,
 * unless the admin explicitly disabled that option in Status maintenance.
 */
export function mergeRequiredCanonicalStatuses(options = [], typeCode = '', rawStatusRecords = []) {
  const merged = Array.isArray(options) ? options.map(opt => ({ ...opt })) : []
  const type = normalizeStatusType(typeCode)
  const required = REQUIRED_CANONICAL_STATUS_OPTIONS[type]
  if (!required || required.length === 0) return merged

  const disabledTokens = new Set()
  if (Array.isArray(rawStatusRecords)) {
    for (const row of rawStatusRecords) {
      if (!row || typeof row !== 'object') continue
      if (normalizeStatusType(row.type) !== type) continue
      if (row.isEnabled === false || row.isEnable === false || row.isActive === false) {
        const tok = normalizeStatusToken(row.name ?? row.value)
        if (tok) disabledTokens.add(tok)
      }
    }
  }

  const existingTokens = new Set()
  for (const opt of merged) {
    const tok = normalizeStatusToken(opt?.value ?? opt?.name ?? opt?.label)
    if (tok) existingTokens.add(tok)
  }

  for (const item of required) {
    const tok = normalizeStatusToken(item.value)
    if (!tok || existingTokens.has(tok) || disabledTokens.has(tok)) continue
    merged.push({ label: item.label, value: item.value })
    existingTokens.add(tok)
  }

  return merged
}

/**
 * True when repairCategory matches Replace Modem, Pullout, Transfer LCP/NAP, or Upgrade/Downgrade.
 */
export function isServiceOrderEquipmentRepairCategory(repairCategory) {
  const token = String(repairCategory ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
  if (!token) return false

  if (
    token === 'replacemodem' ||
    token === 'changemodem' ||
    token === 'modemreplacement' ||
    token === 'replacerouter' ||
    (token.includes('replace') && token.includes('modem'))
  ) {
    return true
  }

  if (token === 'pullout' || token.includes('pullout')) {
    return true
  }

  if (token.startsWith('transferlcp') || token.includes('transferlcpnap')) {
    return true
  }

  if (
    token.includes('upgradedowngrade') ||
    token === 'upgrade' ||
    token === 'downgrade' ||
    token.includes('upgradeplan') ||
    token.includes('downgradeplan')
  ) {
    return true
  }

  return false
}

/**
 * Check if a Service Order record already stores any equipment replacement or pullout value.
 */
export function hasAnyServiceOrderEquipmentData(record) {
  if (!record || typeof record !== 'object') return false
  const byLower = new Map()
  for (const [k, v] of Object.entries(record)) {
    byLower.set(String(k).toLowerCase(), v)
  }

  return SERVICE_ORDER_EQUIPMENT_FIELDS.some(field => {
    const raw = byLower.get(field.toLowerCase())
    if (raw === null || raw === undefined) return false
    const trimmed = String(raw).trim()
    return Boolean(trimmed && trimmed !== '-' && trimmed.toLowerCase() !== 'null')
  })
}

/**
 * Show Service Order Equipment Replacement & Pullout only for matching repair categories,
 * or in View Details when historical equipment data is present.
 */
export function shouldShowServiceOrderEquipmentSection({ repairCategory, concern = '', record = null, scope = 'edit' } = {}) {
  if (isServiceOrderEquipmentRepairCategory(repairCategory) || isServiceOrderEquipmentRepairCategory(concern)) return true
  if (scope === 'view' && hasAnyServiceOrderEquipmentData(record)) return true
  return false
}

/**
 * True when Service Order visitStatus or supportStatus represents Rescheduled or Failed.
 */
export function isServiceOrderRescheduledOrFailed({ visitStatus, supportStatus } = {}) {
  return isRescheduledOrFailedStatus(visitStatus) || isRescheduledOrFailedStatus(supportStatus)
}

/**
 * True when a Service Order is Rescheduled or Failed and lacks Visited By or Onsite Remarks.
 */
export function needsServiceOrderVisitRemarks({ visitStatus, supportStatus, visitBy, visitRemarks } = {}) {
  if (!isServiceOrderRescheduledOrFailed({ visitStatus, supportStatus })) {
    return false
  }
  return String(visitBy ?? '').trim() === '' || String(visitRemarks ?? '').trim() === ''
}

const formatVisitorDisplayName = (user) => {
  if (!user || typeof user !== 'object') return ''
  const fullName = [
    user.fname || user.firstName || user.first_name,
    user.mname || user.middleName || user.middle_name,
    user.lname || user.lastName || user.last_name
  ].filter(Boolean).join(' ').trim()
  return String(fullName || user.name || user.fullName || user.description || user.username || '').trim()
}

/**
 * Build deduplicated, sorted string options for the Service Order Visited By dropdown.
 */
export function buildServiceOrderVisitorOptions(users = [], rows = [], currentVisitBy = '') {
  const seen = new Set()
  const out = []

  const addCandidate = (raw) => {
    const clean = String(raw ?? '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(clean)
  }

  for (const user of Array.isArray(users) ? users : []) {
    addCandidate(formatVisitorDisplayName(user))
  }
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row && typeof row === 'object') {
      addCandidate(row.visitBy ?? row.VisitBy)
    }
  }
  addCandidate(currentVisitBy)

  return out.sort((a, b) => a.localeCompare(b))
}
