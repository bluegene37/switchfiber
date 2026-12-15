// Gene - Dec, 15, 2026: unit and wiring tests for Set 3 Dec 15 SwitchFiber Admin fixes (#1, #2, #3, #4, #10, #11, #12, #13)
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  JOB_ORDER_STATUS_REMARK_REASONS,
  isRescheduledOrFailedStatus,
  needsJobOrderStatusRemarks,
  isWorkRowAssignmentLocked,
  isJobOrderCompletionStatus,
  isJobOrderContractEligible,
  resolveAutoJobOrderDateInstalled,
  resolveJobOrderPlanId
} from '../src/utils/jobOrderWorkflow.js'
import {
  REQUIRED_CANONICAL_STATUS_OPTIONS,
  SERVICE_ORDER_EQUIPMENT_FIELDS,
  mergeRequiredCanonicalStatuses,
  isServiceOrderEquipmentRepairCategory,
  hasAnyServiceOrderEquipmentData,
  shouldShowServiceOrderEquipmentSection,
  isServiceOrderRescheduledOrFailed,
  needsServiceOrderVisitRemarks,
  buildServiceOrderVisitorOptions
} from '../src/utils/serviceOrderWorkflow.js'
import { buildServiceOrderQuickStatusPatchPayload } from '../src/services/serviceOrders.js'
import { buildQuickStatusUpdateRequest } from '../src/utils/tableQuickStatus.js'
import { applyApplicationStatusLocally } from '../src/utils/applicationQuickStatus.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepo = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

const SAMPLE_PLANS = [
  { id: 1, name: 'SwitchLite Plan 699', label: 'SwitchLite Plan 699 (₱699)', amount: 699 },
  { id: 2, name: 'SwitchConnect Plan 799', label: 'SwitchConnect Plan 799 (₱799)', amount: 799 },
  { id: 3, name: 'SwitchNet Plan 999', label: 'SwitchNet Plan 999 (₱999)', amount: 999 },
  { id: 4, name: 'SwitchSpeed Plan 1299', label: 'SwitchSpeed Plan 1299 (₱1,299)', amount: 1299 }
]

describe('Dec 15 Admin #1: Job Order Status Remarks popup helpers', () => {
  test('recognizes Reschedule / Rescheduled / Failed variants and requires remarks when blank', () => {
    assert.ok(JOB_ORDER_STATUS_REMARK_REASONS.includes('No pole attachment'))
    assert.ok(JOB_ORDER_STATUS_REMARK_REASONS.includes('Not Available'))

    assert.equal(isRescheduledOrFailedStatus('Rescheduled'), true)
    assert.equal(isRescheduledOrFailedStatus('reschedule'), true)
    assert.equal(isRescheduledOrFailedStatus('FAILED'), true)
    assert.equal(isRescheduledOrFailedStatus('Completed'), false)
    assert.equal(isRescheduledOrFailedStatus('Done'), false)

    assert.equal(needsJobOrderStatusRemarks({ status: 'Rescheduled', onsiteStatus: '', statusRemarks: '' }), true)
    assert.equal(needsJobOrderStatusRemarks({ status: 'Inprogress', onsiteStatus: 'Failed', statusRemarks: '   ' }), true)
    assert.equal(needsJobOrderStatusRemarks({ status: 'Failed', onsiteStatus: 'Failed', statusRemarks: 'No pole attachment' }), false)
    assert.equal(needsJobOrderStatusRemarks({ status: 'Completed', onsiteStatus: 'Done', statusRemarks: '' }), false)
  })
})

describe('Dec 15 Admin #3 & #4: Service Order Concern, Repair Category & Conditional Equipment', () => {
  test('mergeRequiredCanonicalStatuses adds Transfer LCP/NAP, Replace Modem, and Upgrade/Downgrade unless disabled', () => {
    const concernOpts = mergeRequiredCanonicalStatuses(
      [{ label: 'No Internet', value: 'No Internet' }],
      'CONCERN',
      []
    )
    assert.ok(concernOpts.some(o => o.value === 'Transfer LCP/NAP'))

    const disabledConcernOpts = mergeRequiredCanonicalStatuses(
      [{ label: 'No Internet', value: 'No Internet' }],
      'CONCERN',
      [{ type: 'CONCERN', name: 'Transfer LCP/NAP', isEnabled: false }]
    )
    assert.equal(disabledConcernOpts.some(o => o.value === 'Transfer LCP/NAP'), false)

    const repairOpts = mergeRequiredCanonicalStatuses(
      [{ label: 'Resplice', value: 'Resplice' }],
      'REPAIR_CATEGORY',
      []
    )
    assert.ok(repairOpts.some(o => o.value === 'Replace Modem'))
    assert.ok(repairOpts.some(o => o.value === 'Upgrade/Downgrade'))
    assert.ok(REQUIRED_CANONICAL_STATUS_OPTIONS.CONCERN.length >= 1)
  })

  test('shows Equipment Replacement & Pullout only for Replace Modem, Pullout, Transfer LCP/NAP, Upgrade/Downgrade, or legacy View data', () => {
    for (const cat of [
      'Replace Modem',
      'Change Modem',
      'Modem Replacement',
      'Replace Router',
      'Pullout',
      'Transfer LCP/NAP',
      'Transfer LCP / NAP / PORT',
      'Upgrade/Downgrade',
      'Upgrade/Downgrade Plan'
    ]) {
      assert.equal(isServiceOrderEquipmentRepairCategory(cat), true, `${cat} must show equipment section`)
      assert.equal(shouldShowServiceOrderEquipmentSection({ repairCategory: cat, scope: 'edit' }), true)
    }

    for (const cat of ['', 'Resplice', 'Fiber Cut', 'Replace Patch Cord', 'Relocate Router', 'Update VLAN', 'Others']) {
      assert.equal(isServiceOrderEquipmentRepairCategory(cat), false, `${cat || 'blank'} must hide equipment section`)
      assert.equal(shouldShowServiceOrderEquipmentSection({ repairCategory: cat, scope: 'edit' }), false)
    }

    assert.equal(SERVICE_ORDER_EQUIPMENT_FIELDS.includes('pulloutCPESN'), true)
    assert.equal(hasAnyServiceOrderEquipmentData({ pulloutCPESN: 'CPE-991' }), true)
    assert.equal(hasAnyServiceOrderEquipmentData({ pulloutCPESN: ' - ', newPLAN: '' }), false)
    assert.equal(
      shouldShowServiceOrderEquipmentSection({ repairCategory: 'Resplice', record: { newLCP: 'LCP-01' }, scope: 'view' }),
      true
    )
    assert.equal(
      shouldShowServiceOrderEquipmentSection({ repairCategory: 'Resplice', record: { newLCP: 'LCP-01' }, scope: 'edit' }),
      false
    )
  })
})

describe('Dec 15 Admin #10: Lock Team/User assignment on completed/closed rows', () => {
  test('locks Completed/Activated/Done/Cancelled Job Orders while keeping active/failed/rescheduled assignable', () => {
    for (const row of [
      { status: 'Completed' },
      { status: 'Activated' },
      { status: 'Done' },
      { status: 'Cancelled' },
      { status: 'Inprogress', onsiteStatus: 'Done' }
    ]) {
      assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', row), true)
    }

    for (const row of [
      { status: 'Inprogress', onsiteStatus: 'InProgress' },
      { status: 'Scheduled', onsiteStatus: '' },
      { status: 'Failed', onsiteStatus: 'Failed' },
      { status: 'Rescheduled', onsiteStatus: 'Rescheduled' }
    ]) {
      assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', row), false)
    }

    assert.equal(isWorkRowAssignmentLocked('SERVICE_ORDER', { visitStatus: 'Done' }), true)
    assert.equal(isWorkRowAssignmentLocked('SERVICE_ORDER', { supportStatus: 'Resolved' }), true)
    assert.equal(isWorkRowAssignmentLocked('SERVICE_ORDER', { visitStatus: 'Scheduled', supportStatus: 'Pending' }), false)
  })
})

describe('Dec 15 Admin #12: Auto-fill Date Installed on Job Order completion', () => {
  test('auto-fills local midnight Date from endTimeStamp or current time when blank and preserves existing dates', () => {
    assert.equal(isJobOrderCompletionStatus({ status: 'Completed' }), true)
    assert.equal(isJobOrderCompletionStatus({ status: 'Activated' }), true)
    assert.equal(isJobOrderCompletionStatus({ onsiteStatus: 'Done' }), true)
    assert.equal(isJobOrderCompletionStatus({ status: 'Inprogress', onsiteStatus: 'Failed' }), false)

    const fromEnd = resolveAutoJobOrderDateInstalled({
      status: 'Inprogress',
      onsiteStatus: 'Done',
      currentDateInstalled: '',
      endTimeStamp: '2026-12-14T16:45:00'
    })
    assert.ok(fromEnd instanceof Date)
    assert.equal(fromEnd.getFullYear(), 2026)
    assert.equal(fromEnd.getMonth(), 11)
    assert.equal(fromEnd.getDate(), 14)

    const fallbackNow = new Date(2026, 11, 15, 21, 5, 0)
    const fromNow = resolveAutoJobOrderDateInstalled({
      status: 'Completed',
      currentDateInstalled: null,
      endTimeStamp: '',
      now: fallbackNow
    })
    assert.ok(fromNow instanceof Date)
    assert.equal(fromNow.getFullYear(), 2026)
    assert.equal(fromNow.getMonth(), 11)
    assert.equal(fromNow.getDate(), 15)

    assert.equal(
      resolveAutoJobOrderDateInstalled({
        status: 'Completed',
        currentDateInstalled: '2026-12-10T00:00:00',
        now: fallbackNow
      }),
      null
    )
    assert.equal(
      resolveAutoJobOrderDateInstalled({
        status: 'Scheduled',
        currentDateInstalled: '',
        now: fallbackNow
      }),
      null
    )
  })
})

describe('Dec 15 Admin #13: Job Order planId name-to-ID resolution', () => {
  test('resolves numeric IDs, exact plan names, legacy P-prefixed names, and rejects invalid strings', () => {
    assert.deepEqual(resolveJobOrderPlanId('3', SAMPLE_PLANS).planId, '3')
    assert.equal(resolveJobOrderPlanId(2, SAMPLE_PLANS).planId, '2')
    assert.equal(resolveJobOrderPlanId('SwitchNet Plan 999', SAMPLE_PLANS).planId, '3')
    assert.equal(resolveJobOrderPlanId('SwitchConnect Plan 799 (₱799)', SAMPLE_PLANS).planId, '2')
    assert.equal(resolveJobOrderPlanId('SwitchConnect - P799', SAMPLE_PLANS).planId, '2')
    assert.equal(resolveJobOrderPlanId('SwitchSpeed 1299', SAMPLE_PLANS).planId, '4')

    const missing = resolveJobOrderPlanId('', SAMPLE_PLANS)
    assert.equal(missing.isNumericId, false)

    const unknown = resolveJobOrderPlanId('Legacy Discontinued Plan', SAMPLE_PLANS)
    assert.equal(unknown.isNumericId, false)

    const staleNumeric = resolveJobOrderPlanId('99999', SAMPLE_PLANS)
    assert.equal(staleNumeric.isNumericId, false)

    // When plansList has not loaded yet, valid positive integers remain valid
    assert.equal(resolveJobOrderPlanId('3', []).isNumericId, true)
    assert.equal(resolveJobOrderPlanId('SwitchNet Plan 999', []).isNumericId, false)
  })
})

describe('Dec 15 Admin wiring in DynamicApiTable.vue and JobOrderStatusRemarksDialog.vue', () => {
  test('wires JobOrderStatusRemarksDialog, assignee lock, signedContractImage removal, equipment gating, and dateInstalled manualInput=false', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    const dialogSrc = readRepo('src/components/JobOrderStatusRemarksDialog.vue')

    assert.ok(dialogSrc.includes('JOB_ORDER_STATUS_REMARK_REASONS'))
    assert.ok(dialogSrc.includes("emit('confirm', normalizedRemarks.value)"))

    assert.ok(tableSrc.includes('<JobOrderStatusRemarksDialog'))
    assert.ok(tableSrc.includes('!isRowWorkAssignmentLocked(slotProps.data)'))
    assert.ok(tableSrc.includes('!isRowWorkAssignmentLocked(editFormData)'))
    assert.ok(tableSrc.includes('!isRowWorkAssignmentLocked(viewFormData)'))
    assert.ok(tableSrc.includes("norm === 'signedcontractimage'"))
    assert.ok(tableSrc.includes('isServiceOrderSectionAllowed'))
    assert.ok(tableSrc.includes(":manualInput=\"!(isJobOrderEndpoint && normalizeColKey(col) === 'dateinstalled')\""))
    assert.ok(tableSrc.includes('resolveJobOrderPlanId('))
  })
})

describe('Dec 15 Admin #2: Service Order Reschedule / Failed Visit Details popup', () => {
  test('detects Reschedule / Rescheduled / Failed on visitStatus or supportStatus and requires visitBy + visitRemarks', () => {
    assert.equal(isServiceOrderRescheduledOrFailed({ visitStatus: 'Reschedule', supportStatus: 'Pending' }), true)
    assert.equal(isServiceOrderRescheduledOrFailed({ visitStatus: 'Rescheduled', supportStatus: 'For Visit' }), true)
    assert.equal(isServiceOrderRescheduledOrFailed({ visitStatus: 'Scheduled', supportStatus: 'Failed' }), true)
    assert.equal(isServiceOrderRescheduledOrFailed({ visitStatus: 'Done', supportStatus: 'Resolved' }), false)
    assert.equal(isServiceOrderRescheduledOrFailed({ visitStatus: 'Scheduled', supportStatus: 'inprogress' }), false)

    assert.equal(needsServiceOrderVisitRemarks({
      visitStatus: 'Reschedule',
      supportStatus: 'Pending',
      visitBy: '',
      visitRemarks: 'Client requested tomorrow'
    }), true)
    assert.equal(needsServiceOrderVisitRemarks({
      visitStatus: 'Failed',
      supportStatus: 'Pending',
      visitBy: 'Juan Cruz',
      visitRemarks: '   '
    }), true)
    assert.equal(needsServiceOrderVisitRemarks({
      visitStatus: 'Scheduled',
      supportStatus: 'Failed',
      visitBy: 'Juan Cruz',
      visitRemarks: 'No one home'
    }), false)
    assert.equal(needsServiceOrderVisitRemarks({
      visitStatus: 'Done',
      supportStatus: 'Resolved',
      visitBy: '',
      visitRemarks: ''
    }), false)
  })

  test('buildServiceOrderVisitorOptions combines user names, row visitBy, and currentVisitBy without duplicates', () => {
    const opts = buildServiceOrderVisitorOptions(
      [
        { fname: 'Juan', mname: 'D.', lname: 'Cruz' },
        { firstName: 'Ana', lastName: 'Reyes' },
        { username: 'tech.b' }
      ],
      [
        { visitBy: 'juan d. cruz' },
        { VisitBy: 'Mark Santos' },
        { visitBy: '  ' }
      ],
      'Field Team Alpha'
    )
    assert.deepEqual(opts, [
      'Ana Reyes',
      'Field Team Alpha',
      'Juan D. Cruz',
      'Mark Santos',
      'tech.b'
    ])
  })

  test('quick-status helpers include capped visitBy and visitRemarks only when provided and update row locally', () => {
    const plainPatch = buildServiceOrderQuickStatusPatchPayload({
      record: { id: 10, visitStatus: 'Scheduled' },
      statusKey: 'visitStatus',
      nextStatus: 'Done',
      loggedInUserId: '5',
      authUserEmail: 'ops@switchfiber.com'
    })
    assert.equal('visitBy' in plainPatch, false)
    assert.equal('visitRemarks' in plainPatch, false)

    const longBy = 'A'.repeat(130)
    const longRemarks = 'B'.repeat(1050)
    const { payload, method } = buildQuickStatusUpdateRequest({
      endpoint: 'ServiceOrders',
      record: { id: 11, visitStatus: 'Scheduled' },
      recordId: 11,
      col: 'visitStatus',
      nextStatus: 'Reschedule',
      context: {
        loggedInUserId: '7',
        authUserEmail: 'noc@switchfiber.com',
        visitBy: ` ${longBy} `,
        visitRemarks: ` ${longRemarks} `
      }
    })
    assert.equal(method, 'patch')
    assert.equal(payload.visitStatus, 'Reschedule')
    assert.equal(payload.visitBy.length, 100)
    assert.equal(payload.visitRemarks.length, 1000)

    const updatedRows = applyApplicationStatusLocally(
      [{ id: 11, visitStatus: 'Scheduled', VisitBy: '', visitRemarks: '' }],
      11,
      'visitStatus',
      'Failed',
      {
        modifiedBy: '7',
        modifiedDate: '2026-12-15T14:00:00.000Z',
        extraFields: { visitBy: 'Juan Cruz', visitRemarks: 'Gate locked' }
      }
    )
    assert.equal(updatedRows[0].visitStatus, 'Failed')
    assert.equal(updatedRows[0].VisitBy, 'Juan Cruz')
    assert.equal(updatedRows[0].visitRemarks, 'Gate locked')
  })

  test('ServiceOrderVisitRemarksDialog.vue and DynamicApiTable.vue wire Visited By + Onsite Remarks without Status Remarks', () => {
    const soDialogSrc = readRepo('src/components/ServiceOrderVisitRemarksDialog.vue')
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')

    assert.ok(soDialogSrc.includes('id="so-visit-by-input"'))
    assert.ok(soDialogSrc.includes('id="so-onsite-remarks-input"'))
    assert.ok(soDialogSrc.includes('Visited By'))
    assert.ok(soDialogSrc.includes('Onsite Remarks'))
    assert.equal(soDialogSrc.toLowerCase().includes('statusremarks'), false)
    assert.equal(soDialogSrc.includes('Status Remarks'), false)
    assert.equal(soDialogSrc.includes('JOB_ORDER_STATUS_REMARK_REASONS'), false)

    assert.ok(tableSrc.includes('<ServiceOrderVisitRemarksDialog'))
    assert.ok(tableSrc.includes('onServiceOrderStatusChange'))
    assert.ok(tableSrc.includes('needsServiceOrderVisitRemarks'))
    assert.ok(tableSrc.includes('shouldShowServiceOrderVisitRemarksBlock'))
    assert.ok(tableSrc.includes("openServiceOrderVisitRemarksPopup('quick-status'"))
  })
})

describe('Dec 15 Contract PDF & Activated Subscriber Sync wiring', () => {
  test('isJobOrderContractEligible matches Completed and Activated statuses only', () => {
    assert.equal(isJobOrderContractEligible({ status: 'Completed' }), true)
    assert.equal(isJobOrderContractEligible({ status: 'Activated' }), true)
    assert.equal(isJobOrderContractEligible({ status: 'activated' }), true)
    assert.equal(isJobOrderContractEligible({ status: 'Inprogress' }), false)
    assert.equal(isJobOrderContractEligible({ status: 'Scheduled' }), false)
    assert.equal(isJobOrderContractEligible(null), false)
  })

  test('JobOrderService exposes v2 subscriber sync, contract send, and contract PDF blob endpoints', () => {
    const joServiceSrc = readRepo('src/services/jobOrders.js')
    assert.ok(joServiceSrc.includes('buildV2AuditHeaders'))
    assert.ok(joServiceSrc.includes('syncJobOrderSubscriber('))
    assert.ok(joServiceSrc.includes('/sync-subscriber'))
    assert.ok(joServiceSrc.includes('sendJobOrderContract('))
    assert.ok(joServiceSrc.includes('/contract/send'))
    assert.ok(joServiceSrc.includes('getJobOrderContractPdfBlob('))
    assert.ok(joServiceSrc.includes('/contract/pdf'))
  })

  test('DynamicApiTable.vue wires post-save Contract PDF / sync workflows and View Details modal buttons', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    assert.ok(tableSrc.includes('triggerJobOrderPostSaveWorkflows'))
    assert.ok(tableSrc.includes('openJobOrderContractPdf'))
    assert.ok(tableSrc.includes('resendJobOrderContractEmail'))
    assert.ok(tableSrc.includes('isJobOrderContractEligible(viewFormData)'))
    assert.ok(tableSrc.includes('sfa-tracker-view-contract-pdf-btn'))
    assert.ok(tableSrc.includes('sfa-tracker-view-email-contract-btn'))
  })
})
