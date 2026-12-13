// Gene - Dec, 12, 2026: unit and source-wiring tests for read-only /api/v2 migration
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import apiClient from '../src/services/api.js'
import { CrudService, toV2Path, listV2, getByIdV2 } from '../src/services/crud.js'
import { ServiceOrderService } from '../src/services/serviceOrders.js'
import {
  V2_READ_ENDPOINTS,
  getV2ReadEndpointConfig,
  isV2ReadEndpoint,
  clampV2PageSize,
  toV2DateString,
  resolveV2SortField,
  buildV2ListParams,
  isV2SupportedClientFilterField,
  isV2SortableColumn,
  buildV2StatusCountRequests,
  parseV2PagedResponse
} from '../src/utils/v2ReadApi.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')

describe('v2ReadApi endpoint registry & helpers', () => {
  // it('registers all 7 target modules and aliases while leaving non-migrated endpoints on v1', () => {
  //   const expectedKeys = [
  //     'ServiceOrders',
  //     'Payments',
  //     'Invoice',
  //     'BillingDetails',
  //     'JobOrders',
  //     'Discounts',
  //     'Applications'
  //   ]
  //   assert.deepEqual(
  //     Object.values(V2_READ_ENDPOINTS).map(c => c.key),
  //     expectedKeys
  //   )
  //
  //   for (const name of [
  //     'ServiceOrders', 'ServiceOrder', 'service-orders',
  //     'Payments', 'Payment',
  //     'Invoice', 'Invoices',
  //     'BillingDetails', 'BillingDetail', 'Billing',
  //     'JobOrders', 'JobOrder',
  //     'Discounts', 'Discount',
  //     'Applications', 'Application'
  //   ]) {
  //     assert.equal(isV2ReadEndpoint(name), true, `${name} should use v2 read API`)
  //     assert.ok(getV2ReadEndpointConfig(name)?.path.startsWith('/v2/'))
  //   }
  //
  //   for (const v1Only of ['Users', 'Plans', 'RadiusUser', 'LCPNapLocations', 'Menus', 'Status', 'AccessLevel']) {
  //     assert.equal(isV2ReadEndpoint(v1Only), false, `${v1Only} must remain on v1`)
  //     assert.equal(getV2ReadEndpointConfig(v1Only), null)
  //   }
  // })
  // Gene - Dec, 13, 2026: include RadiusUser among the 8 migrated v2 read modules
  it('registers all 8 target modules and aliases while leaving non-migrated endpoints on v1', () => {
    const expectedKeys = [
      'ServiceOrders',
      'Payments',
      'Invoice',
      'BillingDetails',
      'RadiusUser',
      'JobOrders',
      'Discounts',
      'Applications'
    ]
    assert.deepEqual(
      Object.values(V2_READ_ENDPOINTS).map(c => c.key),
      expectedKeys
    )

    for (const name of [
      'ServiceOrders', 'ServiceOrder', 'service-orders',
      'Payments', 'Payment',
      'Invoice', 'Invoices',
      'BillingDetails', 'BillingDetail', 'Billing',
      'RadiusUser', 'RadiusUsers',
      'JobOrders', 'JobOrder',
      'Discounts', 'Discount',
      'Applications', 'Application'
    ]) {
      assert.equal(isV2ReadEndpoint(name), true, `${name} should use v2 read API`)
      assert.ok(getV2ReadEndpointConfig(name)?.path.startsWith('/v2/'))
    }

    for (const v1Only of ['Users', 'Plans', 'LCPNapLocations', 'Menus', 'Status', 'AccessLevel']) {
      assert.equal(isV2ReadEndpoint(v1Only), false, `${v1Only} must remain on v1`)
      assert.equal(getV2ReadEndpointConfig(v1Only), null)
    }
  })

  it('clamps pageSize between 1 and 500 with 50 default', () => {
    assert.equal(clampV2PageSize(undefined), 50)
    assert.equal(clampV2PageSize(0), 50)
    assert.equal(clampV2PageSize(-10), 50)
    assert.equal(clampV2PageSize(1), 1)
    assert.equal(clampV2PageSize(25.8), 25)
    assert.equal(clampV2PageSize(500), 500)
    assert.equal(clampV2PageSize(1200), 500)
  })

  it('formats local dates cleanly to YYYY-MM-DD without UTC day drift', () => {
    assert.equal(toV2DateString(''), '')
    assert.equal(toV2DateString(null), '')
    assert.equal(toV2DateString('invalid-date'), '')
    assert.equal(toV2DateString('2026-12-09'), '2026-12-09')

    const localDec9 = new Date(2026, 11, 9, 0, 0, 0, 0)
    assert.equal(toV2DateString(localDec9), '2026-12-09')
    assert.equal(toV2DateString(localDec9.toISOString()), '2026-12-09')
  })

  it('validates sortBy against endpoint whitelists and falls back to id', () => {
    const invCfg = getV2ReadEndpointConfig('Invoice')
    assert.equal(resolveV2SortField(invCfg, 'invoice_date'), 'invoiceDate')
    assert.equal(resolveV2SortField(invCfg, 'totalAmount'), 'totalAmount')
    assert.equal(resolveV2SortField(invCfg, 'nonExistentCol'), 'id')

    const payCfg = getV2ReadEndpointConfig('Payments')
    assert.equal(resolveV2SortField(payCfg, 'transactionid'), 'transactionID')
    assert.equal(resolveV2SortField(payCfg, 'receivedPayment'), 'receivedPayment')
  })

  // Gene - Dec, 12, 2026: test v2 sort whitelist helper and pageSize=1 status count builder
  it('validates sortable columns against v2 sortFields while leaving v1 endpoints sortable', () => {
    assert.equal(isV2SortableColumn('ServiceOrders', 'createdDate'), true)
    assert.equal(isV2SortableColumn('ServiceOrders', 'visit_status'), true)
    assert.equal(isV2SortableColumn('ServiceOrders', 'concern'), false)
    assert.equal(isV2SortableColumn('ServiceOrders', 'kycRisk'), false)
    assert.equal(isV2SortableColumn('Users', 'anything'), true)
  })

  it('builds deduplicated pageSize=1 status count requests with yyyy-MM-dd dates and optional fresh', () => {
    const reqs = buildV2StatusCountRequests(
      'ServiceOrders',
      ['', 'Scheduled', 'In Progress', 'inprogress', 'Done'],
      {
        search: 'juan',
        filterParams: { status: 'Scheduled', fromDate: '2026-12-01', toDate: '2026-12-12' },
        clientFilters: { assignedEmail: 'tech1@switchfiber.ph' },
        statusField: 'visitStatus',
        fresh: false
      }
    )

    assert.equal(reqs.length, 4)
    assert.deepEqual(reqs[0], {
      tabValue: '',
      token: '',
      path: '/v2/ServiceOrders',
      params: {
        pageNumber: 1,
        pageSize: 1,
        search: 'juan',
        fromDate: '2026-12-01',
        toDate: '2026-12-12',
        assignedEmail: 'tech1@switchfiber.ph'
      }
    })
    assert.equal(reqs[2].params.visitStatus, 'inprogress')
    assert.equal('fresh' in reqs[2].params, false)
    assert.equal('sortBy' in reqs[2].params, false)

    const freshReqs = buildV2StatusCountRequests('ServiceOrders', ['Done'], { fresh: true })
    assert.equal(freshReqs[0].params.fresh, true)
    assert.equal(freshReqs[0].params.visitStatus, 'Done')
  })
})

// describe('buildV2ListParams across all 7 modules', () => {
// Gene - Dec, 13, 2026: cover all 8 migrated modules including RadiusUser and expanded BillingDetails params
describe('buildV2ListParams across all 8 modules', () => {
  it('builds ServiceOrders params with visitStatus, inprogress normalization, assignedEmail, dates, and fresh', () => {
    const req = buildV2ListParams('ServiceOrders', {
      pageNumber: 2,
      pageSize: 50,
      search: '  juan  ',
      sortField: 'createdDate',
      sortOrder: -1,
      filterParams: {
        status: 'In Progress',
        fromDate: '2026-12-01',
        toDate: '2026-12-12'
      },
      clientFilters: { assignedEmail: 'tech1@switchfiber.ph' },
      statusField: 'visitStatus',
      fresh: true
    })

    assert.equal(req.path, '/v2/ServiceOrders')
    assert.deepEqual(req.params, {
      pageNumber: 2,
      pageSize: 50,
      sortBy: 'createdDate',
      sortDir: 'desc',
      search: 'juan',
      fromDate: '2026-12-01',
      toDate: '2026-12-12',
      assignedEmail: 'tech1@switchfiber.ph',
      visitStatus: 'inprogress',
      fresh: true
    })
  })

  it('supports supportStatus on ServiceOrders when statusField is supportStatus', () => {
    const req = buildV2ListParams('ServiceOrders', {
      selectedStatusFilter: 'For Visit',
      statusField: 'supportStatus'
    })
    assert.equal(req.params.supportStatus, 'For Visit')
    assert.equal(req.params.visitStatus, undefined)
  })

  it('builds Payments params with paymentDate sort, status, date bounds, and omits fresh when false', () => {
    const req = buildV2ListParams('Payments', {
      pageNumber: 1,
      pageSize: 100,
      sortField: 'paymentDate',
      sortOrder: 1,
      selectedStatusFilter: 'Paid',
      internalFromDate: new Date(2026, 11, 1),
      internalToDate: new Date(2026, 11, 10),
      fresh: false
    })

    assert.equal(req.path, '/v2/Payments')
    assert.deepEqual(req.params, {
      pageNumber: 1,
      pageSize: 100,
      sortBy: 'paymentDate',
      sortDir: 'asc',
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      status: 'Paid'
    })
    assert.equal('fresh' in req.params, false)
  })

  it('builds Invoice and Discounts params using invoiceStatus and discountStatus', () => {
    const invReq = buildV2ListParams('Invoice', {
      selectedStatusFilter: 'Unpaid',
      sortField: 'dueDate',
      sortOrder: -1
    })
    assert.equal(invReq.path, '/v2/Invoice')
    assert.equal(invReq.params.invoiceStatus, 'Unpaid')
    assert.equal(invReq.params.sortBy, 'dueDate')

    const discReq = buildV2ListParams('Discounts', {
      selectedStatusFilter: 'Used',
      internalFromDate: '2026-11-01',
      internalToDate: '2026-11-30'
    })
    assert.equal(discReq.path, '/v2/Discounts')
    assert.equal(discReq.params.discountStatus, 'Used')
    assert.equal(discReq.params.fromDate, '2026-11-01')
    assert.equal(discReq.params.toDate, '2026-11-30')
  })

  // it('omits fromDate/toDate on BillingDetails and routes Online/Offline to status vs Active/Suspended to billingStatus', () => {
  //   const activeReq = buildV2ListParams('BillingDetails', {
  //     selectedStatusFilter: 'Active',
  //     statusField: 'status',
  //     internalFromDate: '2026-12-01',
  //     internalToDate: '2026-12-12',
  //     sortField: 'accountBalance',
  //     sortOrder: -1
  //   })
  //   assert.equal(activeReq.path, '/v2/BillingDetails')
  //   assert.equal(activeReq.params.billingStatus, 'Active')
  //   assert.equal(activeReq.params.status, undefined)
  //   assert.equal(activeReq.params.fromDate, undefined)
  //   assert.equal(activeReq.params.toDate, undefined)
  //   assert.equal(activeReq.params.sortBy, 'accountBalance')
  //
  //   const onlineReq = buildV2ListParams('BillingDetails', {
  //     selectedStatusFilter: 'Online',
  //     statusField: 'status'
  //   })
  //   assert.equal(onlineReq.params.status, 'Online')
  //   assert.equal(onlineReq.params.billingStatus, undefined)
  // })
  // Gene - Dec, 13, 2026: verify BillingDetails fromDate/toDate, extra filters/sortFields, and status vs billingStatus routing
  it('supports date bounds, extra filters, and status routing on BillingDetails', () => {
    const activeReq = buildV2ListParams('BillingDetails', {
      selectedStatusFilter: 'Active',
      statusField: 'status',
      internalFromDate: '2026-12-01',
      internalToDate: '2026-12-12',
      clientFilters: { city: 'Binangonan', lcpNap: 'LCP 036 NAP 001', connectionType: 'Fiber', billingDay: '19' },
      sortField: 'plan',
      sortOrder: 1
    })
    assert.equal(activeReq.path, '/v2/BillingDetails')
    assert.equal(activeReq.params.billingStatus, 'Active')
    assert.equal(activeReq.params.status, undefined)
    assert.equal(activeReq.params.fromDate, '2026-12-01')
    assert.equal(activeReq.params.toDate, '2026-12-12')
    assert.equal(activeReq.params.city, 'Binangonan')
    assert.equal(activeReq.params.lcpNap, 'LCP 036 NAP 001')
    assert.equal(activeReq.params.connectionType, 'Fiber')
    assert.equal(activeReq.params.billingDay, '19')
    assert.equal(activeReq.params.sortBy, 'plan')
    assert.equal(activeReq.params.sortDir, 'asc')

    const onlineReq = buildV2ListParams('BillingDetails', {
      selectedStatusFilter: 'Blocked',
      statusField: 'status'
    })
    assert.equal(onlineReq.params.status, 'Blocked')
    assert.equal(onlineReq.params.billingStatus, undefined)
  })

  it('builds RadiusUser params with includeSecrets=false, boolean disabled, group, status, and fresh', () => {
    const req = buildV2ListParams('RadiusUser', {
      pageNumber: 3,
      pageSize: 50,
      search: 'supan',
      clientFilters: { disabled: false, group: 'SwitchLite' },
      selectedStatusFilter: 'Online',
      sortField: 'accountBalance',
      sortOrder: -1,
      fresh: true
    })
    assert.equal(req.path, '/v2/RadiusUser')
    assert.deepEqual(req.params, {
      includeSecrets: false,
      pageNumber: 3,
      pageSize: 50,
      sortBy: 'accountBalance',
      sortDir: 'desc',
      search: 'supan',
      disabled: false,
      group: 'SwitchLite',
      status: 'Online',
      fresh: true
    })

    const disconnectedReq = buildV2ListParams('RadiusUser', {
      clientFilters: { disabled: true },
      selectedStatusFilter: 'Pullout'
    })
    assert.equal(disconnectedReq.params.disabled, true)
    assert.equal(disconnectedReq.params.billingStatus, 'Pullout')
    assert.equal(disconnectedReq.params.includeSecrets, false)
  })

  it('builds JobOrders and Applications params with Inprogress normalization and assignedEmail', () => {
    const joReq = buildV2ListParams('JobOrders', {
      filterParams: {
        status: 'in progress',
        dateFrom: '2026-12-01',
        dateTo: '2026-12-12'
      },
      clientFilters: { assignedEmail: 'installer@switchfiber.ph' },
      sortField: 'createdDate',
      sortOrder: -1
    })
    assert.equal(joReq.path, '/v2/JobOrders')
    assert.equal(joReq.params.status, 'Inprogress')
    assert.equal(joReq.params.assignedEmail, 'installer@switchfiber.ph')
    assert.equal(joReq.params.fromDate, '2026-12-01')
    assert.equal(joReq.params.toDate, '2026-12-12')

    const appReq = buildV2ListParams('Applications', {
      filterParams: {
        status: 'inprogress',
        fromDate: '2026-12-01',
        toDate: '2026-12-12'
      }
    })
    assert.equal(appReq.path, '/v2/Applications')
    assert.equal(appReq.params.status, 'Inprogress')
    assert.equal(isV2SupportedClientFilterField('JobOrders', 'assignedEmail'), true)
    assert.equal(isV2SupportedClientFilterField('ServiceOrders', 'assignedEmail'), true)
  })
})

describe('parseV2PagedResponse & CrudService.listV2', () => {
  const original = {}
  const calls = []

  beforeEach(() => {
    calls.length = 0
    original.get = apiClient.get
    original.post = apiClient.post
    apiClient.get = (...args) => {
      calls.push(['get', ...args])
      return Promise.resolve({ items: [{ id: 1 }], totalCount: 1, pageNumber: 1, pageSize: 50, totalPages: 1 })
    }
    apiClient.post = (...args) => {
      calls.push(['post', ...args])
      return Promise.resolve({ id: 2 })
    }
  })

  afterEach(() => {
    apiClient.get = original.get
    apiClient.post = original.post
  })

  it('parses standard v2 paged envelopes, empty objects, and bare arrays', () => {
    assert.deepEqual(parseV2PagedResponse({
      items: [{ id: 10 }, { id: 9 }],
      pageNumber: 2,
      pageSize: 50,
      totalCount: 120,
      totalPages: 3,
      hasPreviousPage: true,
      hasNextPage: true
    }), {
      items: [{ id: 10 }, { id: 9 }],
      pageNumber: 2,
      pageSize: 50,
      totalCount: 120,
      totalPages: 3,
      hasPreviousPage: true,
      hasNextPage: true
    })

    assert.deepEqual(parseV2PagedResponse(null), {
      items: [],
      pageNumber: 1,
      pageSize: 50,
      totalCount: 0,
      totalPages: 0,
      hasPreviousPage: false,
      hasNextPage: false
    })

    assert.equal(parseV2PagedResponse([{ id: 1 }]).totalCount, 1)
  })

  it('routes CrudService.listV2 and getByIdV2 to /v2 while leaving writes on v1', async () => {
    assert.equal(toV2Path('Payments'), '/v2/Payments')
    assert.equal(toV2Path('/v2/Invoice'), '/v2/Invoice')

    await listV2('BillingDetails', { pageNumber: 1, pageSize: 50 })
    await getByIdV2('ServiceOrders', 42)
    await CrudService.create('BillingDetails', { accountNo: '2026001' })

    assert.deepEqual(calls, [
      ['get', '/v2/BillingDetails', { params: { pageNumber: 1, pageSize: 50 } }],
      ['get', '/v2/ServiceOrders/42', {}],
      ['post', '/BillingDetails', { accountNo: '2026001' }, {}]
    ])
  })

  it('ServiceOrderService uses /v2/ServiceOrders for paged reads, counts, and getById while keeping v1 for export', async () => {
    await ServiceOrderService.getServiceOrdersPaged({ pageNumber: 2, pageSize: 25 })
    await ServiceOrderService.getServiceOrderCount({ visitStatus: 'Done' })
    await ServiceOrderService.getServiceOrderById(77)
    await ServiceOrderService.getServiceOrders({ fromDate: '2026-12-01' })

    assert.equal(calls[0][1], '/v2/ServiceOrders')
    assert.deepEqual(calls[0][2], { params: { pageNumber: 2, pageSize: 25 } })
    assert.equal(calls[1][1], '/v2/ServiceOrders')
    assert.deepEqual(calls[1][2], { params: { visitStatus: 'Done', pageNumber: 1, pageSize: 1 } })
    assert.equal(calls[2][1], '/v2/ServiceOrders/77')
    assert.equal(calls[3][1], '/ServiceOrders')
    assert.deepEqual(calls[3][2], { params: { fromDate: '2026-12-01' } })
  })
})

describe('Source wiring checks for v2 migration', () => {
  it('DynamicApiTable binds lazy DataTable props, passes fresh: true after mutations, and keeps writes on v1', () => {
    const dtSrc = stripBlockComments(read('src/components/DynamicApiTable.vue'))
    assert.match(dtSrc, /:lazy="isV2ReadMode"/)
    assert.match(dtSrc, /:totalRecords="isV2ReadMode \? v2TotalCount : filteredRecordsCount"/)
    assert.match(dtSrc, /@page="handleDataTablePage"/)
    assert.match(dtSrc, /@sort="handleDataTableSort"/)
    // assert.match(dtSrc, /CrudService\.listV2\(v2Req\.path,\s*v2Req\.params\)/)
    // Gene - Dec, 12, 2026: match listV2 with AbortController request config and guard against stray active fresh=true calls
    assert.match(dtSrc, /CrudService\.listV2\(v2Req\.path,\s*v2Req\.params,\s*reqConfig\)/)

    const stripAllComments = (src) => stripBlockComments(src).replace(/^\s*\/\/.*$/gm, '')
    // const activeTableScript = stripAllComments(dtSrc.slice(dtSrc.indexOf('<script setup>')))
    // Gene - Dec, 12, 2026: slice raw script setup before stripping comments so image/* in template stays intact
    const rawDtSrc = read('src/components/DynamicApiTable.vue')
    const scriptStart = rawDtSrc.indexOf('<script setup>')
    const scriptEnd = rawDtSrc.indexOf('</script>', scriptStart)
    assert.ok(scriptStart !== -1 && scriptEnd !== -1, 'DynamicApiTable must contain a <script setup> block')
    const activeTableScript = stripAllComments(rawDtSrc.slice(scriptStart, scriptEnd))
    const freshCalls = activeTableScript.match(/fetchData\([^)]*fresh:\s*true/g) || []
    // assert.equal(freshCalls.length, 5, 'Exactly 5 active mutation/refresh handlers should pass fresh: true')
    // Gene - Dec, 13, 2026: toggleConnection now also passes fresh: true after connect/disconnect
    assert.equal(freshCalls.length, 6, 'Exactly 6 active mutation/refresh handlers should pass fresh: true')
    assert.doesNotMatch(
      activeTableScript,
      // /^\s*fetchData\(/m,
      // Gene - Dec, 12, 2026: check column-0 top-level calls; indented calls live inside handlers
      /^fetchData\(/m,
      'No top-level stray fetchData() call may exist in DynamicApiTable <script setup>'
    )

    assert.match(dtSrc, /CrudService\.create\(props\.endpoint/)
    assert.match(dtSrc, /CrudService\.update\(props\.endpoint/)
    assert.match(dtSrc, /CrudService\.remove\(props\.endpoint/)
  })

  it('useSearch uses CrudService.listV2, Dashboard uses /v2/Applications, and list views guard null tab counts', () => {
    const searchSrc = stripBlockComments(read('src/composables/useSearch.js'))
    assert.match(searchSrc, /CrudService\.listV2\('Applications'/)
    assert.match(searchSrc, /CrudService\.listV2\('JobOrders'/)

    const dashSrc = stripBlockComments(read('src/views/Dashboard.vue'))
    assert.match(dashSrc, /apiClient\.get\('\/v2\/Applications'/)

    for (const viewRel of [
      'src/views/ApplicationList.vue',
      'src/views/JobOrderList.vue',
      'src/views/ServiceOrderList.vue'
    ]) {
      const viewSrc = read(viewRel)
      assert.match(
        viewSrc,
        /statusCounts\.countFor\(tab\.value\)\s*!==\s*null/,
        `${viewRel} must hide null inactive-tab count badges`
      )
    }
  })
})
