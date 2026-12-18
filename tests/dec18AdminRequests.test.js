import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { unwrapApiBlob } from '../src/utils/emailHelpers.js'
import {
  deriveSupportStatusFromVisitStatus,
  shouldShowServiceOrderEquipmentSection
} from '../src/utils/serviceOrderWorkflow.js'
import { DEFAULT_TABLE_COLUMNS_BY_KEY } from '../src/utils/menuTableSettings.js'
import { isArchivedFormField } from '../src/utils/formFieldArchive.js'
import { isWorkRowAssignmentLocked } from '../src/utils/jobOrderWorkflow.js'
import { mapSubscriberToServiceOrderDraft } from '../src/utils/subscriberServiceOrder.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readSrc = (relPath) => fs.readFileSync(path.resolve(__dirname, '../src', relPath), 'utf8')

test('unwrapApiBlob normalizes octet-stream or untyped Blob to application/pdf', async () => {
  const rawBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52])
  const octetBlob = new Blob([rawBytes], { type: 'application/octet-stream' })
  const coercedFromOctet = unwrapApiBlob(octetBlob, 'application/pdf')
  assert.equal(coercedFromOctet.type, 'application/pdf')
  assert.equal(coercedFromOctet.size, rawBytes.length)

  const emptyTypeBlob = new Blob([rawBytes], { type: '' })
  const coercedFromEmpty = unwrapApiBlob(emptyTypeBlob, 'application/pdf')
  assert.equal(coercedFromEmpty.type, 'application/pdf')
})

test('deriveSupportStatusFromVisitStatus maps visit statuses consistently', () => {
  assert.equal(deriveSupportStatusFromVisitStatus('In Progress'), 'In Progress')
  assert.equal(deriveSupportStatusFromVisitStatus('inprogress'), 'In Progress')
  assert.equal(deriveSupportStatusFromVisitStatus('Done'), 'Resolved')
  assert.equal(deriveSupportStatusFromVisitStatus('Completed'), 'Resolved')
  assert.equal(deriveSupportStatusFromVisitStatus('Failed'), 'Failed')
  assert.equal(deriveSupportStatusFromVisitStatus('Reschedule'), 'For Visit')
  assert.equal(deriveSupportStatusFromVisitStatus('Scheduled'), 'For Visit')
})

test('shouldShowServiceOrderEquipmentSection reacts to concern as well as repairCategory', () => {
  assert.equal(
    shouldShowServiceOrderEquipmentSection({ repairCategory: '', concern: 'Pullout', scope: 'edit' }),
    true
  )
  assert.equal(
    shouldShowServiceOrderEquipmentSection({ repairCategory: '', concern: 'Modem Pull Out Request', scope: 'create' }),
    true
  )
  assert.equal(
    shouldShowServiceOrderEquipmentSection({ repairCategory: '', concern: 'No Internet', scope: 'edit' }),
    false
  )
})

test('menuTableSettings & formFieldArchive align with subscriber dateInstalled and SO supportStatus removal', () => {
  const subscriberCols = DEFAULT_TABLE_COLUMNS_BY_KEY.subscribers
  assert.ok(subscriberCols.includes('dateInstalled'))
  assert.ok(subscriberCols.includes('billingStatus'))
  assert.ok(subscriberCols.includes('accountBalance'))

  const soCols = DEFAULT_TABLE_COLUMNS_BY_KEY.service_orders
  assert.equal(soCols.includes('supportStatus'), false)
  assert.ok(soCols.includes('visitStatus'))

  assert.equal(isArchivedFormField('ServiceOrders', 'supportStatus'), true)

  const draft = mapSubscriberToServiceOrderDraft({ id: 1, fullName: 'Test Sub' })
  assert.equal(draft.visitStatus, 'In Progress')
  assert.equal(draft.supportStatus, 'In Progress')
})

test('SendEmailDialog, DynamicApiTable, ServiceOrderList, and style.css implement PDF preview, Activated clock history read-only, opaque drawers & actions, Billing filter, and SO visitStatus KPIs', () => {
  const sendDialogSrc = readSrc('components/SendEmailDialog.vue')
  const dynamicTableSrc = readSrc('components/DynamicApiTable.vue')
  const soListSrc = readSrc('views/ServiceOrderList.vue')
  const styleSrc = readSrc('style.css')

  assert.equal(sendDialogSrc.includes("openContractPdf(false)"), true)
  assert.equal(sendDialogSrc.includes('v-model:visible="pdfPreviewVisible"'), true)
  assert.equal(sendDialogSrc.includes("window.open(blobUrl, '_blank', 'noopener,noreferrer')"), false)

  assert.equal(dynamicTableSrc.includes('v-model:visible="contractPdfPreviewVisible"'), true)
  assert.equal(dynamicTableSrc.includes("window.open(blobUrl, '_blank', 'noopener,noreferrer')"), false)
  assert.equal(dynamicTableSrc.includes("if (!joId || normalizeStatusToken(statusVal) !== 'activated') return null"), true)
  assert.equal(dynamicTableSrc.includes('isActivatedJobOrderRow'), false)
  assert.equal(dynamicTableSrc.includes('v-else-if="!isRowWorkAssignmentLocked(viewFormData)"'), true)
  assert.equal(dynamicTableSrc.includes('if (isRowWorkAssignmentLocked(viewFormData.value)) return'), true)
  assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', { status: 'Activated' }), true)
  assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', { status: 'Completed' }), true)
  assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', { status: 'Done' }), true)
  assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', { status: 'Cancelled' }), true)
  assert.equal(isWorkRowAssignmentLocked('JOB_ORDER', { status: 'Scheduled' }), false)
  assert.equal(dynamicTableSrc.includes('v-model="selectedBillingStatusFilter"'), true)
  assert.equal(dynamicTableSrc.includes('merged.billingStatus = selectedBillingStatusFilter.value'), true)
  assert.equal(dynamicTableSrc.includes("'action-row-slot'") || dynamicTableSrc.includes('class="action-row-slot"'), true)
  assert.equal(dynamicTableSrc.includes("startsWith('0001-01-01')"), true)
  assert.equal(dynamicTableSrc.includes("label: 'Disconnect', value: 'Disconnect'"), true)
  assert.equal(dynamicTableSrc.includes("label: 'Reconnect', value: 'Reconnect'"), true)
  assert.equal(styleSrc.includes('td.frozen-actions-col'), true)
  assert.equal(styleSrc.includes('.p-drawer'), true)
  assert.equal(soListSrc.includes('s.byVisitStatus'), true)
  assert.equal(soListSrc.includes('bySupportStatus'), false)
})
