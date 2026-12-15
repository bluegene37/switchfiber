// Gene - Dec, 15, 2026: pure workflow helpers for Job Order status remarks, assignment locks, auto install date, and plan ID resolution
import { normalizeStatusToken } from './applicationJobOrderAutomation.js'

export const JOB_ORDER_STATUS_REMARK_REASONS = Object.freeze([
  'Not Available',
  'No pole attachment',
  'No facility',
  'Passing private property',
  'Request by sub',
  'Pole issue',
  'For add nap',
  'No response'
])

const RESCHEDULE_OR_FAILED_TOKENS = new Set(['reschedule', 'rescheduled', 'failed'])
const JO_ASSIGNMENT_LOCKED_TOKENS = new Set(['completed', 'activated', 'done', 'cancelled', 'canceled'])
const SO_VISIT_LOCKED_TOKENS = new Set(['done', 'completed', 'cancelled', 'canceled'])
const SO_SUPPORT_LOCKED_TOKENS = new Set(['resolved', 'closed', 'cancelled', 'canceled'])
const JO_COMPLETION_STATUS_TOKENS = new Set(['completed', 'activated'])

/**
 * Check if a status value represents Rescheduled or Failed.
 */
export function isRescheduledOrFailedStatus(value) {
  return RESCHEDULE_OR_FAILED_TOKENS.has(normalizeStatusToken(value))
}

/**
 * True when a Job Order is Rescheduled or Failed and still lacks statusRemarks.
 */
export function needsJobOrderStatusRemarks({ status, onsiteStatus, statusRemarks } = {}) {
  if (!isRescheduledOrFailedStatus(status) && !isRescheduledOrFailedStatus(onsiteStatus)) {
    return false
  }
  return String(statusRemarks ?? '').trim() === ''
}

/**
 * Check whether Team/User assignment should be locked on a JO or SO row.
 */
export function isWorkRowAssignmentLocked(entityType, row) {
  if (!row || typeof row !== 'object') return false
  const kind = String(entityType || '').trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')

  if (kind === 'SERVICE_ORDER' || kind === 'SERVICEORDER' || kind === 'SERVICE_ORDERS') {
    const visitToken = normalizeStatusToken(row.visitStatus ?? row.visit_status)
    const supportToken = normalizeStatusToken(row.supportStatus ?? row.support_status)
    return SO_VISIT_LOCKED_TOKENS.has(visitToken) || SO_SUPPORT_LOCKED_TOKENS.has(supportToken)
  }

  const statusToken = normalizeStatusToken(row.status)
  const onsiteToken = normalizeStatusToken(row.onsiteStatus ?? row.onsite_status)
  return JO_ASSIGNMENT_LOCKED_TOKENS.has(statusToken) || onsiteToken === 'done'
}

/**
 * True when Job Order status or onsiteStatus indicates completed installation.
 */
export function isJobOrderCompletionStatus({ status, onsiteStatus } = {}) {
  return (
    normalizeStatusToken(onsiteStatus) === 'done' ||
    JO_COMPLETION_STATUS_TOKENS.has(normalizeStatusToken(status))
  )
}

/**
 * True when a Job Order has reached Completed or Activated status and is eligible
 * for Subscription Agreement PDF preview / email delivery.
 */
export function isJobOrderContractEligible(record) {
  if (!record || typeof record !== 'object') return false
  return JO_COMPLETION_STATUS_TOKENS.has(normalizeStatusToken(record.status))
}

const parseValidAnchorDate = (raw) => {
  if (!raw) return null
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw
  }
  const str = String(raw).trim()
  if (!str || str.startsWith('0001-01-01')) return null
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymd) {
    const y = Number(ymd[1])
    const m = Number(ymd[2]) - 1
    const d = Number(ymd[3])
    const local = new Date(y, m, d)
    return Number.isNaN(local.getTime()) ? null : local
  }
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const hasExistingDateValue = (val) => {
  if (val === null || val === undefined) return false
  if (val instanceof Date) return !Number.isNaN(val.getTime())
  const str = String(val).trim()
  if (!str || str === '-' || str.toLowerCase() === 'null' || str.startsWith('0001-01-01')) {
    return false
  }
  return true
}

/**
 * Return a local midnight Date for dateInstalled when a Job Order reaches Done/Completed/Activated
 * and no installation date is set yet; returns null otherwise.
 */
export function resolveAutoJobOrderDateInstalled({
  status,
  onsiteStatus,
  currentDateInstalled,
  endTimeStamp,
  now = new Date()
} = {}) {
  if (!isJobOrderCompletionStatus({ status, onsiteStatus })) return null
  if (hasExistingDateValue(currentDateInstalled)) return null

  const fallbackNow = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date()
  const base = parseValidAnchorDate(endTimeStamp) || fallbackNow
  return new Date(base.getFullYear(), base.getMonth(), base.getDate())
}

const isPositiveIntStr = (val) => {
  const str = String(val ?? '').trim()
  return /^\d+$/.test(str) && Number(str) > 0
}

const stripTrailingParen = (val) => String(val ?? '').trim().replace(/\s*\([^)]*\)\s*$/, '').trim()

const compactPlanKey = (val) => (
  String(val ?? '')
    .toLowerCase()
    .replace(/₱|php/gi, '')
    .replace(/\bplan\b/gi, '')
    .replace(/\bp(?=\d)/gi, '')
    .replace(/[^a-z0-9]/g, '')
)

/**
 * Resolve a Job Order planId (numeric ID or legacy plan name/label) to a valid numeric plan ID string.
 */
export function resolveJobOrderPlanId(rawPlanValue, plansList = []) {
  if (rawPlanValue === null || rawPlanValue === undefined) {
    return { planId: '', matched: false, isNumericId: false, plan: null }
  }
  const trimmed = String(rawPlanValue).trim()
  if (!trimmed) {
    return { planId: '', matched: false, isNumericId: false, plan: null }
  }

  const plans = Array.isArray(plansList) ? plansList : []

  if (isPositiveIntStr(trimmed)) {
    const found = plans.find(p => p && String(p.id ?? '').trim() === trimmed) || null
    if (found || plans.length === 0) {
      return { planId: trimmed, matched: Boolean(found), isNumericId: true, plan: found }
    }
    return { planId: '', matched: false, isNumericId: false, plan: null }
  }

  const lower = trimmed.toLowerCase()
  for (const plan of plans) {
    if (!plan || !isPositiveIntStr(plan.id)) continue
    const candidates = [
      plan.name,
      plan.label,
      stripTrailingParen(plan.label),
      plan.value
    ]
    if (candidates.some(c => c !== null && c !== undefined && String(c).trim().toLowerCase() === lower)) {
      return { planId: String(plan.id).trim(), matched: true, isNumericId: true, plan }
    }
  }

  const targetCompact = compactPlanKey(trimmed)
  if (targetCompact) {
    for (const plan of plans) {
      if (!plan || !isPositiveIntStr(plan.id)) continue
      const keys = new Set([
        compactPlanKey(plan.name),
        compactPlanKey(plan.label),
        compactPlanKey(stripTrailingParen(plan.label))
      ])
      const amount = Number(plan.amount)
      if (Number.isFinite(amount) && amount > 0 && plan.name) {
        keys.add(`${compactPlanKey(plan.name)}${Math.round(amount)}`)
      }
      keys.delete('')
      if (keys.has(targetCompact)) {
        return { planId: String(plan.id).trim(), matched: true, isNumericId: true, plan }
      }
    }
  }

  const digitGroups = trimmed.match(/\d+/g)
  if (digitGroups && digitGroups.length === 1) {
    const price = Number(digitGroups[0])
    const alphaPrefix = targetCompact.replace(/\d+/g, '')
    if (price > 0 && alphaPrefix.length >= 3) {
      const priceMatch = plans.find(plan => {
        if (!plan || !isPositiveIntStr(plan.id)) return false
        const amount = Number(plan.amount)
        if (!Number.isFinite(amount) || Math.round(amount) !== price) return false
        const planAlpha = compactPlanKey(plan.name || plan.label).replace(/\d+/g, '')
        return Boolean(planAlpha && (planAlpha.includes(alphaPrefix) || alphaPrefix.includes(planAlpha)))
      })
      if (priceMatch) {
        return { planId: String(priceMatch.id).trim(), matched: true, isNumericId: true, plan: priceMatch }
      }
    }
  }

  return { planId: '', matched: false, isNumericId: false, plan: null }
}
