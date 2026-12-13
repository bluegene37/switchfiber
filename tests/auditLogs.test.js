// Gene - Dec, 13, 2026: unit and wiring tests for /api/v2/AuditLogs integration
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildV2AuditHeaders, isV2WriteRequest } from '../src/services/api.js'
import { buildAuditQueryParams } from '../src/services/auditLogs.js'
import {
  extractAuditDiffEntries,
  formatAuditAction,
  formatAuditEntityLabel,
  formatAuditFieldValue,
  formatAuditSource,
  formatLogActor,
  formatManilaDateTime,
  formatOriginActor,
  formatRelativeTime,
  isEndpointAudited,
  parseAuditTimestamp,
  resolveAuditEntityFromEndpoint,
  resolveAuditTargetForRow,
  shouldCollapseAuditDiff
} from '../src/utils/auditTrail.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepoFile = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

test('buildV2AuditHeaders includes X-App-Source and optional X-Actor-Email', () => {
  assert.deepEqual(buildV2AuditHeaders('admin@switchfiber.ph'), {
    'X-App-Source': 'ADMIN_PORTAL',
    'X-Actor-Email': 'admin@switchfiber.ph'
  })
  assert.deepEqual(buildV2AuditHeaders(''), {
    'X-App-Source': 'ADMIN_PORTAL'
  })
})

test('isV2WriteRequest detects /v2/ writes and skips GETs and v1 endpoints', () => {
  assert.equal(isV2WriteRequest({ method: 'post', url: '/v2/Status' }), true)
  assert.equal(isV2WriteRequest({ method: 'PATCH', url: '/v2/Status/198' }), true)
  assert.equal(isV2WriteRequest({ method: 'put', url: 'api/v2/Status/1' }), true)
  assert.equal(isV2WriteRequest({ method: 'get', url: '/v2/Status' }), false)
  assert.equal(isV2WriteRequest({ method: 'post', url: '/Applications' }), false)
  assert.equal(isV2WriteRequest({ method: 'put', url: '/Status/APP_INPROG' }), false)
})

test('buildAuditQueryParams formats entities, dates, booleans and clamps pageSize', () => {
  const params = buildAuditQueryParams({
    entities: ['Application', 'JobOrder', 'Application'],
    action: 'UPDATE',
    fromDate: new Date(2026, 11, 1),
    toDate: '2026-12-13',
    pageSize: 999,
    fresh: true,
    includeOrigin: true,
    search: ''
  })
  assert.deepEqual(params, {
    entities: 'Application,JobOrder',
    action: 'UPDATE',
    fromDate: '2026-12-01',
    toDate: '2026-12-13',
    pageSize: 500,
    fresh: 'true',
    includeOrigin: 'true'
  })
  assert.equal('fresh' in buildAuditQueryParams({ fresh: false }), false)
})

test('resolveAuditEntityFromEndpoint maps all 9 audited entities and ignores non-audited ones', () => {
  assert.equal(resolveAuditEntityFromEndpoint('Applications'), 'Application')
  assert.equal(resolveAuditEntityFromEndpoint('JobOrders'), 'JobOrder')
  assert.equal(resolveAuditEntityFromEndpoint('ServiceOrders'), 'ServiceOrders')
  assert.equal(resolveAuditEntityFromEndpoint('BillingDetails'), 'BillingDetails')
  assert.equal(resolveAuditEntityFromEndpoint('Payments'), 'Payments')
  assert.equal(resolveAuditEntityFromEndpoint('Invoice'), 'Invoices')
  assert.equal(resolveAuditEntityFromEndpoint('Discounts'), 'Discounts')
  assert.equal(resolveAuditEntityFromEndpoint('Status'), 'Status')
  assert.equal(resolveAuditEntityFromEndpoint('LCPNapLocations'), 'LCPNapLocation')
  assert.equal(resolveAuditEntityFromEndpoint('Plans'), null)
  assert.equal(isEndpointAudited('ServiceOrders'), true)
  assert.equal(isEndpointAudited('Plans'), false)
})

test('resolveAuditTargetForRow builds entity, recordId, recordKey and title across all 9 entities', () => {
  assert.deepEqual(
    resolveAuditTargetForRow('Applications', { id: 16979, applicationid: '202612090833470016980' }),
    { entity: 'Application', recordId: '16979', recordKey: '202612090833470016980', title: 'Application #16979' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('JobOrders', { id: 5225, applicationId: '202612061005230016937', accountNo: '2023001' }),
    { entity: 'JobOrder', recordId: '5225', recordKey: '202612061005230016937', title: 'Job Order #5225' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('ServiceOrders', { id: 17309, accountNumber: '202309726' }),
    { entity: 'ServiceOrders', recordId: '17309', recordKey: '202309726', title: 'Service Order #17309' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('BillingDetails', { id: 42, accountNo: '202309726' }),
    { entity: 'BillingDetails', recordId: '42', recordKey: '202309726', title: 'Billing Account #42' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('Payments', { id: 77, accountNo: '202309726', transactionID: 'TXN-1' }),
    { entity: 'Payments', recordId: '77', recordKey: '202309726', title: 'Payment #77' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('Invoice', { id: 88, invoiceNo: 'INV-88' }),
    { entity: 'Invoices', recordId: '88', recordKey: 'INV-88', title: 'Invoice #88' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('Discounts', { id: 19, discountID: 'DISC-19' }),
    { entity: 'Discounts', recordId: '19', recordKey: 'DISC-19', title: 'Discount #19' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('Status', { id: 1, code: 'APP_INPROG', name: 'inprogress', description: 'In Progress' }),
    { entity: 'Status', recordId: '1', recordKey: 'APP_INPROG', title: 'Status: In Progress' }
  )
  assert.deepEqual(
    resolveAuditTargetForRow('LCPNapLocations', { id: 100, lcpnap: 'LCP1-NAP2' }),
    { entity: 'LCPNapLocation', recordId: '100', recordKey: 'LCP1-NAP2', title: 'LCP NAP Location #100' }
  )
  assert.equal(resolveAuditTargetForRow('Plans', { id: 1 }), null)
})

test('Asia/Manila timestamp parsing and formatting converts UTC to PHT (+8h)', () => {
  const d = parseAuditTimestamp('2026-12-12T08:52:55.69Z')
  assert.equal(d.toISOString(), '2026-12-12T08:52:55.690Z')
  const manila = formatManilaDateTime('2026-12-12T08:52:55.69Z')
  assert.match(manila, /Dec 12, 2026/)
  assert.match(manila, /4:52 PM PHT/)

  // Legacy datetime without offset uses Manila local time when assumeUtc=false
  const legacyManila = formatManilaDateTime('2026-12-09T17:13:33', { assumeUtc: false })
  assert.match(legacyManila, /Dec 9, 2026/)
  assert.match(legacyManila, /5:13 PM PHT/)

  const baseNow = Date.parse('2026-12-12T09:00:00Z')
  assert.equal(formatRelativeTime('2026-12-12T08:52:55Z', { now: baseNow }), '7m ago')
  assert.equal(formatRelativeTime('2026-12-12T08:59:30Z', { now: baseNow }), 'Just now')
})

test('extractAuditDiffEntries formats null, booleans, color swatches and collapse threshold', () => {
  assert.equal(formatAuditFieldValue(null, 'Status'), '—')
  assert.equal(formatAuditFieldValue('', 'Status'), '—')
  assert.equal(formatAuditFieldValue(true, 'isEnabled'), 'Enabled')
  assert.equal(formatAuditFieldValue(false, 'isEnabled'), 'Disabled')
  assert.equal(formatAuditFieldValue(true, 'checkpointInitialized'), 'Yes')

  const entries = extractAuditDiffEntries({
    changedFields: ['Status', 'IsEnabled', 'Color'],
    changes: {
      Status: { old: 'Pending', new: 'Approved' },
      IsEnabled: { old: false, new: true },
      Color: { old: null, new: '#22C55E' }
    }
  })
  assert.equal(entries.length, 3)
  assert.equal(entries[0].label, 'Status')
  assert.equal(entries[1].oldText, 'Disabled')
  assert.equal(entries[1].newText, 'Enabled')
  assert.equal(entries[2].oldText, '—')
  assert.equal(entries[2].newSwatch, '#22C55E')

  assert.equal(shouldCollapseAuditDiff(entries, 6), false)
  assert.equal(shouldCollapseAuditDiff([1, 2, 3, 4, 5, 6, 7], 6), true)
})

test('formatAuditAction, formatAuditSource, formatOriginActor and formatLogActor return readable metadata', () => {
  assert.equal(formatAuditAction('CREATE').label, 'CREATE')
  assert.equal(formatAuditSource('MOBILE_TECH_APP').label, 'Mobile Tech App')
  assert.equal(formatAuditEntityLabel('ServiceOrders'), 'Service Order')

  assert.deepEqual(
    formatOriginActor({ createdByName: 'Gene Ray S Medel', createdBy: 'bluegene37@gmail.com' }),
    { primary: 'Gene Ray S Medel', secondary: 'bluegene37@gmail.com' }
  )
  assert.deepEqual(formatOriginActor({ createdBy: null, createdByName: null }), {
    primary: 'Public Applicant',
    secondary: ''
  })
  assert.deepEqual(
    formatLogActor({ actorName: null, actorEmail: 'tech@switchfiber.ph', source: 'MOBILE_TECH_APP' }),
    { primary: 'tech@switchfiber.ph', secondary: '' }
  )
})

test('Router, DynamicApiTable, StatusManager and StatusV2Service wire audit trail cleanly', () => {
  const routerSrc = readRepoFile('src/router/index.js')
  assert.ok(routerSrc.includes("import('../views/AuditTrailView.vue')"), 'Audit trail routes must load AuditTrailView')
  assert.ok(routerSrc.includes("path: '/logs/error-logs'"), 'Error logs route must remain')

  const tableSrc = readRepoFile('src/components/DynamicApiTable.vue')
  assert.ok(tableSrc.includes('<AuditHistoryDrawer'), 'DynamicApiTable must mount AuditHistoryDrawer')
  assert.ok(tableSrc.includes('sfa-tracker-row-audit-btn'), 'DynamicApiTable must render row audit button')
  assert.ok(tableSrc.includes('sfa-tracker-view-audit-btn'), 'DynamicApiTable must render view modal audit button')

  const statusMgrSrc = readRepoFile('src/components/StatusManager.vue')
  assert.ok(statusMgrSrc.includes('<AuditHistoryDrawer'), 'StatusManager must mount AuditHistoryDrawer')

  const statusSvcSrc = readRepoFile('src/services/status.js')
  assert.ok(statusSvcSrc.includes('withV2AuditHeaders'), 'StatusV2Service writes must attach v2 audit headers')
})
