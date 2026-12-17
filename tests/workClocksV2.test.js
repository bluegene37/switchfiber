// Gene - Dec, 14, 2026: unit and wiring tests for Stop Clock (WorkClocks v2) helpers, service, menu, routes, and UI
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  WORK_CLOCK_ENTITY_TYPES,
  WORK_CLOCK_STATUSES,
  normalizeWorkClockEntityType,
  isWorkClockSupportedEndpoint,
  formatWorkClockEntityLabel,
  formatWorkClockEntityShortLabel,
  formatWorkClockStatus,
  formatWorkClockSource,
  formatClockDuration,
  formatClockTimer,
  computeLiveElapsedSeconds,
  normalizeWorkClockSession,
  normalizeWorkClockOrderSummary,
  normalizeWorkClockHistoryResponse,
  sanitizeReturnToPath,
  buildRecordStopClockRoute,
  buildOrderDetailRoute,
  buildReturnToOriginRecordRoute
} from '../src/utils/workClocks.js'
import {
  WORK_CLOCKS_V2_PATH,
  buildWorkClockActiveParams,
  buildWorkClockHistoryParams
} from '../src/services/workClocks.js'
import {
  MENU_CATALOG,
  LEAF_MENU_CATALOG_ENTRIES,
  menuCodeForPath
} from '../src/constants/menuCatalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepo = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

test('normalizeWorkClockEntityType and isWorkClockSupportedEndpoint cover JO/SO variants and reject other endpoints', () => {
  assert.deepEqual(WORK_CLOCK_ENTITY_TYPES, ['JOB_ORDER', 'SERVICE_ORDER'])
  assert.deepEqual(WORK_CLOCK_STATUSES, ['RUNNING', 'COMPLETED', 'CANCELLED'])

  for (const jo of ['JOB_ORDER', 'JobOrders', 'job_order', 'joborders', 'JO', '/JobOrders/']) {
    assert.equal(normalizeWorkClockEntityType(jo), 'JOB_ORDER')
    assert.equal(isWorkClockSupportedEndpoint(jo), true)
  }

  for (const so of ['SERVICE_ORDER', 'ServiceOrders', 'service_order', 'serviceorders', 'SO', '/ServiceOrders/']) {
    assert.equal(normalizeWorkClockEntityType(so), 'SERVICE_ORDER')
    assert.equal(isWorkClockSupportedEndpoint(so), true)
  }

  for (const other of ['Applications', 'BillingDetails', 'Users', 'Payments', '', null]) {
    assert.equal(normalizeWorkClockEntityType(other), '')
    assert.equal(isWorkClockSupportedEndpoint(other), false)
  }

  assert.equal(formatWorkClockEntityLabel('JobOrders'), 'Job Order')
  assert.equal(formatWorkClockEntityLabel('ServiceOrders'), 'Service Order')
  assert.equal(formatWorkClockEntityShortLabel('JOB_ORDER'), 'JO')
  assert.equal(formatWorkClockEntityShortLabel('SERVICE_ORDER'), 'SO')
})

test('formatClockDuration, formatClockTimer, and computeLiveElapsedSeconds format durations and live running clocks', () => {
  assert.equal(formatClockDuration(null), '0s')
  assert.equal(formatClockDuration(-10), '0s')
  assert.equal(formatClockDuration(45), '45s')
  assert.equal(formatClockDuration(725), '12m 05s')
  assert.equal(formatClockDuration(3912), '1h 05m 12s')

  assert.equal(formatClockTimer(null), '00:00:00')
  assert.equal(formatClockTimer(16124), '04:28:44')

  const nowMs = Date.parse('2026-12-14T10:15:30.000Z')
  assert.equal(
    computeLiveElapsedSeconds(
      { status: 'RUNNING', startedAtUtc: '2026-12-14T10:00:00.000Z', elapsedSeconds: 5 },
      nowMs
    ),
    930
  )
  assert.equal(
    computeLiveElapsedSeconds({ status: 'RUNNING', startedAtUtc: null, elapsedSeconds: 120 }, nowMs),
    120
  )
  assert.equal(
    computeLiveElapsedSeconds({ status: 'COMPLETED', durationSeconds: 2726, elapsedSeconds: 2726 }, nowMs),
    2726
  )
  assert.equal(
    computeLiveElapsedSeconds({ status: 'CANCELLED', durationSeconds: null, elapsedSeconds: 18 }, nowMs),
    18
  )
})

test('formatWorkClockStatus, formatWorkClockSource, and normalizers handle WorkClocks v2 responses', () => {
  assert.equal(formatWorkClockStatus('RUNNING').isRunning, true)
  assert.equal(formatWorkClockStatus('RUNNING').label, 'Running')
  assert.equal(formatWorkClockStatus('COMPLETED').label, 'Completed')
  assert.equal(formatWorkClockStatus('CANCELED').label, 'Cancelled')
  assert.equal(formatWorkClockStatus('CUSTOM_HOLD').label, 'Custom Hold')

  assert.equal(formatWorkClockSource('MOBILE_TECH_APP'), 'Mobile Tech App')
  assert.equal(formatWorkClockSource('ADMIN_PORTAL'), 'Admin Portal')
  assert.equal(formatWorkClockSource('API'), 'API')
  assert.equal(formatWorkClockSource(''), '-')

  const session = normalizeWorkClockSession({
    id: '26',
    sessionUid: 'uid-26',
    entityType: 'job_order',
    entityId: '5144',
    orderReference: '202611291440410016836',
    customerName: 'Juan Dela Cruz',
    orderStatus: 'inprogress',
    userId: '2',
    userFullName: 'Tech One',
    userEmail: 'tech1@example.com',
    username: 'tech1',
    status: 'completed',
    startedAtUtc: '2026-12-14T09:45:13.114Z',
    stoppedAtUtc: '2026-12-14T10:35:59.734Z',
    durationSeconds: 3046,
    elapsedSeconds: 3046,
    pauseReason: 'Waiting on pole access',
    source: 'MOBILE_TECH_APP'
  })
  assert.equal(session.id, 26)
  assert.equal(session.entityType, 'JOB_ORDER')
  assert.equal(session.entityId, 5144)
  assert.equal(session.status, 'COMPLETED')
  assert.equal(session.pauseReason, 'Waiting on pole access')

  const summary = normalizeWorkClockOrderSummary({
    entityType: 'JOB_ORDER',
    entityId: 5144,
    totalCompletedSeconds: 3489,
    totalElapsedSeconds: 3489,
    sessions: [
      { id: 25, startedAtUtc: '2026-12-14T09:37:48Z', status: 'COMPLETED', durationSeconds: 443 },
      { id: 26, startedAtUtc: '2026-12-14T09:45:13Z', status: 'COMPLETED', durationSeconds: 3046 }
    ]
  })
  assert.equal(summary.hasActiveClock, false)
  assert.equal(summary.sessionCount, 2)
  assert.deepEqual(summary.sessions.map(s => s.id), [26, 25])

  const history = normalizeWorkClockHistoryResponse({
    items: [session],
    totalCount: 1,
    pageNumber: 1,
    pageSize: 25,
    totalPages: 1,
    totalDurationSeconds: 3046
  })
  assert.equal(history.items.length, 1)
  assert.equal(history.totalDurationSeconds, 3046)
})

test('sanitizeReturnToPath and stop clock return route builders preserve filters and block unsafe URLs', () => {
  assert.equal(sanitizeReturnToPath('https://evil.example/phish'), '')
  assert.equal(sanitizeReturnToPath('//evil.example/phish'), '')
  assert.equal(sanitizeReturnToPath('javascript:alert(1)'), '')
  assert.equal(
    sanitizeReturnToPath('/job-orders/inprogress?search=Juan&locateJobOrderId=123&locateApplicationId=99'),
    '/job-orders/inprogress?search=Juan'
  )

  const toClock = buildRecordStopClockRoute({
    endpoint: 'JobOrders',
    record: { id: 5144 },
    returnTo: '/job-orders/inprogress?search=Perez&locateJobOrderId=9'
  })
  assert.deepEqual(toClock, {
    path: '/stop-clock',
    query: {
      entityType: 'JOB_ORDER',
      entityId: '5144',
      returnTo: '/job-orders/inprogress?search=Perez'
    }
  })

  assert.equal(buildRecordStopClockRoute({ endpoint: 'Applications', record: { id: 10 } }), null)

  const backToJo = buildReturnToOriginRecordRoute({
    returnTo: '/job-orders/inprogress?search=Perez',
    entityType: 'JOB_ORDER',
    entityId: '5144'
  })
  assert.deepEqual(backToJo, {
    path: '/job-orders/inprogress',
    query: {
      search: 'Perez',
      locateJobOrderId: '5144'
    }
  })

  const fallbackSo = buildReturnToOriginRecordRoute({
    returnTo: 'https://evil.example/bad',
    entityType: 'SERVICE_ORDER',
    entityId: '17314'
  })
  assert.deepEqual(fallbackSo, {
    path: '/service-orders',
    query: { locateServiceOrderId: '17314' }
  })

  assert.deepEqual(buildOrderDetailRoute('JOB_ORDER', 5144), {
    path: '/job-orders',
    query: { locateJobOrderId: '5144' }
  })
})

test('WorkClocks v2 service builds clean active & history params and points at documented paths', () => {
  assert.equal(WORK_CLOCKS_V2_PATH, '/v2/WorkClocks')

  assert.deepEqual(
    buildWorkClockActiveParams({ entityType: 'ServiceOrders', entityId: '17325', userId: '' }),
    { entityType: 'SERVICE_ORDER', entityId: 17325 }
  )

  const historyParams = buildWorkClockHistoryParams({
    entityType: 'JobOrders',
    entityId: 5144,
    userId: '2',
    status: 'canceled',
    fromDate: new Date(2026, 11, 14),
    toDate: new Date(2026, 11, 14),
    search: '  Juan  ',
    pageNumber: 2,
    pageSize: 999
  })
  assert.equal(historyParams.entityType, 'JOB_ORDER')
  assert.equal(historyParams.entityId, 5144)
  assert.equal(historyParams.userId, 2)
  assert.equal(historyParams.status, 'CANCELLED')
  assert.equal(historyParams.search, 'Juan')
  assert.equal(historyParams.pageNumber, 2)
  assert.equal(historyParams.pageSize, 500)
  assert.ok(historyParams.fromUtc && historyParams.fromUtc.includes('T'))
  assert.ok(historyParams.toUtc && historyParams.toUtc.includes('T'))

  const svcSrc = readRepo('src/services/workClocks.js')
  assert.ok(svcSrc.includes('/v2/WorkClocks'))
  assert.ok(svcSrc.includes('/active'))
  assert.ok(svcSrc.includes('/history'))
  assert.ok(svcSrc.includes('/v2/JobOrders/${encodeURIComponent(cleanId)}/clocks'))
  assert.ok(svcSrc.includes('/v2/ServiceOrders/${encodeURIComponent(cleanId)}/clocks'))
})

// Gene - Dec, 15, 2026: verify Field Operations groups Stop Clock and GPS Tracking after Service Orders
test('Stop Clock and GPS Tracking are grouped under Field Operations right after Service Orders', () => {
  const soIdx = MENU_CATALOG.findIndex(item => item.code === 'service-orders')
  // const scIdx = MENU_CATALOG.findIndex(item => item.code === 'stop-clock')
  // assert.ok(soIdx !== -1 && scIdx === soIdx + 1, 'stop-clock must appear immediately after service-orders')
  //
  // const scEntry = MENU_CATALOG[scIdx]
  const foIdx = MENU_CATALOG.findIndex(item => item.code === 'field-operations')
  assert.ok(soIdx !== -1 && foIdx === soIdx + 1, 'field-operations must appear immediately after service-orders')

  const foEntry = MENU_CATALOG[foIdx]
  assert.equal(foEntry.shortCode, 'FO1')
  assert.equal(foEntry.name, 'Field Operations')
  assert.ok(Array.isArray(foEntry.children))

  const scEntry = foEntry.children.find(c => c.code === 'stop-clock')
  assert.ok(scEntry, 'stop-clock must be a child of field-operations')
  assert.equal(scEntry.shortCode, 'SC1')
  assert.equal(scEntry.path, '/stop-clock')
  assert.equal(scEntry.icon, 'pi-stopwatch')

  const gpsEntry = foEntry.children.find(c => c.code === 'field-operations.gps-tracking')
  assert.ok(gpsEntry, 'gps-tracking must be a child of field-operations')
  assert.equal(gpsEntry.shortCode, 'GPS1')
  assert.equal(gpsEntry.name, 'GPS Tracking')
  assert.equal(gpsEntry.path, '/gps-tracking')
  assert.equal(gpsEntry.icon, 'pi-map-marker')

  assert.ok(!LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'field-operations'))
  assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'stop-clock'))
  assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'field-operations.gps-tracking'))
  assert.equal(menuCodeForPath('/stop-clock'), 'stop-clock')
  assert.equal(menuCodeForPath('/work-clocks'), 'stop-clock')
  assert.equal(menuCodeForPath('/gps-tracking'), 'field-operations.gps-tracking')
  assert.equal(menuCodeForPath('/gps'), 'field-operations.gps-tracking')

  const routerSrc = readRepo('src/router/index.js')
  assert.ok(routerSrc.includes("path: '/stop-clock'"))
  assert.ok(routerSrc.includes("StopClockView.vue"))
  assert.ok(routerSrc.includes("'stop-clock': 'Stop Clock'"))
  assert.ok(routerSrc.includes("path: '/gps-tracking'"))
  assert.ok(routerSrc.includes("GpsTrackingView.vue"))
  assert.ok(routerSrc.includes("'gps-tracking': 'GPS Tracking'"))

  const searchSrc = readRepo('src/composables/useSearch.js')
  assert.ok(searchSrc.includes("route: '/stop-clock'"))
  assert.ok(searchSrc.includes("route: '/gps-tracking'"))

  const gpsViewSrc = readRepo('src/views/GpsTrackingView.vue')
  assert.ok(gpsViewSrc.includes('GPS Tracking'))
  assert.ok(gpsViewSrc.includes('GpsService'))
  assert.ok(gpsViewSrc.includes('Route Replay'))

  const tableSrc = readRepo('src/components/DynamicApiTable.vue')
  assert.ok(tableSrc.includes('isWorkClockEndpoint'))
  assert.ok(tableSrc.includes('canAccessStopClockPage'))
  assert.ok(tableSrc.includes('goToRecordStopClock'))
  assert.ok(tableSrc.includes('sfa-tracker-row-stop-clock-btn'))
  assert.ok(tableSrc.includes('sfa-tracker-view-stop-clock-btn'))

  const viewSrc = readRepo('src/views/StopClockView.vue')
  assert.ok(viewSrc.includes('getOrderWorkClocks'))
  assert.ok(viewSrc.includes('getWorkClockHistory'))
  assert.ok(viewSrc.includes('getActiveWorkClocks'))
  assert.ok(viewSrc.includes('buildReturnToOriginRecordRoute'))
  assert.ok(viewSrc.includes('sfa-tracker-stop-clock-back-btn'))
})
