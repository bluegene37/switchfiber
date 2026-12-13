// Gene - Dec, 13, 2026: unit and source-wiring tests for RadiusUser and BillingDetails /api/v2 migration
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'

import apiClient from '../src/services/api.js'
import { RadiusUserService } from '../src/services/radiusUsers.js'
import { BillingDetailService } from '../src/services/billingDetails.js'
import { useBillingDetailStore } from '../src/stores/billingDetails.js'
import { MONITORED_ENDPOINTS, probePathFor } from '../src/models/monitoredEndpoints.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')
const stripLineComments = (src) => src.replace(/^\s*\/\/.*$/gm, '')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const activeScriptFromVue = (src) => {
  const start = src.indexOf('<script setup>')
  const end = src.indexOf('</script>', start)
  const block = start !== -1 && end !== -1 ? src.slice(start, end) : src
  return stripLineComments(stripBlockComments(block))
}

describe('RadiusUserService and BillingDetailService v2 reads vs v1 writes', () => {
  const original = {}
  const calls = []

  beforeEach(() => {
    calls.length = 0
    original.get = apiClient.get
    original.post = apiClient.post
    original.put = apiClient.put
    original.patch = apiClient.patch
    original.delete = apiClient.delete

    apiClient.get = (...args) => {
      calls.push(['get', ...args])
      if (String(args[0]).includes('/summary')) {
        return Promise.resolve({
          totalSubscribers: 12942,
          totalAccountBalance: 6031608.27,
          totalUsers: 12939,
          enabledCount: 6972,
          disabledCount: 5967
        })
      }
      return Promise.resolve({
        items: [{ id: 101, accountNo: '202312949', fullName: 'Sample Subscriber' }],
        pageNumber: 1,
        pageSize: 50,
        totalCount: 12942,
        totalPages: 259,
        hasPreviousPage: false,
        hasNextPage: true
      })
    }
    apiClient.post = (...args) => { calls.push(['post', ...args]); return Promise.resolve({ ok: true }) }
    apiClient.put = (...args) => { calls.push(['put', ...args]); return Promise.resolve({ ok: true }) }
    apiClient.patch = (...args) => { calls.push(['patch', ...args]); return Promise.resolve({ ok: true }) }
    apiClient.delete = (...args) => { calls.push(['delete', ...args]); return Promise.resolve({ ok: true }) }
  })

  afterEach(() => {
    apiClient.get = original.get
    apiClient.post = original.post
    apiClient.put = original.put
    apiClient.patch = original.patch
    apiClient.delete = original.delete
  })

  it('routes RadiusUserService paged, summary, and detail reads to /v2 while keeping writes on v1', async () => {
    await RadiusUserService.getRadiusUsersPaged({ pageNumber: 2, pageSize: 50, disabled: false })
    await RadiusUserService.getRadiusUserSummary({ fresh: true })
    await RadiusUserService.getRadiusUserByKeyV2('user/with space')
    await RadiusUserService.getRadiusUserByKeyV2('user_a', { includeSecrets: false, fresh: true })

    await RadiusUserService.updateRadiusUser('user_a', { group: 'SwitchLite' })
    await RadiusUserService.connectRadiusUser('user_a')
    await RadiusUserService.disconnectRadiusUser('user_a')
    await RadiusUserService.deleteRadiusUser('user_a')

    assert.equal(calls[0][0], 'get')
    assert.equal(calls[0][1], '/v2/RadiusUser')
    assert.deepEqual(calls[0][2].params, { includeSecrets: false, pageNumber: 2, pageSize: 50, disabled: false })

    assert.equal(calls[1][1], '/v2/RadiusUser/summary')
    assert.deepEqual(calls[1][2].params, { fresh: true })

    assert.equal(calls[2][1], '/v2/RadiusUser/user%2Fwith%20space')
    assert.equal(calls[2][2].params, undefined, 'detail lookup omits includeSecrets=false by default')

    assert.equal(calls[3][1], '/v2/RadiusUser/user_a')
    assert.deepEqual(calls[3][2].params, { includeSecrets: false, fresh: true })

    assert.deepEqual(calls[4], ['patch', '/RadiusUser/user_a', { group: 'SwitchLite' }])
    assert.deepEqual(calls[5], ['post', '/RadiusUser/user_a/connect'])
    assert.deepEqual(calls[6], ['post', '/RadiusUser/user_a/disconnect'])
    assert.deepEqual(calls[7], ['delete', '/RadiusUser/user_a'])
  })

  it('routes BillingDetailService paged, summary, and detail reads to /v2 while keeping writes on v1', async () => {
    await BillingDetailService.getBillingDetailsPaged({ pageNumber: 1, pageSize: 100, sortBy: 'accountBalance', sortDir: 'desc' })
    await BillingDetailService.getBillingDetailsSummary({ fresh: true })
    await BillingDetailService.getBillingDetailByIdV2(12942, { fresh: true })

    await BillingDetailService.createBillingDetail({ accountNo: '202312950' })
    await BillingDetailService.updateBillingDetail(12942, { fullName: 'Updated Name' })
    await BillingDetailService.deleteBillingDetail(12942)
    await BillingDetailService.generateBilling({ billingDay: 19 })

    assert.equal(calls[0][1], '/v2/BillingDetails')
    assert.deepEqual(calls[0][2].params, { pageNumber: 1, pageSize: 100, sortBy: 'accountBalance', sortDir: 'desc' })

    assert.equal(calls[1][1], '/v2/BillingDetails/summary')
    assert.deepEqual(calls[1][2].params, { fresh: true })

    assert.equal(calls[2][1], '/v2/BillingDetails/12942')
    assert.deepEqual(calls[2][2].params, { fresh: true })

    assert.deepEqual(calls[3], ['post', '/BillingDetails', { accountNo: '202312950' }])
    assert.deepEqual(calls[4], ['put', '/BillingDetails/12942', { fullName: 'Updated Name' }])
    assert.deepEqual(calls[5], ['delete', '/BillingDetails/12942'])
    assert.deepEqual(calls[6], ['post', '/BillingDetails/generate-billing', { billingDay: 19 }, {}])
  })

  it('useBillingDetailStore exposes fetchBillingSummary and fetchBillingDetailsPaged', async () => {
    setActivePinia(createPinia())
    const store = useBillingDetailStore()

    const summary = await store.fetchBillingSummary({ fresh: true })
    assert.equal(summary.totalSubscribers, 12942)
    assert.equal(store.totalCount, 12942)

    const paged = await store.fetchBillingDetailsPaged({ pageNumber: 1, pageSize: 50 })
    assert.equal(paged.totalCount, 12942)
    assert.equal(store.billingDetails.length, 1)
    assert.equal(calls[0][1], '/v2/BillingDetails/summary')
    assert.equal(calls[1][1], '/v2/BillingDetails')
  })
})

describe('Source wiring checks for RadiusUser & BillingDetails v2 migration', () => {
  it('DynamicApiTable uses v2 summary/filters/details for RadiusUser & BillingDetails and avoids unpaginated v1 reads', () => {
    const raw = read('src/components/DynamicApiTable.vue')
    const activeTpl = stripHtmlComments(raw.slice(0, raw.indexOf('<script setup>')))
    const activeScript = activeScriptFromVue(raw)

    assert.match(activeTpl, /v-model="selectedRadiusGroupFilter"/)
    assert.match(activeTpl, /viewPasswordRevealed/)
    assert.match(activeTpl, /@filter="onPaymentAccountFilter"/)

    assert.match(activeScript, /RadiusUserService\.getRadiusUserSummary/)
    assert.match(activeScript, /RadiusUserService\.getRadiusUserByKeyV2/)
    assert.match(activeScript, /BillingDetailService\.getBillingDetailByIdV2/)
    assert.match(activeScript, /BillingDetailService\.getBillingDetailsPaged/)
    assert.match(activeScript, /merged\.disabled\s*=\s*connectionFilter\.value\s*===\s*'disconnected'/)
    assert.match(activeScript, /merged\.group\s*=\s*selectedRadiusGroupFilter\.value/)
    assert.match(activeScript, /if \(row\?\.disabled === true\) return false/)

    assert.doesNotMatch(activeScript, /CrudService\.list\(['"]BillingDetails['"]\)/)
    assert.doesNotMatch(activeScript, /BillingDetailService\.getBillingDetails\(\)/)
  })

  it('Subscribers, FileMaintenance, Dashboard, useDataHealth, AccountingDashboard, and MONITORED_ENDPOINTS query v2 summary & paged endpoints', () => {
    const subscribersSrc = activeScriptFromVue(read('src/views/Subscribers.vue'))
    assert.match(subscribersSrc, /RadiusUserService\.getRadiusUserSummary/)
    assert.match(subscribersSrc, /loadRadiusSummary\(\{ fresh: true \}\)/)

    const fmSrc = activeScriptFromVue(read('src/views/FileMaintenance.vue'))
    assert.match(fmSrc, /BillingDetailService\.getBillingDetailsSummary/)
    assert.match(fmSrc, /RadiusUserService\.getRadiusUserSummary/)
    assert.match(fmSrc, /loadPageSummary\(\{ fresh: true \}\)/)

    const dashSrc = activeScriptFromVue(read('src/views/Dashboard.vue'))
    assert.match(dashSrc, /RadiusUserService\.getRadiusUserSummary/)
    assert.doesNotMatch(dashSrc, /path:\s*['"]\/RadiusUser['"]/)

    const healthSrc = stripLineComments(stripBlockComments(read('src/composables/useDataHealth.js')))
    assert.match(healthSrc, /RadiusUserService\.getRadiusUserSummary/)
    assert.doesNotMatch(healthSrc, /apiClient\.get\(['"]\/RadiusUser['"]\)/)

    const acctSrc = activeScriptFromVue(read('src/views/AccountingDashboard.vue'))
    assert.match(acctSrc, /BillingDetailService\.getBillingDetailsSummary/)
    assert.match(acctSrc, /BillingDetailService\.getBillingDetailsPaged/)
    assert.doesNotMatch(acctSrc, /apiClient\.get\(['"]\/BillingDetails['"]\)/)

    const radiusMonitor = MONITORED_ENDPOINTS.find(e => e.path === '/RadiusUser')
    assert.equal(probePathFor(radiusMonitor), '/v2/RadiusUser/summary')
    assert.ok(!radiusMonitor.slow, '/RadiusUser probe should no longer be marked slow')
  })
})
