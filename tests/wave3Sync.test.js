import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import apiClient from '../src/services/api.js'
import { UserService } from '../src/services/users.js'
import { JobOrderService } from '../src/services/jobOrders.js'
import { InvoiceService } from '../src/services/invoices.js'
import { PaymentService } from '../src/services/payments.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')
const activeScriptFromVue = (src) => {
  const start = src.indexOf('<script setup>')
  const end = src.indexOf('</script>', start)
  const block = start !== -1 && end !== -1 ? src.slice(start, end) : src
  return stripBlockComments(block)
    .split('\n')
    .filter((l) => !l.trim().startsWith('//'))
    .join('\n')
}

describe('Wave 3 service wrappers for v1 password change & v2 summary/paged endpoints', () => {
  const original = {}
  const calls = []

  beforeEach(() => {
    calls.length = 0
    original.get = apiClient.get
    original.post = apiClient.post
    apiClient.get = async (...args) => {
      calls.push(['get', ...args])
      return { ok: true }
    }
    apiClient.post = async (...args) => {
      calls.push(['post', ...args])
      return { ok: true }
    }
  })

  afterEach(() => {
    apiClient.get = original.get
    apiClient.post = original.post
  })

  it('UserService.changePassword POSTs to /Users/{id}/change-password', async () => {
    await UserService.changePassword(42, {
      currentPassword: 'OldPassword1!',
      newPassword: 'NewPassword2!'
    })

    assert.deepEqual(calls, [
      [
        'post',
        '/Users/42/change-password',
        { currentPassword: 'OldPassword1!', newPassword: 'NewPassword2!' }
      ]
    ])
  })

  it('JobOrderService, InvoiceService, and PaymentService expose /v2 summary and paged helpers', async () => {
    await JobOrderService.getJobOrderSummary({ city: 'Binangonan' })
    await InvoiceService.getInvoiceSummary({ fromDate: '2026-12-01' })
    await InvoiceService.getInvoicesPaged({ pageNumber: 1, pageSize: 200 })
    await PaymentService.getPaymentSummary({ city: 'Angono' })
    await PaymentService.getPaymentsPaged({ pageNumber: 2, pageSize: 50 })

    assert.deepEqual(calls, [
      ['get', '/v2/JobOrders/summary', { params: { city: 'Binangonan' } }],
      ['get', '/v2/Invoice/summary', { params: { fromDate: '2026-12-01' } }],
      ['get', '/v2/Invoice', { params: { pageNumber: 1, pageSize: 200 } }],
      ['get', '/v2/Payments/summary', { params: { city: 'Angono' } }],
      ['get', '/v2/Payments', { params: { pageNumber: 2, pageSize: 50 } }]
    ])
  })
})

describe('Wave 3 source wiring across Settings, Dashboards, DynamicApiTable, and routes', () => {
  it('Settings.vue deletes password in saveProfile and uses UserService.changePassword with 404/405 fallback', () => {
    const script = activeScriptFromVue(read('src/views/Settings.vue'))
    assert.match(script, /delete updatePayload\.password/)
    assert.match(script, /securityForm\.value\.newPassword\.length\s*<\s*6/)
    assert.match(script, /UserService\.changePassword\(userId,\s*\{/)
    assert.match(script, /status\s*!==\s*404\s*&&\s*status\s*!==\s*405/)
  })

  it('Dashboard.vue uses JobOrderService.getJobOrderSummary with 404 fallback and omits /JobOrders from COUNT_SOURCES', () => {
    const script = activeScriptFromVue(read('src/views/Dashboard.vue'))
    assert.doesNotMatch(script, /key:\s*'jobOrders',\s*label:\s*'Job Orders',\s*path:\s*'\/JobOrders'/)
    assert.match(script, /JobOrderService\.getJobOrderSummary\(\)/)
    assert.match(script, /err\?\.response\?\.status === 404/)
  })

  it('AccountingDashboard.vue queries /v2/Invoice/summary + paged rows using byMonth and keeps legacy fallback', () => {
    const script = activeScriptFromVue(read('src/views/AccountingDashboard.vue'))
    assert.match(script, /InvoiceService\.getInvoiceSummary/)
    assert.match(script, /InvoiceService\.getInvoicesPaged/)
    assert.match(script, /invoiceSummary\.value\?\.byMonth/)
    assert.match(script, /apiClient\.get\('\/Invoice'\)/)
    // Gene - Dec, 15, 2026: ensure 0-invoice summary windows stay accepted without legacy/receivables override
    assert.match(script, /Number\.isFinite\(Number\(v2Summary\.totalInvoices\)\)/)
    assert.match(script, /return Number\(invoiceSummary\.value\.totalAmount\)/)
  })

  it('DynamicApiTable.vue sends Remove* flags, SpeedtestImageFile upload/fetch mapping, and keeps Users edit password blank', () => {
    const script = activeScriptFromVue(read('src/components/DynamicApiTable.vue'))
    assert.match(script, /form\.append\(`Remove\$\{formField\}`,\s*'true'\)/)
    assert.match(script, /form\.append\('SpeedtestImageFile',\s*newlySelected/)
    assert.match(script, /speedtestImage:\s*imgData\.speedtestImageFile/)
    assert.match(script, /speedtestimage:\s*'speedtestImageFile'/)
    assert.match(script, /if \(isUserEndpoint\.value\)\s*\{\s*legacyUserPassword =/)
    assert.match(script, /VITE_V1_SAFE_PUT/)
  })

  it('FileMaintenance.vue and Api.vue use canonical AccesslevelMenu endpoint casing', () => {
    const fmSrc = activeScriptFromVue(read('src/views/FileMaintenance.vue'))
    assert.match(fmSrc, /'\/access_level_menu':\s*\{[\s\S]*?endpoint:\s*'AccesslevelMenu'/)
    assert.doesNotMatch(fmSrc, /endpoint:\s*'AccessLevelMenu'/)

    const apiSrc = activeScriptFromVue(read('src/views/Api.vue'))
    assert.match(apiSrc, /endpoint:\s*'AccesslevelMenu'/)
    assert.doesNotMatch(apiSrc, /endpoint:\s*'AccessLevelMenu'/)
  })

  it('staging_switchfiber-admin.yml and main_switchfiber-admin.yml both enable VITE_V1_SAFE_PUT', () => {
    const stagingWf = read('.github/workflows/staging_switchfiber-admin.yml')
    const mainWf = read('.github/workflows/main_switchfiber-admin.yml')
    assert.match(stagingWf, /VITE_V1_SAFE_PUT:\s*['"]true['"]/)
    assert.match(mainWf, /VITE_V1_SAFE_PUT:\s*['"]true['"]/)
  })
})
