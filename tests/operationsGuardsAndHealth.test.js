// Gene - Dec, 5, 2026: unit and wiring tests for Pack D operational guards and Dashboard data health
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  parseLatLng,
  evaluateCoordinateWarnings,
  evaluatePlantConflicts,
  evaluatePaymentWarnings,
  evaluatePromoAndDiscountWarnings,
  evaluateInventoryWarnings
} from '../src/utils/operationsGuards.js'
import {
  buildDataHealthItems,
  summarizeDataHealth
} from '../src/utils/dataHealthSummary.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8')

test('parseLatLng and evaluateCoordinateWarnings catch swapped, out-of-bounds, and valid PH coordinates', () => {
  assert.equal(parseLatLng(''), null)
  assert.equal(parseLatLng('0, 0'), null)
  assert.deepEqual(parseLatLng('121.0437, 14.6760'), { lat: 121.0437, lng: 14.676 })
  assert.deepEqual(parseLatLng({ latitude: 14.5995, longitude: 120.9842 }), { lat: 14.5995, lng: 120.9842 })
  assert.deepEqual(parseLatLng([10.3157, 123.8854]), { lat: 10.3157, lng: 123.8854 })

  const swapped = evaluateCoordinateWarnings('121.0437, 14.6760')
  assert.equal(swapped.length, 1)
  assert.equal(swapped[0].code, 'COORDS_SWAPPED')

  const outsidePh = evaluateCoordinateWarnings('35.6762, 139.6503')
  assert.equal(outsidePh.length, 1)
  assert.equal(outsidePh[0].code, 'COORDS_OUTSIDE_PH')

  assert.deepEqual(evaluateCoordinateWarnings('14.6760, 121.0437'), [])
})

test('evaluatePlantConflicts validates LCPNapLocations master links, portTotal, and coordinates', () => {
  const warnings = evaluatePlantConflicts({
    endpoint: 'LCPNapLocations',
    form: {
      lcp: 'LCP-MISSING',
      nap: 'NAP-MISSING',
      portTotal: 0,
      coordinates: '121.05, 14.62'
    },
    lcps: [{ id: 1, name: 'LCP-1' }],
    naps: [{ id: 2, name: 'NAP-1' }]
  })

  const codes = warnings.map(w => w.code)
  assert.ok(codes.includes('LCP_UNLINKED_MASTER'))
  assert.ok(codes.includes('NAP_UNLINKED_MASTER'))
  assert.ok(codes.includes('PLANT_INVALID_PORT_TOTAL'))
  assert.ok(codes.includes('COORDS_SWAPPED'))

  const clean = evaluatePlantConflicts({
    endpoint: 'LCPNapLocations',
    form: {
      lcp: 'LCP-1',
      nap: 'NAP-1',
      portTotal: 8,
      coordinates: '14.62, 121.05'
    },
    lcps: [{ id: 1, name: 'LCP-1' }],
    naps: [{ id: 2, name: 'NAP-1' }]
  })
  assert.deepEqual(clean, [])
})

test('evaluatePlantConflicts detects port double-booking, NAP capacity, duplicate ONT SN, and duplicate PPPoE username', () => {
  const conflicts = evaluatePlantConflicts({
    endpoint: 'JobOrders',
    excludeId: 10,
    form: {
      id: 11,
      lcp: 'LCP-1',
      nap: 'NAP-A',
      port: 'P1',
      modemRouterSN: 'ZTEG1234',
      username: 'pppoe_juan',
      addressCoordinates: '121.1, 14.7'
    },
    lcpNapLocations: [
      { lcp: 'LCP-1', nap: 'NAP-A', portTotal: 2, lcpnap: 'LCP-1 / NAP-A' }
    ],
    billingDetails: [
      { id: 1, status: 'Active', fullName: 'Ana Cruz', lcp: 'LCP-1', nap: 'NAP-A', port: 'P1', modemRouterSN: 'ZTEG1234', username: 'pppoe_ana' },
      { id: 2, status: 'Active', fullName: 'Ben Cruz', lcp: 'LCP-1', nap: 'NAP-A', port: 'P2', modemRouterSN: 'ZTEG5678', username: 'pppoe_ben' },
      { id: 3, status: 'Disconnected', fullName: 'Old Sub', lcp: 'LCP-1', nap: 'NAP-A', port: 'P3', modemRouterSN: 'ZTEG9999', username: 'pppoe_old' }
    ],
    jobOrders: [
      { id: 10, status: 'Pending', fullName: 'Self Edit', lcp: 'LCP-1', nap: 'NAP-A', port: 'P1', routerModemSn: 'SELF1', username: 'self_user' },
      { id: 12, status: 'Scheduled', fullName: 'Juan Dela Cruz', lcp: 'LCP-1', nap: 'NAP-A', port: 'P2', modemRouterSN: 'ZTEG7777', username: 'pppoe_juan' },
      { id: 13, status: 'Cancelled', fullName: 'Dropped Lead', lcp: 'LCP-1', nap: 'NAP-A', port: 'P4', modemRouterSN: 'ZTEG1234', username: 'pppoe_juan' }
    ]
  })

  const codes = conflicts.map(w => w.code)
  assert.ok(codes.includes('COORDS_SWAPPED'))
  assert.ok(codes.includes('PLANT_PORT_DOUBLE_BOOKED'))
  assert.ok(codes.includes('PLANT_NAP_AT_CAPACITY'))
  assert.ok(codes.includes('DUPLICATE_MODEM_SN'))
  assert.ok(codes.includes('DUPLICATE_RADIUS_USERNAME'))

  // Editing the existing BillingDetails row with excludeId ignores self clashes when other slots remain open
  const selfBillingOnly = evaluatePlantConflicts({
    endpoint: 'BillingDetails',
    excludeId: 1,
    form: {
      id: 1,
      lcp: 'LCP-1',
      nap: 'NAP-A',
      port: 'P1',
      modemRouterSN: 'ZTEG1234',
      username: 'pppoe_ana'
    },
    lcpNapLocations: [
      { lcp: 'LCP-1', nap: 'NAP-A', portTotal: 8 }
    ],
    billingDetails: [
      { id: 1, status: 'Active', lcp: 'LCP-1', nap: 'NAP-A', port: 'P1', modemRouterSN: 'ZTEG1234', username: 'pppoe_ana' }
    ]
  })
  assert.deepEqual(selfBillingOnly, [])
})

test('evaluatePaymentWarnings catches non-positive amounts, duplicate Ref/OR, same-day double posts, and unknown accounts', () => {
  const zeroAndDup = evaluatePaymentWarnings({
    form: {
      receivedPayment: 0,
      referenceNo: 'REF-100',
      orNo: 'OR-100',
      accountNo: 'ACCT-999',
      paymentDate: '2026-12-05'
    },
    payments: [
      { id: 50, referenceNo: 'ref-100', orNo: 'OR-1', accountNo: 'ACCT-1', receivedPayment: 1500, paymentDate: '2026-12-05' }
    ],
    billingDetails: [
      { id: 1, accountNo: 'ACCT-1' }
    ]
  })

  const codes1 = zeroAndDup.map(w => w.code)
  assert.ok(codes1.includes('PAYMENT_NON_POSITIVE'))
  assert.ok(codes1.includes('PAYMENT_DUPLICATE_REF'))
  assert.ok(codes1.includes('PAYMENT_UNKNOWN_ACCOUNT'))
  assert.ok(!codes1.includes('PAYMENT_POSSIBLE_DOUBLE_POST'))

  const doublePost = evaluatePaymentWarnings({
    excludeId: 99,
    form: {
      receivedPayment: '1,499.00',
      referenceNo: 'REF-NEW',
      orNo: 'OR-NEW',
      accountNo: 'ACCT-1',
      paymentDate: '2026-12-05T10:30:00'
    },
    payments: [
      { id: 77, referenceNo: 'REF-OLD', orNo: 'OR-OLD', accountNo: 'acct-1', receivedPayment: '1499', paymentDate: '2026-12-05T08:00:00' }
    ],
    billingDetails: [
      { id: 1, accountNo: 'ACCT-1' }
    ]
  })
  assert.deepEqual(doublePost.map(w => w.code), ['PAYMENT_POSSIBLE_DOUBLE_POST'])
})

test('evaluatePromoAndDiscountWarnings flags inverted dates, inactive/expired types, and duplicate promo codes', () => {
  const dtWarnings = evaluatePromoAndDiscountWarnings({
    endpoint: 'DiscountTypes',
    form: {
      startDate: '2026-12-10',
      endDate: '2026-12-01'
    }
  })
  assert.deepEqual(dtWarnings.map(w => w.code), ['DISCOUNT_INVALID_DATE_RANGE'])

  const promoWarnings = evaluatePromoAndDiscountWarnings({
    endpoint: 'Promotions',
    excludeId: 5,
    now: new Date('2026-12-05T12:00:00Z'),
    form: {
      discountTypeId: 2,
      promoCode: 'WELCOME50'
    },
    discountTypes: [
      { id: 2, name: 'Holiday 50%', isActive: false, endDate: '2026-11-30T00:00:00Z' }
    ],
    promotions: [
      { id: 5, promoCode: 'WELCOME50' },
      { id: 8, promoCode: 'welcome50' }
    ]
  })

  const codes = promoWarnings.map(w => w.code)
  assert.ok(codes.includes('DISCOUNT_TYPE_INACTIVE'))
  assert.ok(codes.includes('DISCOUNT_TYPE_EXPIRED'))
  assert.ok(codes.includes('DUPLICATE_PROMO_CODE'))
})

test('evaluateInventoryWarnings validates InventoryLogs quantities/stock and InventoryItem negatives/duplicate IDs', () => {
  const zeroAndUnknown = evaluateInventoryWarnings({
    endpoint: 'InventoryLogs',
    form: { itemId: 'UNKNOWN-SKU', quantity: 0 },
    inventoryItems: [{ id: 1, itemId: 'ONT-ZTE', name: 'ZTE ONT', quantity: 5 }]
  })
  assert.deepEqual(
    zeroAndUnknown.map(w => w.code),
    ['INVENTORY_NON_POSITIVE_QTY', 'INVENTORY_UNKNOWN_ITEM']
  )

  const overStock = evaluateInventoryWarnings({
    endpoint: 'InventoryLogs',
    form: { itemId: 'ONT-ZTE', quantity: 7 },
    inventoryItems: [{ id: 1, itemId: 'ONT-ZTE', name: 'ZTE ONT', quantity: 5 }]
  })
  assert.deepEqual(overStock.map(w => w.code), ['INVENTORY_EXCEEDS_STOCK'])

  const itemWarnings = evaluateInventoryWarnings({
    endpoint: 'InventoryItem',
    excludeId: 10,
    form: { itemId: 'ONT-ZTE', quantity: -2 },
    inventoryItems: [
      { id: 10, itemId: 'ONT-ZTE', name: 'Self' },
      { id: 11, itemId: 'ont-zte', name: 'ZTE ONT Duplicate' }
    ]
  })
  assert.deepEqual(
    itemWarnings.map(w => w.code),
    ['INVENTORY_NEGATIVE_STOCK', 'INVENTORY_DUPLICATE_ITEM_ID']
  )
})

test('buildDataHealthItems and summarizeDataHealth collect all health signals and sort by severity', () => {
  assert.deepEqual(buildDataHealthItems({}), [])
  assert.deepEqual(summarizeDataHealth([]), {
    totalIssues: 0,
    itemCount: 0,
    dangerCount: 0,
    warnCount: 0,
    infoCount: 0,
    isAllClear: true
  })

  const nowIso = new Date().toISOString()
  const items = buildDataHealthItems({
    users: [
      { id: 1, name: 'Tech A', email: 'dup@switchfiber.ph', isActive: true, accessLevelId: 1 },
      { id: 2, name: 'Tech B', email: 'dup@switchfiber.ph', isActive: true, accessLevelId: 1 },
      { id: 3, name: 'No Email', email: '', isActive: true, accessLevelId: 999 }
    ],
    accessLevels: [
      { id: 1, name: 'Technician' }
    ],
    jobOrders: [
      { id: 101, status: 'Pending', assignedEmail: '' },
      { id: 102, status: 'Scheduled', assignedEmail: 'ghost@switchfiber.ph' },
      { id: 103, status: 'Activated', assignedEmail: 'dup@switchfiber.ph', accountNo: 'ACCT-UNPROVISIONED', username: 'missing_rad' },
      { id: 104, status: 'Cancelled', assignedEmail: '' }
    ],
    applications: [
      {
        id: 201,
        fullName: 'Test Test',
        mobileNumber: '09171234567',
        emailAddress: 'spam@mailinator.com',
        dateApplied: nowIso,
        status: 'Pending'
      },
      {
        id: 202,
        fullName: 'Test Two',
        mobileNumber: '09171234567',
        emailAddress: 'other@mailinator.com',
        dateApplied: nowIso,
        status: 'Pending'
      }
    ],
    kycOverrides: {},
    radiusUsers: [
      { id: 1, attributes: { accountNo: 'ACCT-OTHER', username: 'other_rad' } }
    ],
    unmappedLocationCount: 3,
    unmatchedServerMenus: ['legacy.menu'],
    unresolvedMenuCodes: ['new.screen'],
    statusUsingFallback: true
  })

  const ids = items.map(i => i.id)
  assert.ok(ids.includes('duplicate-user-emails'))
  assert.ok(ids.includes('users-missing-email'))
  assert.ok(ids.includes('open-jo-bad-assignee'))
  assert.ok(ids.includes('high-risk-applications'))
  assert.ok(ids.includes('activated-jo-unprovisioned'))
  assert.ok(ids.includes('orphaned-user-access-levels'))
  assert.ok(ids.includes('unmapped-lcp-nap-sites'))
  assert.ok(ids.includes('unmatched-menu-permissions'))
  assert.ok(ids.includes('status-fallback-active'))

  // Severity order: danger items precede warn items, which precede info items
  const rank = { danger: 0, warn: 1, info: 2 }
  for (let i = 1; i < items.length; i++) {
    const prev = rank[items[i - 1].severity]
    const curr = rank[items[i].severity]
    assert.ok(prev <= curr, `Expected ${items[i - 1].id} (${items[i - 1].severity}) before ${items[i].id} (${items[i].severity})`)
  }

  const openJoItem = items.find(i => i.id === 'open-jo-bad-assignee')
  assert.equal(openJoItem.count, 2)

  const summary = summarizeDataHealth(items)
  assert.equal(summary.isAllClear, false)
  assert.equal(summary.itemCount, items.length)
  assert.equal(summary.dangerCount >= 2, true)
  assert.equal(summary.infoCount, 1)
  assert.equal(summary.totalIssues, items.reduce((sum, item) => sum + item.count, 0))
})

test('Pack D Dashboard Data Health and DynamicApiTable guards are wired cleanly', () => {
  const card = read('src/components/DataHealthCard.vue')
  assert.match(card, /sfa-tracker-data-health-card/)
  assert.match(card, /sfa-tracker-data-health-all-clear/)
  assert.match(card, /sfa-tracker-data-health-item/)
  assert.match(card, /summarizeDataHealth/)

  const mapCard = read('src/components/DashboardMapCard.vue')
  assert.match(mapCard, /let unmappedCount = 0/)
  assert.match(mapCard, /emit\('stats', \{ nodes: mapped\.length, ports: totalPorts\.value, unmappedCount \}\)/)

  const dashboard = read('src/views/Dashboard.vue')
  assert.match(dashboard, /<DataHealthCard/)
  assert.match(dashboard, /buildDataHealthItems/)
  assert.match(dashboard, /loadOptionalHealthLookups/)
  assert.match(dashboard, /unmatchedServerMenus/)
  assert.match(dashboard, /unresolvedMenuCodes/)

  const table = read('src/components/DynamicApiTable.vue')
  assert.match(table, /evaluatePlantConflicts/)
  assert.match(table, /evaluatePaymentWarnings/)
  assert.match(table, /evaluatePromoAndDiscountWarnings/)
  assert.match(table, /evaluateInventoryWarnings/)
  assert.match(table, /ensureLcpNapLocationsLookupLoaded/)
  assert.match(table, /ensureInventoryItemsLookupLoaded/)
  assert.match(table, /ensureBillingDetailsLookupLoaded/)
})

// Gene - Dec, 7, 2026: check Home (Landing.vue) renders DataHealthCard via shared useDataHealth composable
test('Home (Landing.vue) wires Data Health & Needs Attention via useDataHealth without unbounded /Applications GET', () => {
  const landing = read('src/views/Landing.vue')
  assert.match(landing, /<DataHealthCard/)
  assert.match(landing, /useDataHealth/)
  assert.match(landing, /handleHealthNavigate/)
  assert.match(landing, /loadDataHealth/)

  const composable = read('src/composables/useDataHealth.js')
  assert.match(composable, /buildDataHealthItems/)
  assert.match(composable, /ApplicationService\.filterApplications/)
  assert.match(composable, /parseCoordinates/)
  assert.doesNotMatch(composable, /apiClient\.get\(['"]\/Applications['"]\)/)
})
