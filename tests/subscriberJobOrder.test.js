// Gene - Dec, 13, 2026: unit and wiring tests for Subscriber -> Job Order lookup and routing
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import apiClient from '../src/services/api.js'
import { JobOrderService } from '../src/services/jobOrders.js'
import {
  getSubscriberJobOrderKeys,
  extractSubscriberJobOrderDateWindow,
  pickBestJobOrderForSubscriber,
  buildSubscriberJobOrderRoute,
  findJobOrderForSubscriber
} from '../src/utils/subscriberJobOrder.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepoFile = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

describe('Subscriber JobOrder Lookup & Routing Utilities', () => {
  const originalApiGet = apiClient.get

  afterEach(() => {
    apiClient.get = originalApiGet
  })

  test('getSubscriberJobOrderKeys handles composite, flat, alias, RADIUS-only, and sentinel rows', () => {
    const composite = getSubscriberJobOrderKeys({
      radiusUser: { id: 12, name: 'example_pppoe_01', group: 'Plan-100' },
      billingDetails: {
        id: 88,
        accountNo: '202600101',
        username: 'example_pppoe_01',
        fullName: 'Example Subscriber'
      }
    })
    assert.deepEqual(composite, {
      accountNo: '202600101',
      username: 'example_pppoe_01',
      fullName: 'Example Subscriber',
      rowKey: '202600101',
      hasLookupKey: true
    })

    const flatAlias = getSubscriberJobOrderKeys({
      id: 91,
      accountNumber: '202600202',
      username: 'example_user_02',
      fullname: 'Alias User'
    })
    assert.deepEqual(flatAlias, {
      accountNo: '202600202',
      username: 'example_user_02',
      fullName: 'Alias User',
      rowKey: '202600202',
      hasLookupKey: true
    })

    const radiusOnly = getSubscriberJobOrderKeys({
      radiusUser: { id: 55, name: 'radius_only_user' }
    })
    assert.deepEqual(radiusOnly, {
      accountNo: '',
      username: 'radius_only_user',
      fullName: '',
      rowKey: 'radius_only_user',
      hasLookupKey: true
    })

    const sentinelRow = getSubscriberJobOrderKeys({
      id: 7,
      accountNo: 'null',
      username: '0001-01-01T00:00:00',
      name: '   '
    })
    assert.deepEqual(sentinelRow, {
      accountNo: '',
      username: '',
      fullName: '',
      rowKey: '7',
      hasLookupKey: false
    })

    assert.deepEqual(getSubscriberJobOrderKeys(null), {
      accountNo: '',
      username: '',
      fullName: '',
      rowKey: '',
      hasLookupKey: false
    })
  })

  test('extractSubscriberJobOrderDateWindow pads single and multi-date spans by +/-1 day and ignores sentinels', () => {
    const single = extractSubscriberJobOrderDateWindow({
      createdDate: '2026-07-15'
    })
    assert.deepEqual(single, {
      dateFrom: '2026-07-14',
      dateTo: '2026-07-16'
    })

    const multiSpan = extractSubscriberJobOrderDateWindow({
      timestamp: '2026-03-01T09:00:00',
      dateInstalled: '2026-03-05T14:30:00',
      modifiedDate: '0001-01-01T00:00:00'
    })
    assert.deepEqual(multiSpan, {
      dateFrom: '2026-02-28',
      dateTo: '2026-03-06'
    })

    assert.equal(
      extractSubscriberJobOrderDateWindow({
        createdDate: '0001-01-01T00:00:00',
        dateInstalled: 'null'
      }),
      null
    )

    assert.equal(extractSubscriberJobOrderDateWindow({ id: 500 }), null)
  })

  test('pickBestJobOrderForSubscriber ranks exact accountNo over username, prefers Activated, breaks ties by id, and rejects partial hits', () => {
    const sub = { accountNo: '20260010', username: 'sub_alpha' }
    const candidates = [
      { id: 10, accountNo: '2026001099', username: 'sub_alpha_2', status: 'Activated' },
      { id: 20, accountNo: '', username: 'sub_alpha', status: 'Activated', dateInstalled: '2026-06-01' },
      { id: 30, accountNo: '20260010', username: 'sub_alpha', status: 'Failed', createdDate: '2026-06-05' },
      { id: 40, accountNo: '20260010', username: 'sub_alpha', status: 'Activated', dateInstalled: '2026-06-02' },
      { id: 45, accountNo: '20260010', username: 'sub_alpha', status: 'Activated', dateInstalled: '2026-06-02' }
    ]

    const best = pickBestJobOrderForSubscriber(candidates, sub)
    assert.equal(best?.id, 45)

    // Exact accountNo match still wins over username-only match even if username-only has a higher status
    const acctOverUser = pickBestJobOrderForSubscriber([
      { id: 90, accountNo: '20269999', username: 'sub_alpha', status: 'Activated' },
      { id: 50, accountNo: '20260010', username: 'other_user', status: 'Inprogress' }
    ], sub)
    assert.equal(acctOverUser?.id, 50)

    // Partial/unrelated rows from a broad search must be discarded
    const partialOnly = pickBestJobOrderForSubscriber([
      { id: 101, accountNo: '202600100', username: 'sub_alpha_extra', status: 'Activated' }
    ], sub)
    assert.equal(partialOnly, null)
  })

  test('buildSubscriberJobOrderRoute builds /job-orders link with accountNo or username search and never puts joId in search', () => {
    const withAcct = buildSubscriberJobOrderRoute(
      {
        id: 5251,
        accountNo: '202600501',
        username: 'user_501',
        dateInstalled: '2026-12-09'
      },
      { accountNo: '202600501', username: 'user_501' }
    )
    assert.deepEqual(withAcct, {
      path: '/job-orders',
      query: {
        search: '202600501',
        locateJobOrderId: '5251',
        dateFrom: '2026-12-08',
        dateTo: '2026-12-10'
      }
    })

    const usernameFallback = buildSubscriberJobOrderRoute(
      {
        id: 310,
        accountNo: '',
        username: 'user_fallback',
        createdDate: '2026-02-10'
      },
      { accountNo: '', username: 'user_fallback' }
    )
    assert.deepEqual(usernameFallback, {
      path: '/job-orders',
      query: {
        search: 'user_fallback',
        locateJobOrderId: '310',
        dateFrom: '2026-02-09',
        dateTo: '2026-02-11'
      }
    })

    const noSearchFields = buildSubscriberJobOrderRoute({ id: 999, accountNo: '', username: '' }, null)
    assert.deepEqual(noSearchFields, {
      path: '/job-orders',
      query: {
        locateJobOrderId: '999'
      }
    })
    assert.equal('search' in noSearchFields.query, false)
  })

  test('findJobOrderForSubscriber stops on primary accountNo hit and avoids fallback query', async () => {
    const calls = []
    const result = await findJobOrderForSubscriber(
      { accountNo: '202600777', username: 'sub_777' },
      {
        fetchJobOrdersPaged: async (params) => {
          calls.push(params)
          return {
            items: [{ id: 777, accountNo: '202600777', username: 'sub_777', status: 'Activated' }]
          }
        }
      }
    )

    assert.equal(calls.length, 1)
    assert.equal(calls[0].accountNo, '202600777')
    assert.equal(result.matchedBy, 'accountNo')
    assert.equal(result.reason, 'found')
    assert.equal(result.jobOrder?.id, 777)
  })

  test('findJobOrderForSubscriber falls back to search=username when primary returns empty or 404', async () => {
    const emptyPrimaryCalls = []
    const resFromEmpty = await findJobOrderForSubscriber(
      { accountNo: '202600888', username: 'sub_888' },
      {
        fetchJobOrdersPaged: async (params) => {
          emptyPrimaryCalls.push(params)
          if (params.accountNo) return { items: [] }
          return {
            items: [
              { id: 100, accountNo: '', username: 'sub_888_other', status: 'Activated' },
              { id: 888, accountNo: '', username: 'sub_888', status: 'Activated' }
            ]
          }
        }
      }
    )

    assert.equal(emptyPrimaryCalls.length, 2)
    assert.equal(emptyPrimaryCalls[0].accountNo, '202600888')
    assert.equal(emptyPrimaryCalls[1].search, 'sub_888')
    assert.equal(resFromEmpty.matchedBy, 'username')
    assert.equal(resFromEmpty.jobOrder?.id, 888)

    const fourOhFourCalls = []
    const resFrom404 = await findJobOrderForSubscriber(
      { accountNo: '202600999', username: 'sub_999' },
      {
        fetchJobOrdersPaged: async (params) => {
          fourOhFourCalls.push(params)
          if (params.accountNo) {
            const err = new Error('Not found')
            err.status = 404
            throw err
          }
          return {
            items: [{ id: 999, accountNo: '', username: 'sub_999', status: 'Completed' }]
          }
        }
      }
    )

    assert.equal(fourOhFourCalls.length, 2)
    assert.equal(resFrom404.matchedBy, 'username')
    assert.equal(resFrom404.jobOrder?.id, 999)
  })

  test('findJobOrderForSubscriber handles missing keys, not_found, and rethrows non-404 errors', async () => {
    let callCount = 0
    const missing = await findJobOrderForSubscriber(
      { id: 12 },
      {
        fetchJobOrdersPaged: async () => {
          callCount++
          return { items: [] }
        }
      }
    )
    assert.equal(callCount, 0)
    assert.deepEqual(missing, {
      jobOrder: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    })

    const notFound = await findJobOrderForSubscriber(
      { accountNo: '202400001', username: 'legacy_sub' },
      {
        fetchJobOrdersPaged: async () => ({ items: [] })
      }
    )
    assert.deepEqual(notFound, {
      jobOrder: null,
      matchedBy: null,
      reason: 'not_found',
      lookupKey: '202400001'
    })

    await assert.rejects(
      () =>
        findJobOrderForSubscriber(
          { accountNo: '202600500', username: 'sub_500' },
          {
            fetchJobOrdersPaged: async (params) => {
              if (params.accountNo) {
                const err = new Error('Server failure')
                err.status = 500
                throw err
              }
              return { items: [] }
            }
          }
        ),
      /Server failure/
    )
  })

  test('JobOrderService.getJobOrdersPaged calls /v2/JobOrders and parses paged envelope', async () => {
    const calls = []
    apiClient.get = async (url, config) => {
      calls.push({ url, config })
      return {
        items: [{ id: 42, accountNo: '202600042', status: 'Activated' }],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
        hasPreviousPage: false,
        hasNextPage: false
      }
    }

    const res = await JobOrderService.getJobOrdersPaged(
      { pageNumber: 1, pageSize: 10, accountNo: '202600042' },
      { cancelOnNavigate: false }
    )

    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/v2/JobOrders')
    assert.deepEqual(calls[0].config.params, {
      pageNumber: 1,
      pageSize: 10,
      accountNo: '202600042'
    })
    assert.equal(calls[0].config.cancelOnNavigate, false)
    assert.equal(res.totalCount, 1)
    assert.equal(res.items[0].id, 42)
  })

  test('DynamicApiTable wires Subscriber -> Job Order icon, modal button, permission gate, and widened Actions column', () => {
    const dynamicTableSrc = readRepoFile('src/components/DynamicApiTable.vue')
    assert.ok(dynamicTableSrc.includes('goToSubscriberJobOrder'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-jo-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-subscriber-view-jo-btn'))
    assert.ok(dynamicTableSrc.includes('canAccessJobOrdersPage'))
    assert.ok(dynamicTableSrc.includes("isRadiusUserEndpoint ? '178px'"))
  })
})
