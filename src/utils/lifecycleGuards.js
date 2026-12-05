// Gene - Dec, 5, 2026: checks for KYC Job Order gating, Billing provisioning readiness, duplicate Service Orders, and cancelling Applications with open Job Orders
import {
  CLOSED_APPLICATION_STATUSES,
  normalizeStatusToken
} from './applicationJobOrderAutomation.js'
import {
  indexServiceOrdersBySubscriber,
  getSubscriberServiceOrderHistory
} from './subscriberServiceOrder.js'

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

const TERMINAL_JOB_ORDER_TOKENS = new Set([
  'cancelled',
  'canceled',
  'activated',
  'completed',
  'done',
  'failed'
])

/**
 * Check whether an Application's KYC flags require an explicit admin confirmation before creating a Job Order.
 */
export function evaluateCreateJobOrderKycGate(kycEvaluation) {
  if (!kycEvaluation || typeof kycEvaluation !== 'object' || !kycEvaluation.isFlagged) {
    return {
      requiresConfirm: false,
      level: kycEvaluation?.level || 'clean',
      highFlagCount: Number(kycEvaluation?.highFlagCount) || 0,
      flagTitles: [],
      warnings: []
    }
  }

  const flags = Array.isArray(kycEvaluation.flags) ? kycEvaluation.flags : []
  const highFlagCount = Number(kycEvaluation.highFlagCount) || 0
  const flagTitles = flags.map(f => toTrimmed(f?.title)).filter(Boolean)
  const requiresConfirm = Boolean(
    kycEvaluation.isFlagged &&
    !kycEvaluation.isVerifiedOverride &&
    (kycEvaluation.level === 'high' || highFlagCount > 0)
  )

  const previewTitles = flagTitles.slice(0, 3).join(', ')
  const extraCount = Math.max(0, flagTitles.length - 3)
  const summarySuffix = previewTitles
    ? ` (${previewTitles}${extraCount > 0 ? `, +${extraCount} more` : ''})`
    : ''

  const warnings = [{
    code: requiresConfirm ? 'KYC_HIGH_RISK_GATE' : 'KYC_REVIEW_WARNING',
    severity: requiresConfirm ? 'danger' : 'warn',
    title: requiresConfirm ? 'High-risk KYC flags detected' : 'KYC flags need review',
    message: requiresConfirm
      ? `This application has ${highFlagCount || flags.length} high-risk KYC flag(s)${summarySuffix} and has not been marked Verified OK yet. Confirm below before creating a Job Order.`
      : `This application has ${flags.length} KYC warning(s)${summarySuffix}. Review the details before dispatching.`
  }]

  return {
    requiresConfirm,
    level: kycEvaluation.level || 'medium',
    highFlagCount,
    flagTitles,
    warnings
  }
}

/**
 * Inspect an Activated Job Order against existing BillingDetails and required subscriber fields before provisioning.
 */
export function evaluateBillingProvisionReadiness({
  jobOrder = {},
  existingBillingRecords = [],
  plansList = []
} = {}) {
  const jo = jobOrder && typeof jobOrder === 'object' ? jobOrder : {}
  const explicitAccountNo = toTrimmed(jo.accountNo ?? jo.accountNumber)
  const fallbackAccountNo = toTrimmed(jo.applicationId ?? jo.id)
  const resolvedAccountNo = explicitAccountNo || fallbackAccountNo
  const username = toTrimmed(jo.username)

  const rawPlanId = jo.planId ?? jo.plan_id ?? jo.choose_Plan ?? jo.plan
  const plans = Array.isArray(plansList) ? plansList : []
  const planObj = plans.find(p =>
    (rawPlanId !== undefined && rawPlanId !== null && String(p?.id) === String(rawPlanId)) ||
    (toTrimmed(p?.name).toLowerCase() !== '' && toTrimmed(p?.name).toLowerCase() === toTrimmed(rawPlanId).toLowerCase())
  )
  const resolvedPlan = toTrimmed(planObj?.name) || toTrimmed(rawPlanId)

  const modemSn = toTrimmed(jo.modemRouterSN ?? jo.routerModemSn ?? jo.routermodemsn)
  const lcp = toTrimmed(jo.lcpId ?? jo.lcp)
  const nap = toTrimmed(jo.napId ?? jo.nap)
  const port = toTrimmed(jo.portId ?? jo.port)
  const lcpNapPort = toTrimmed(jo.lcpnapportId ?? jo.lcpNapPort)
  const plantParts = [lcp, nap, port].filter(Boolean)
  const plantLabel = plantParts.length ? plantParts.join(' / ') : lcpNapPort
  const hasFullPlant = Boolean((lcp && nap && port) || lcpNapPort)

  const acctLower = resolvedAccountNo.toLowerCase()
  const userLower = username.toLowerCase()
  const records = Array.isArray(existingBillingRecords) ? existingBillingRecords : []
  const existingMatch = records.find(row => {
    if (!row || typeof row !== 'object') return false
    const rowAcct = toTrimmed(row.accountNo ?? row.accountNumber ?? row.accountno).toLowerCase()
    const rowUser = toTrimmed(row.username ?? row.name).toLowerCase()
    if (acctLower && rowAcct && rowAcct === acctLower) return true
    if (userLower && rowUser && rowUser === userLower) return true
    return false
  }) || null

  const checklist = [
    {
      key: 'accountNo',
      label: 'Account #',
      value: resolvedAccountNo || 'Missing',
      status: explicitAccountNo ? 'ok' : (resolvedAccountNo ? 'warn' : 'missing'),
      note: explicitAccountNo
        ? ''
        : (resolvedAccountNo ? 'Missing on Job Order; falling back to Application/Job Order ID.' : 'Required before billing sync.')
    },
    {
      key: 'username',
      label: 'RADIUS Username',
      value: username || 'Missing',
      status: username ? 'ok' : 'warn',
      note: username ? '' : 'Needed so Subscribers matches RADIUS accounts cleanly.'
    },
    {
      key: 'plan',
      label: 'Plan',
      value: resolvedPlan || 'Missing',
      status: resolvedPlan ? 'ok' : 'missing',
      note: resolvedPlan ? '' : 'No broadband plan selected on this Job Order.'
    },
    {
      key: 'modemRouterSN',
      label: 'Modem / Router SN',
      value: modemSn || 'Missing',
      status: modemSn ? 'ok' : 'warn',
      note: modemSn ? '' : 'Hardware serial is blank.'
    },
    {
      key: 'plant',
      label: 'LCP / NAP / Port',
      value: plantLabel || 'Missing',
      status: hasFullPlant ? 'ok' : 'warn',
      note: hasFullPlant ? '' : 'Plant port details are incomplete.'
    }
  ]

  const warnings = []
  if (existingMatch) {
    const existingId = existingMatch.id ?? existingMatch.Id
    const matchedAcct = toTrimmed(existingMatch.accountNo ?? existingMatch.accountNumber)
    const matchedUser = toTrimmed(existingMatch.username)
    const descriptor = [
      matchedAcct ? `Account # ${matchedAcct}` : '',
      matchedUser ? `username "${matchedUser}"` : ''
    ].filter(Boolean).join(' / ') || 'this subscriber'

    warnings.push({
      code: 'BILLING_ALREADY_EXISTS',
      severity: 'danger',
      title: 'Already provisioned',
      message: `Billing record${existingId ? ` #${existingId}` : ''} already exists for ${descriptor}. Provisioning again will create a duplicate billing account.`
    })
  }

  if (!explicitAccountNo && fallbackAccountNo) {
    warnings.push({
      code: 'BILLING_FALLBACK_ACCOUNT_NO',
      severity: 'warn',
      title: 'Fallback Account # used',
      message: `Job Order has no Account # set, so provisioning will fall back to "${fallbackAccountNo}".`
    })
  }

  const missingLabels = checklist
    .filter(item => item.key !== 'accountNo' && item.status !== 'ok')
    .map(item => item.label)
  if (missingLabels.length > 0) {
    warnings.push({
      code: 'BILLING_INCOMPLETE_FIELDS',
      severity: 'warn',
      title: 'Incomplete provisioning details',
      message: `Missing ${missingLabels.join(', ')} on this Job Order. You can still provision now and fill them in later.`
    })
  }

  const missingCount = checklist.filter(item => item.status !== 'ok').length

  return {
    existingMatch,
    resolvedAccountNo,
    resolvedPlan,
    username,
    checklist,
    warnings,
    hasDuplicate: Boolean(existingMatch),
    missingCount
  }
}

/**
 * Find active Service Orders already open for the same subscriber account or username.
 */
export function findActiveServiceOrderConflicts({
  accountNumber = '',
  username = '',
  serviceOrders = [],
  excludeId = null
} = {}) {
  const acct = toTrimmed(accountNumber)
  const user = toTrimmed(username)
  if (!acct && !user) {
    return { hasConflict: false, activeOrders: [], latestActive: null, warning: null }
  }

  const index = indexServiceOrdersBySubscriber(serviceOrders)
  const history = getSubscriberServiceOrderHistory({ accountNo: acct, username: user }, index)
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''

  const activeOrders = (history.active || []).filter(so => {
    const idStr = so?.id !== undefined && so?.id !== null ? toTrimmed(so.id) : ''
    return !(excludeStr && idStr && idStr === excludeStr)
  })

  if (activeOrders.length === 0) {
    return { hasConflict: false, activeOrders: [], latestActive: null, warning: null }
  }

  const latestActive = activeOrders[0]
  const latestId = latestActive.id ?? latestActive.Id
  const statusLabel = toTrimmed(latestActive.visitStatus || latestActive.supportStatus || 'Open')
  const assignee = toTrimmed(latestActive.assignedEmail)

  return {
    hasConflict: true,
    activeOrders,
    latestActive,
    warning: {
      code: 'DUPLICATE_ACTIVE_SERVICE_ORDER',
      severity: 'warn',
      title: 'Active Service Order already exists',
      message: `Subscriber already has ${activeOrders.length} open Service Order(s) (${latestId ? `#${latestId} ` : ''}${statusLabel}${assignee ? `, assigned to ${assignee}` : ''}).`,
      actionLabel: 'Open existing ticket',
      actionPayload: { type: 'open-service-order', record: latestActive }
    }
  }
}

/**
 * Warn when an Application is moved to a closed status while its linked Job Order is still open.
 */
export function getCancelAppWithActiveJobOrderWarning({
  nextStatus = '',
  linkedJobOrder = null
} = {}) {
  if (!linkedJobOrder || typeof linkedJobOrder !== 'object') return null
  const nextToken = normalizeStatusToken(nextStatus)
  if (!nextToken || !CLOSED_APPLICATION_STATUSES.has(nextToken)) return null

  const joStatus = toTrimmed(linkedJobOrder.status || linkedJobOrder.Status)
  const joToken = normalizeStatusToken(joStatus)
  if (TERMINAL_JOB_ORDER_TOKENS.has(joToken)) return null

  const joId = linkedJobOrder.id ?? linkedJobOrder.Id ?? ''
  return {
    code: 'APP_CANCEL_ACTIVE_JO',
    severity: 'warn',
    title: 'Linked Job Order is still active',
    message: `Linked Job Order${joId ? ` #${joId}` : ''} is still "${joStatus || 'Active'}". Update or cancel that Job Order too so technicians are not dispatched.`,
    actionLabel: 'Open Job Order',
    actionPayload: { type: 'go-to-linked-jo' }
  }
}

/**
 * True when opening a Job Order in Edit silently filled a blank billingDay with '1'.
 */
export function wasJobOrderBillingDayAutoDefaulted(originalBillingDay, currentBillingDay) {
  const wasBlank = (
    originalBillingDay === null ||
    originalBillingDay === undefined ||
    String(originalBillingDay).trim() === ''
  )
  return wasBlank && String(currentBillingDay ?? '').trim() === '1'
}
