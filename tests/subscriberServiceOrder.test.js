// Gene - Nov, 26, 2026: Unit & integration tests for Subscriber-to-ServiceOrder auto-fill and Active Service Order history navigation
import { test, describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'

import apiClient from '../src/services/api.js'
import { useServiceOrderStore } from '../src/stores/serviceOrders.js'
import {
  isServiceOrderActive,
  getSubscriberLookupKeys,
  indexServiceOrdersBySubscriber,
  getSubscriberServiceOrderHistory,
  mapSubscriberToServiceOrderDraft
} from '../src/utils/subscriberServiceOrder.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepoFile = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

const dynamicTableSrc = readRepoFile('src/components/DynamicApiTable.vue')
const serviceOrderListSrc = readRepoFile('src/views/ServiceOrderList.vue')

describe('Subscriber ServiceOrder History & Auto-Fill Utilities', () => {
  test('isServiceOrderActive treats open statuses as active and terminal statuses as closed', () => {
    for (const activeRow of [
      { visitStatus: 'Scheduled', supportStatus: 'Pending' },
      { visitStatus: 'Dispatched', supportStatus: 'For Visit' },
      { visitStatus: 'In Progress', supportStatus: 'In Progress' },
      { visitStatus: 'inprogress', supportStatus: 'inprogress' },
      { visitStatus: 'Reschedule', supportStatus: 'Pending' },
      { visitStatus: '', supportStatus: 'For Visit' },
      { visitStatus: '', supportStatus: '' }
    ]) {
      assert.equal(isServiceOrderActive(activeRow), true, `Expected active for ${JSON.stringify(activeRow)}`)
    }

    for (const closedRow of [
      { visitStatus: 'Done', supportStatus: 'Resolved' },
      { visitStatus: 'Completed', supportStatus: 'Closed' },
      { visitStatus: 'Cancelled', supportStatus: 'Pending' },
      { visitStatus: 'Scheduled', supportStatus: 'Cancelled' },
      { visitStatus: 'Failed', supportStatus: 'Pending' },
      { visitStatus: '', supportStatus: 'Resolved' },
      { visitStatus: 'Done', supportStatus: '' }
    ]) {
      assert.equal(isServiceOrderActive(closedRow), false, `Expected closed for ${JSON.stringify(closedRow)}`)
    }
  })

  test('mapSubscriberToServiceOrderDraft flattens composite RadiusUser and maps all ServiceOrder fields cleanly', () => {
    const compositeSubscriber = {
      radiusUser: {
        name: 'sub_pppoe_01',
        group: 'SwitchLite-P699',
        disabled: false
      },
      billingDetails: {
        id: 861,
        accountNo: '202309171',
        fullName: 'Juan Dela Cruz',
        contactNumber: '09171234567',
        emailAddress: 'juan@example.com',
        dateInstalled: '2025-05-01T00:00:00',
        addressCoordinates: '14.4655, 121.1922',
        region: 'Rizal',
        city: 'Binangonan',
        barangay: 'Libis (Pob.)',
        address: '123 Rizal St',
        plan: 'SwitchLite - P699',
        provider: 'SWITCH',
        connectionType: 'Fiber',
        username: 'sub_pppoe_01',
        routerModemSn: 'SN-ONT-9988',
        routerModel: 'Huawei EG8145V5',
        lcp: 'LCP-01',
        nap: 'NAP-02',
        port: 'P4',
        vlan: '101'
      }
    }

    const draft = mapSubscriberToServiceOrderDraft(compositeSubscriber, {
      currentUser: 'Tech Agent',
      currentUserEmail: 'tech@example.com'
    })

    assert.equal(draft.accountNumber, '202309171')
    assert.equal(draft.fullName, 'Juan Dela Cruz')
    assert.equal(draft.contactNumber, '09171234567')
    assert.equal(draft.emailAddress, 'juan@example.com')
    assert.equal(draft.dateInstalled, '2025-05-01T00:00:00')
    assert.equal(draft.addressCoordinates, '14.4655, 121.1922')
    assert.equal(draft.region, 'Rizal')
    assert.equal(draft.city, 'Binangonan')
    assert.equal(draft.barangay, 'Libis (Pob.)')
    assert.equal(draft.address, '123 Rizal St')
    assert.equal(draft.plan, 'SwitchLite - P699')
    assert.equal(draft.provider, 'SWITCH')
    assert.equal(draft.connectionType, 'Fiber')
    assert.equal(draft.username, 'sub_pppoe_01')
    assert.equal(draft.routerModemSN, 'SN-ONT-9988')
    assert.equal(draft.routerModel, 'Huawei EG8145V5')
    assert.equal(draft.lcp, 'LCP-01')
    assert.equal(draft.nap, 'NAP-02')
    assert.equal(draft.port, 'P4')
    assert.equal(draft.vlan, '101')
    assert.equal(draft.supportStatus, 'In Progress')
    assert.equal(draft.visitStatus, 'In Progress')
    assert.equal(draft.priorityLevel, 'Medium')
    assert.equal(draft.requestedBy, 'Tech Agent')
    assert.equal(draft.userEmail, 'tech@example.com')

    // .NET sentinel date 0001-01-01 must be stripped to ''
    const sentinelDraft = mapSubscriberToServiceOrderDraft({
      accountNo: '202309999',
      dateInstalled: '0001-01-01T00:00:00',
      name: 'user999'
    })
    assert.equal(sentinelDraft.dateInstalled, '')
    assert.equal(sentinelDraft.username, 'user999')
  })

  test('indexServiceOrdersBySubscriber and getSubscriberServiceOrderHistory match by accountNo or username, deduplicate, and separate active vs past', () => {
    const orders = [
      { id: 10, accountNumber: 'ACCT-1', username: 'user_a', visitStatus: 'Done', supportStatus: 'Resolved', createdDate: '2026-10-01T10:00:00Z' },
      { id: 15, accountNumber: 'ACCT-1', username: 'user_a', visitStatus: 'Scheduled', supportStatus: 'Pending', createdDate: '2026-11-20T10:00:00Z' },
      { id: 18, accountNumber: '', username: 'user_a', visitStatus: 'In Progress', supportStatus: 'For Visit', createdDate: '2026-11-25T12:00:00Z' },
      { id: 22, accountNumber: 'ACCT-2', username: 'user_b', visitStatus: 'Completed', supportStatus: 'Done', createdDate: '2026-11-10T09:00:00Z' }
    ]

    const idx = indexServiceOrdersBySubscriber(orders)
    const keys = getSubscriberLookupKeys({ accountNo: 'ACCT-1', name: 'user_a' })
    assert.equal(keys.accountKey, 'acct-1')
    assert.equal(keys.usernameKey, 'user_a')

    const histA = getSubscriberServiceOrderHistory({ accountNo: 'ACCT-1', name: 'user_a' }, idx)
    assert.equal(histA.all.length, 3)
    assert.equal(histA.active.length, 2)
    assert.equal(histA.past.length, 1)
    assert.equal(histA.hasActive, true)
    assert.equal(histA.hasHistory, true)
    assert.equal(histA.latestActive?.id, 18) // newest active first
    assert.equal(histA.latest?.id, 18)

    const histB = getSubscriberServiceOrderHistory({ billingDetails: { accountNo: 'ACCT-2' }, radiusUser: { name: 'user_b' } }, idx)
    assert.equal(histB.all.length, 1)
    assert.equal(histB.active.length, 0)
    assert.equal(histB.past.length, 1)
    assert.equal(histB.hasActive, false)
    assert.equal(histB.hasHistory, true)
    assert.equal(histB.latest?.id, 22)

    const histNone = getSubscriberServiceOrderHistory({ accountNo: 'UNKNOWN' }, idx)
    assert.equal(histNone.hasActive, false)
    assert.equal(histNone.hasHistory, false)
    assert.deepEqual(histNone.all, [])
  })
})

describe('useServiceOrderStore Cache & Draft Handoff + UI Wiring', () => {
  const originalGet = apiClient.get

  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    apiClient.get = originalGet
  })

  test('useServiceOrderStore deduplicates ensureServiceOrdersLoaded and handles one-shot pendingCreateDraft', async () => {
    let fetchCount = 0
    apiClient.get = async () => {
      fetchCount++
      return [{ id: 101, accountNumber: 'ACCT-101', visitStatus: 'Scheduled' }]
    }

    const store = useServiceOrderStore()
    await store.ensureServiceOrdersLoaded()
    await store.ensureServiceOrdersLoaded()
    assert.equal(fetchCount, 1)
    assert.equal(store.hasLoadedList, true)
    assert.equal(store.serviceOrders.length, 1)

    store.invalidateListCache()
    assert.equal(store.hasLoadedList, false)
    await store.ensureServiceOrdersLoaded()
    assert.equal(fetchCount, 2)

    store.setPendingCreateDraft({ accountNumber: 'ACCT-101', fullName: 'Sample' })
    const consumed = store.consumePendingCreateDraft()
    assert.deepEqual(consumed, { accountNumber: 'ACCT-101', fullName: 'Sample' })
    assert.equal(store.consumePendingCreateDraft(), null)
  })

  test('DynamicApiTable and ServiceOrderList wire Subscriber Create Service Order, History card, and locator routing', () => {
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-create-so-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-active-so-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-so-history-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-so-history-card'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-view-active-so-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-view-create-so-btn'))
    assert.ok(dynamicTableSrc.includes('createServiceOrderFromSubscriber'))
    assert.ok(dynamicTableSrc.includes('goToSubscriberServiceOrder'))
    assert.ok(dynamicTableSrc.includes('goToSubscriberServiceOrderHistory'))
    assert.ok(dynamicTableSrc.includes('consumePendingServiceOrderDraft'))
    assert.ok(dynamicTableSrc.includes('locateServiceOrderId'))
    assert.ok(dynamicTableSrc.includes('createFromSubscriber'))
    assert.ok(serviceOrderListSrc.includes('route.query.allDates'))
    assert.ok(serviceOrderListSrc.includes('route.query.locateServiceOrderId'))
  })

  // Gene - Dec, 12, 2026: verify targeted v2 ServiceOrders lookups replace eager v1 full-table loads
  test('useServiceOrderStore loads active orders and per-subscriber / per-assignee lookups via /v2/ServiceOrders', async () => {
    const requests = []
    apiClient.get = async (url, cfg = {}) => {
      requests.push({ url, params: cfg.params || {} })
      if (url === '/v2/ServiceOrders' && cfg.params?.visitStatus === 'Scheduled') {
        return { items: [{ id: 201, accountNumber: 'ACCT-9', visitStatus: 'Scheduled' }], totalCount: 1, pageNumber: 1, pageSize: 500, totalPages: 1 }
      }
      if (url === '/v2/ServiceOrders' && cfg.params?.accountNumber === 'ACCT-9') {
        return {
          items: [
            { id: 201, accountNumber: 'ACCT-9', visitStatus: 'Scheduled' },
            { id: 150, accountNumber: 'ACCT-9', visitStatus: 'Done' }
          ],
          totalCount: 2,
          pageNumber: 1,
          pageSize: 50,
          totalPages: 1
        }
      }
      if (url === '/v2/ServiceOrders' && cfg.params?.assignedEmail === 'tech@switchfiber.ph') {
        return {
          items: [{ id: 202, accountNumber: 'ACCT-10', visitStatus: 'In Progress', assignedEmail: 'tech@switchfiber.ph' }],
          totalCount: 1,
          pageNumber: 1,
          pageSize: 100,
          totalPages: 1
        }
      }
      return { items: [], totalCount: 0, pageNumber: 1, pageSize: 50, totalPages: 0 }
    }

    const store = useServiceOrderStore()
    await store.ensureActiveServiceOrdersLoaded()
    await store.ensureActiveServiceOrdersLoaded()
    assert.equal(requests.length, 4)
    assert.ok(requests.every(r => r.url === '/v2/ServiceOrders'))
    assert.equal(store.serviceOrders.length, 1)

    await store.ensureSubscriberServiceOrdersLoaded({ accountNumber: 'ACCT-9' })
    await store.ensureSubscriberServiceOrdersLoaded({ accountNumber: 'ACCT-9' })
    assert.equal(requests.length, 5)
    assert.equal(store.serviceOrders.length, 2)

    await store.ensureAssignedEmailServiceOrdersLoaded('tech@switchfiber.ph')
    assert.equal(requests.length, 6)
    assert.equal(store.serviceOrders.length, 3)

    store.invalidateListCache()
    assert.equal(store.activeOrdersLoaded, false)
    assert.equal(store.serviceOrders.length, 0)

    const activeTableScript = dynamicTableSrc
      .slice(dynamicTableSrc.indexOf('<script setup>'))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    assert.doesNotMatch(
      activeTableScript,
      /ensureServiceOrdersLoaded\(/,
      'DynamicApiTable must not trigger full v1 ensureServiceOrdersLoaded()'
    )
  })

  // Gene - Dec, 12, 2026: active statuses with more than 500 rows must page instead of stopping at page 1
  test('ensureActiveServiceOrdersLoaded pages through statuses with more than one page', async () => {
    const requests = []
    apiClient.get = async (url, cfg = {}) => {
      const p = cfg.params || {}
      requests.push({ url, params: p })
      if (p.visitStatus === 'Reschedule') {
        const page = p.pageNumber
        const base = page === 1 ? 1000 : 2000
        return {
          items: [{ id: base + 1, accountNumber: `R-${page}`, visitStatus: 'Reschedule' }],
          totalCount: 591,
          pageNumber: page,
          pageSize: 500,
          totalPages: 2
        }
      }
      return { items: [], totalCount: 0, pageNumber: 1, pageSize: 500, totalPages: 0 }
    }

    const store = useServiceOrderStore()
    store.invalidateListCache()
    await store.ensureActiveServiceOrdersLoaded({ force: true })

    const rescheduleCalls = requests.filter(r => r.params.visitStatus === 'Reschedule')
    assert.deepEqual(rescheduleCalls.map(r => r.params.pageNumber), [1, 2])
    assert.ok(requests.every(r => r.params.pageSize === 500))
    assert.deepEqual(store.serviceOrders.map(o => o.id).sort(), [1001, 2001])
  })

  test('failed subscriber lookup is flagged for retry instead of reading as no history', async () => {
    let shouldFail = true
    apiClient.get = async (url, cfg = {}) => {
      if (shouldFail) {
        const err = new Error('Request canceled by navigation.')
        err.isCanceled = true
        throw err
      }
      return {
        items: [{ id: 301, accountNumber: 'ACCT-77', visitStatus: 'Done' }],
        totalCount: 1,
        pageNumber: 1,
        pageSize: 50,
        totalPages: 1
      }
    }

    const store = useServiceOrderStore()
    store.invalidateListCache()
    const record = { accountNo: 'ACCT-77', accountNumber: '', username: 'sub77' }

    await store.ensureSubscriberServiceOrdersForRecord(record)
    assert.equal(store.isSubscriberLoading(record), false)
    assert.equal(store.hasSubscriberLookupFailed(record), true)

    shouldFail = false
    await store.retrySubscriberServiceOrders(record)
    assert.equal(store.hasSubscriberLookupFailed(record), false)
    assert.deepEqual(store.serviceOrders.map(o => o.id), [301])

    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-so-history-error'))
    assert.ok(dynamicTableSrc.includes('serviceOrderStore.retrySubscriberServiceOrders(viewFormData)'))
  })

  test('router only aborts in-flight GETs when the path changes, not on query-only replaces', () => {
    const routerSrc = readRepoFile('src/router/index.js')
    const active = routerSrc.replace(/^\s*\/\/.*$/gm, '')
    assert.match(active, /from\.matched\.length > 0 && to\.path !== from\.path\)\s*\{\s*abortPendingNavigationRequests\(\)/)
  })
})
