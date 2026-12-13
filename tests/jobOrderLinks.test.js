// Gene - Dec, 13, 2026: unit and wiring tests for Job Order -> Application & Subscriber links
import { test, describe, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import apiClient from '../src/services/api.js'
import { ApplicationService } from '../src/services/applications.js'
import {
  getJobOrderLinkKeys,
  extractApplicationDateWindow,
  pickBestApplicationForJobOrder,
  buildJobOrderApplicationRoute,
  findApplicationForJobOrder,
  pickBestSubscriberForJobOrder,
  buildJobOrderSubscriberRoute,
  findSubscriberForJobOrder
} from '../src/utils/jobOrderLinks.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepoFile = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

describe('Job Order -> Application & Subscriber Link Utilities', () => {
  const originalApiGet = apiClient.get

  afterEach(() => {
    apiClient.get = originalApiGet
  })

  test('getJobOrderLinkKeys resolves Application & Subscriber flags across Activated, Inprogress, alias, and sentinel rows', () => {
    const activated = getJobOrderLinkKeys({
      id: 5251,
      status: 'Activated',
      applicationId: '202612081414130016974',
      accountNo: '202600501',
      username: 'sub_501'
    })
    assert.deepEqual(activated, {
      jobOrderId: '5251',
      applicationId: '202612081414130016974',
      accountNo: '202600501',
      username: 'sub_501',
      status: 'Activated',
      isActivated: true,
      rowKey: '5251',
      hasApplicationLink: true,
      hasSubscriberLink: true
    })

    // Inprogress or Failed Job Orders with a pre-assigned username but no accountNo do not expose a subscriber link yet
    const inprogress = getJobOrderLinkKeys({
      id: 5261,
      status: 'inprogress',
      applicationId: '202612101000000017001',
      accountNo: '',
      username: 'pending_sub_01'
    })
    assert.equal(inprogress.isActivated, false)
    assert.equal(inprogress.hasApplicationLink, true)
    assert.equal(inprogress.hasSubscriberLink, false)

    const failed = getJobOrderLinkKeys({
      id: 3,
      status: 'Failed',
      applicationIdValue: '202511030800000000101',
      accountNo: null,
      username: 'failed_sub_03'
    })
    assert.equal(failed.applicationId, '202511030800000000101')
    assert.equal(failed.hasApplicationLink, true)
    assert.equal(failed.hasSubscriberLink, false)

    // Activated JO with username-only still qualifies for subscriber lookup
    const activatedUserOnly = getJobOrderLinkKeys({
      id: 410,
      status: 'Activated',
      applicationId: '202601010000000000410',
      accountNo: '',
      username: 'sub_user_410'
    })
    assert.equal(activatedUserOnly.hasSubscriberLink, true)

    assert.deepEqual(getJobOrderLinkKeys({ id: 9, applicationId: 'null', accountNo: '0001-01-01T00:00:00' }), {
      jobOrderId: '9',
      applicationId: '',
      accountNo: '',
      username: '',
      status: '',
      isActivated: false,
      rowKey: '9',
      hasApplicationLink: false,
      hasSubscriberLink: false
    })
  })

  test('extractApplicationDateWindow handles dateTime, multi-date spans, Job Order fallback dates, and missing dates', () => {
    assert.deepEqual(
      extractApplicationDateWindow({ dateTime: '2026-12-08T14:14:13+08:00' }),
      { dateFrom: '2026-12-07', dateTo: '2026-12-09' }
    )

    assert.deepEqual(
      extractApplicationDateWindow({
        dateTime: '2026-04-10',
        modifiedDate: '2026-04-14T16:00:00'
      }),
      { dateFrom: '2026-04-09', dateTo: '2026-04-15' }
    )

    assert.deepEqual(
      extractApplicationDateWindow(
        { dateTime: '0001-01-01T00:00:00', modifiedDate: 'null' },
        { timestamp: '2026-02-20T09:00:00' }
      ),
      { dateFrom: '2026-02-19', dateTo: '2026-02-21' }
    )

    assert.equal(extractApplicationDateWindow({ id: 100 }, { id: 200 }), null)
  })

  test('pickBestApplicationForJobOrder prefers exact applicationid over numeric id and rejects partial hits', () => {
    const jo = { applicationId: '2026050100100' }
    const candidates = [
      { id: 99, applicationid: '2026050100100999' },
      { id: '2026050100100', applicationid: 'other' },
      { id: 50, applicationid: '2026050100100' }
    ]
    const best = pickBestApplicationForJobOrder(candidates, jo)
    assert.equal(best?.id, 50)

    const partialOnly = pickBestApplicationForJobOrder([
      { id: 101, applicationid: '2026050100100_extra' }
    ], jo)
    assert.equal(partialOnly, null)
  })

  test('buildJobOrderApplicationRoute builds /application route with search, locateApplicationId, and date range', () => {
    const route = buildJobOrderApplicationRoute(
      {
        id: 16973,
        applicationid: '202612081414130016974',
        dateTime: '2026-12-08T14:14:13+08:00'
      },
      { id: 5251, applicationId: '202612081414130016974' }
    )
    assert.deepEqual(route, {
      path: '/application',
      query: {
        search: '202612081414130016974',
        locateApplicationId: '202612081414130016974',
        dateFrom: '2026-12-07',
        dateTo: '2026-12-09'
      }
    })

    assert.equal(buildJobOrderApplicationRoute(null, null), null)
  })

  test('findApplicationForJobOrder stops on primary by-ID hit and falls back to paged search on 404 or empty', async () => {
    let pagedCalls = 0
    const primaryHit = await findApplicationForJobOrder(
      { applicationId: '2026120800001' },
      {
        fetchApplicationById: async () => ({ id: 10, applicationid: '2026120800001' }),
        fetchApplicationsPaged: async () => {
          pagedCalls++
          return { items: [] }
        }
      }
    )
    assert.equal(pagedCalls, 0)
    assert.equal(primaryHit.matchedBy, 'id')
    assert.equal(primaryHit.application?.id, 10)

    const fallbackCalls = []
    const fallbackHit = await findApplicationForJobOrder(
      { applicationId: '2026120800002' },
      {
        fetchApplicationById: async () => {
          const err = new Error('Not found')
          err.status = 404
          throw err
        },
        fetchApplicationsPaged: async (params) => {
          fallbackCalls.push(params)
          return {
            items: [
              { id: 11, applicationid: '202612080000299' },
              { id: 12, applicationid: '2026120800002' }
            ]
          }
        }
      }
    )
    assert.equal(fallbackCalls.length, 1)
    assert.equal(fallbackCalls[0].search, '2026120800002')
    assert.equal(fallbackHit.matchedBy, 'search')
    assert.equal(fallbackHit.application?.id, 12)

    const missing = await findApplicationForJobOrder({ id: 5 }, {})
    assert.deepEqual(missing, {
      application: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    })

    const notFound = await findApplicationForJobOrder(
      { applicationId: '2026120800003' },
      {
        fetchApplicationById: async () => null,
        fetchApplicationsPaged: async () => ({ items: [] })
      }
    )
    assert.deepEqual(notFound, {
      application: null,
      matchedBy: null,
      reason: 'not_found',
      lookupKey: '2026120800003'
    })

    await assert.rejects(
      () =>
        findApplicationForJobOrder(
          { applicationId: '2026120800004' },
          {
            fetchApplicationById: async () => {
              const err = new Error('Server unavailable')
              err.status = 500
              throw err
            },
            fetchApplicationsPaged: async () => ({ items: [] })
          }
        ),
      /Server unavailable/
    )
  })

  test('pickBestSubscriberForJobOrder flattens composite rows, ranks accountNo over username, prefers enabled, and rejects partial hits', () => {
    const jo = { accountNo: '202600501', username: 'sub_501' }
    const candidates = [
      {
        radiusUser: { id: 1, name: 'sub_501_other', disabled: false },
        billingDetails: { id: 1, accountNo: '20260050199', username: 'sub_501_other' }
      },
      {
        radiusUser: { id: 2, name: 'sub_501', disabled: false },
        billingDetails: { id: 2, accountNo: '202699999', username: 'sub_501' }
      },
      {
        radiusUser: { id: 3, name: 'other_user', disabled: true },
        billingDetails: { id: 3, accountNo: '202600501', username: 'other_user' }
      },
      {
        radiusUser: { id: 4, name: 'sub_501', disabled: false },
        billingDetails: { id: 4, accountNo: '202600501', username: 'sub_501' }
      }
    ]

    const best = pickBestSubscriberForJobOrder(candidates, jo)
    assert.equal(best?.id, 4)
    assert.equal(best?.accountNo, '202600501')

    const partial = pickBestSubscriberForJobOrder([
      { accountNo: '2026005010', username: 'sub_501_clone' }
    ], jo)
    assert.equal(partial, null)
  })

  test('buildJobOrderSubscriberRoute builds /subscribers route preferring accountNo over username', () => {
    const route = buildJobOrderSubscriberRoute(
      {
        radiusUser: { name: 'sub_501' },
        billingDetails: { accountNo: '202600501', username: 'sub_501' }
      },
      { accountNo: '202600501', username: 'sub_501' }
    )
    assert.deepEqual(route, {
      path: '/subscribers',
      query: {
        search: '202600501',
        locateSubscriberKey: '202600501'
      }
    })

    const userFallback = buildJobOrderSubscriberRoute(null, { username: 'sub_user_only' })
    assert.deepEqual(userFallback, {
      path: '/subscribers',
      query: {
        search: 'sub_user_only',
        locateSubscriberKey: 'sub_user_only'
      }
    })
  })

  test('findSubscriberForJobOrder cascades accountNo -> username -> byKey and handles missing, not_found, 404, and non-404 errors', async () => {
    const primaryCalls = []
    const primaryHit = await findSubscriberForJobOrder(
      { accountNo: '202600601', username: 'sub_601' },
      {
        fetchRadiusUsersPaged: async (params) => {
          primaryCalls.push(params)
          return {
            items: [{ radiusUser: { name: 'sub_601' }, billingDetails: { id: 601, accountNo: '202600601', username: 'sub_601' } }]
          }
        }
      }
    )
    assert.equal(primaryCalls.length, 1)
    assert.equal(primaryCalls[0].accountNo, '202600601')
    assert.equal(primaryHit.matchedBy, 'accountNo')
    assert.equal(primaryHit.subscriber?.id, 601)

    const cascadeCalls = []
    const keyHit = await findSubscriberForJobOrder(
      { accountNo: '202600602', username: 'sub_602' },
      {
        fetchRadiusUsersPaged: async (params) => {
          cascadeCalls.push(params)
          if (params.accountNo) {
            const err = new Error('Not found')
            err.status = 404
            throw err
          }
          return { items: [] }
        },
        fetchRadiusUserByKey: async (key) => {
          cascadeCalls.push({ byKey: key })
          return {
            radiusUser: { name: 'sub_602', disabled: false },
            billingDetails: { id: 602, accountNo: '202600602', username: 'sub_602' }
          }
        }
      }
    )
    assert.equal(cascadeCalls.length, 3)
    assert.equal(cascadeCalls[0].accountNo, '202600602')
    assert.equal(cascadeCalls[1].username, 'sub_602')
    assert.equal(cascadeCalls[2].byKey, '202600602')
    assert.equal(keyHit.matchedBy, 'key')
    assert.equal(keyHit.subscriber?.id, 602)

    const missing = await findSubscriberForJobOrder({ id: 7 }, {})
    assert.deepEqual(missing, {
      subscriber: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    })

    const notFound = await findSubscriberForJobOrder(
      { accountNo: '202600603', username: 'sub_603' },
      {
        fetchRadiusUsersPaged: async () => ({ items: [] }),
        fetchRadiusUserByKey: async () => null
      }
    )
    assert.deepEqual(notFound, {
      subscriber: null,
      matchedBy: null,
      reason: 'not_found',
      lookupKey: '202600603'
    })

    await assert.rejects(
      () =>
        findSubscriberForJobOrder(
          { accountNo: '202600604', username: 'sub_604' },
          {
            fetchRadiusUsersPaged: async () => {
              const err = new Error('Gateway error')
              err.status = 502
              throw err
            }
          }
        ),
      /Gateway error/
    )
  })

  test('ApplicationService.getApplicationByIdV2 and getApplicationsPaged target /v2/Applications endpoints', async () => {
    const calls = []
    apiClient.get = async (url, config) => {
      calls.push({ url, config })
      if (url.includes('/v2/Applications/')) {
        return { id: 100, applicationid: '2026120800100' }
      }
      return {
        items: [{ id: 100, applicationid: '2026120800100' }],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1
      }
    }

    const single = await ApplicationService.getApplicationByIdV2('2026120800100', { cancelOnNavigate: false })
    assert.equal(single.id, 100)

    const paged = await ApplicationService.getApplicationsPaged(
      { pageNumber: 1, pageSize: 10, search: '2026120800100' },
      { cancelOnNavigate: false }
    )
    assert.equal(paged.totalCount, 1)
    assert.equal(paged.items[0].applicationid, '2026120800100')

    assert.equal(calls[0].url, '/v2/Applications/2026120800100')
    assert.equal(calls[0].config.cancelOnNavigate, false)
    assert.equal(calls[1].url, '/v2/Applications')
    assert.deepEqual(calls[1].config.params, {
      pageNumber: 1,
      pageSize: 10,
      search: '2026120800100'
    })
  })

  test('ApplicationList.vue and DynamicApiTable.vue wire Job Order -> Application & Subscriber links and arrival handlers', () => {
    const appListSrc = readRepoFile('src/views/ApplicationList.vue')
    const dynamicTableSrc = readRepoFile('src/components/DynamicApiTable.vue')

    assert.ok(appListSrc.includes('syncLocateWindowFromRoute'))
    assert.ok(appListSrc.includes('route.query.locateApplicationId'))
    assert.ok(appListSrc.includes('delete nextQuery.locateApplicationId'))

    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-cell-app-link'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-cell-subscriber-link'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-app-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-subscriber-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-view-app-btn'))
    assert.ok(dynamicTableSrc.includes('sfa-tracker-jo-view-subscriber-btn'))
    assert.ok(dynamicTableSrc.includes("isJobOrderEndpoint ? '240px'"))
    assert.ok(dynamicTableSrc.includes('goToJobOrderApplication'))
    assert.ok(dynamicTableSrc.includes('goToJobOrderSubscriber'))
    assert.ok(dynamicTableSrc.includes('route?.query?.locateSubscriberKey'))
    assert.ok(dynamicTableSrc.includes('delete nextQuery.locateSubscriberKey'))
  })
})
