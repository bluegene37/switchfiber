// Gene - Dec, 5, 2026: unit and wiring tests for Pack B lifecycle and billing guards
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  evaluateCreateJobOrderKycGate,
  evaluateBillingProvisionReadiness,
  findActiveServiceOrderConflicts,
  getCancelAppWithActiveJobOrderWarning,
  wasJobOrderBillingDayAutoDefaulted
} from '../src/utils/lifecycleGuards.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8')

test('evaluateCreateJobOrderKycGate requires confirmation only on unverified high-risk KYC evaluations', () => {
  assert.deepEqual(evaluateCreateJobOrderKycGate(null), {
    requiresConfirm: false,
    level: 'clean',
    highFlagCount: 0,
    flagTitles: [],
    warnings: []
  })

  const highRisk = evaluateCreateJobOrderKycGate({
    level: 'high',
    isFlagged: true,
    isVerifiedOverride: false,
    highFlagCount: 2,
    flags: [
      { title: 'Duplicate Mobile Number' },
      { title: 'Disposable / Test Email Domain' }
    ]
  })
  assert.equal(highRisk.requiresConfirm, true)
  assert.equal(highRisk.warnings[0].severity, 'danger')
  assert.match(highRisk.warnings[0].message, /Duplicate Mobile Number/)

  const verifiedOverride = evaluateCreateJobOrderKycGate({
    level: 'verified',
    isFlagged: false,
    isVerifiedOverride: true,
    highFlagCount: 2,
    flags: [{ title: 'Duplicate Mobile Number' }]
  })
  assert.equal(verifiedOverride.requiresConfirm, false)
  assert.deepEqual(verifiedOverride.warnings, [])

  const mediumRisk = evaluateCreateJobOrderKycGate({
    level: 'medium',
    isFlagged: true,
    isVerifiedOverride: false,
    highFlagCount: 0,
    flags: [{ title: 'Missing House Front Photo' }]
  })
  assert.equal(mediumRisk.requiresConfirm, false)
  assert.equal(mediumRisk.warnings[0].severity, 'warn')
})

test('evaluateBillingProvisionReadiness detects duplicate billing rows, fallback account numbers, and missing hardware/plant fields', () => {
  const readinessDup = evaluateBillingProvisionReadiness({
    jobOrder: {
      id: 90,
      applicationId: 400,
      planId: 2,
      username: 'sub_001',
      modemRouterSN: '',
      lcp: 'LCP-1'
    },
    existingBillingRecords: [
      { id: 15, accountNo: '400', username: 'sub_001' }
    ],
    plansList: [
      { id: 2, name: 'Switch 100Mbps' }
    ]
  })

  assert.equal(readinessDup.hasDuplicate, true)
  assert.equal(readinessDup.resolvedAccountNo, '400')
  assert.equal(readinessDup.resolvedPlan, 'Switch 100Mbps')
  const codes = readinessDup.warnings.map(w => w.code)
  assert.ok(codes.includes('BILLING_ALREADY_EXISTS'))
  assert.ok(codes.includes('BILLING_FALLBACK_ACCOUNT_NO'))
  assert.ok(codes.includes('BILLING_INCOMPLETE_FIELDS'))

  const readinessReady = evaluateBillingProvisionReadiness({
    jobOrder: {
      id: 91,
      accountNo: '2026001',
      planId: 'Switch 100Mbps',
      username: 'sub_002',
      modemRouterSN: 'SN9988',
      lcp: 'LCP-1',
      nap: 'NAP-2',
      port: 'P4'
    },
    existingBillingRecords: [
      { id: 15, accountNo: '400', username: 'sub_001' }
    ],
    plansList: []
  })

  assert.equal(readinessReady.hasDuplicate, false)
  assert.equal(readinessReady.missingCount, 0)
  assert.deepEqual(readinessReady.warnings, [])
})

test('findActiveServiceOrderConflicts catches open tickets for the same account or username while excluding self on edit', () => {
  const serviceOrders = [
    { id: 101, accountNumber: '20230001', username: 'juan_fiber', visitStatus: 'Scheduled', assignedEmail: 'tech1@example.com' },
    { id: 102, accountNumber: '20230001', username: 'juan_fiber', visitStatus: 'Done' },
    { id: 103, accountNumber: '20230002', username: 'other', visitStatus: 'In Progress' }
  ]

  const found = findActiveServiceOrderConflicts({
    accountNumber: '20230001',
    username: 'juan_fiber',
    serviceOrders
  })
  assert.equal(found.hasConflict, true)
  assert.equal(found.activeOrders.length, 1)
  assert.equal(found.latestActive.id, 101)
  assert.equal(found.warning.code, 'DUPLICATE_ACTIVE_SERVICE_ORDER')

  const selfEdit = findActiveServiceOrderConflicts({
    accountNumber: '20230001',
    username: 'juan_fiber',
    serviceOrders,
    excludeId: 101
  })
  assert.equal(selfEdit.hasConflict, false)
  assert.equal(selfEdit.warning, null)
})

test('getCancelAppWithActiveJobOrderWarning fires only for closed application status with non-terminal linked Job Order', () => {
  const activeWarn = getCancelAppWithActiveJobOrderWarning({
    nextStatus: 'Cancelled',
    linkedJobOrder: { id: 77, status: 'Inprogress' }
  })
  assert.ok(activeWarn)
  assert.equal(activeWarn.code, 'APP_CANCEL_ACTIVE_JO')
  assert.match(activeWarn.message, /#77/)

  assert.equal(getCancelAppWithActiveJobOrderWarning({
    nextStatus: 'Cancelled',
    linkedJobOrder: { id: 77, status: 'Cancelled' }
  }), null)

  assert.equal(getCancelAppWithActiveJobOrderWarning({
    nextStatus: 'Schedule',
    linkedJobOrder: { id: 77, status: 'Inprogress' }
  }), null)
})

test('wasJobOrderBillingDayAutoDefaulted detects blank -> 1 transitions only', () => {
  assert.equal(wasJobOrderBillingDayAutoDefaulted(null, '1'), true)
  assert.equal(wasJobOrderBillingDayAutoDefaulted(undefined, '1'), true)
  assert.equal(wasJobOrderBillingDayAutoDefaulted('', '1'), true)
  assert.equal(wasJobOrderBillingDayAutoDefaulted(null, '15'), false)
  assert.equal(wasJobOrderBillingDayAutoDefaulted('1', '1'), false)
  assert.equal(wasJobOrderBillingDayAutoDefaulted(22, '22'), false)
})

test('Pack B UI components and DynamicApiTable wire KYC gate, Billing readiness dialog, KYC local note, and popover warning', () => {
  const dialogSrc = read('src/components/ProvisionBillingReadinessDialog.vue')
  const kycSrc = read('src/components/ApplicationKycCard.vue')
  const tableSrc = read('src/components/DynamicApiTable.vue')

  assert.match(dialogSrc, /sfa-tracker-dialog-provision-billing/)
  assert.match(dialogSrc, /sfa-tracker-provision-duplicate-alert/)
  assert.match(dialogSrc, /sfa-tracker-confirm-provision-btn/)
  assert.match(dialogSrc, /defineEmits\(\['update:visible',\s*'confirm',\s*'open-existing-billing'\]\)/)

  assert.match(kycSrc, /Saved on this browser only/)
  assert.match(kycSrc, /Saved in this browser only/)

  assert.match(tableSrc, /import ProvisionBillingReadinessDialog from '\.\/ProvisionBillingReadinessDialog\.vue'/)
  assert.match(tableSrc, /createJoKycGate/)
  assert.match(tableSrc, /confirmProvisionBillingFromJobOrder/)
  assert.match(tableSrc, /const ENABLE_PROVISION_BILLING_UI = false/)
  assert.match(tableSrc, /ENABLE_PROVISION_BILLING_UI && isJobOrderEndpoint && isJobOrderActivatedRecord\(viewFormData\) && !readOnly/)
  assert.match(tableSrc, /<ProvisionBillingReadinessDialog[\s\S]*?v-if="ENABLE_PROVISION_BILLING_UI"/)
  assert.match(tableSrc, /sfa-tracker-quick-status-warning/)
  assert.match(tableSrc, /editJobOrderOriginalBillingDay/)
})
