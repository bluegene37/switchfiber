import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

import {
  normalizePhilippineMobile,
  analyzeSmsText,
  replaceSmartPunctuation,
  buildSmsTemplateVariables,
  renderSmsTemplate,
  selectRecommendedSmsTemplate,
  extractEntityRecipients
} from '../src/utils/smsHelpers.js'
import { createAppServer } from '../server.js'

describe('SMS Helpers', () => {
  it('normalizes valid PH mobile numbers into 09XXXXXXXXX', () => {
    assert.deepEqual(normalizePhilippineMobile('0917-123-4567'), {
      valid: true,
      normalized: '09171234567',
      formatted: '0917 123 4567',
      reason: ''
    })
    assert.equal(normalizePhilippineMobile('+63 915 407 7565').normalized, '09154077565')
    assert.equal(normalizePhilippineMobile('9185550199').normalized, '09185550199')
    assert.equal(normalizePhilippineMobile('639185550199').normalized, '09185550199')
  })

  it('rejects invalid or landline numbers cleanly', () => {
    assert.equal(normalizePhilippineMobile('').valid, false)
    assert.equal(normalizePhilippineMobile('0281234567').valid, false)
    assert.equal(normalizePhilippineMobile('091712345').valid, false)
    assert.equal(normalizePhilippineMobile('08171234567').valid, false)
  })

  it('computes GSM-7 basic, extension, boundary 160/161, and UCS-2 segments accurately', () => {
    const empty = analyzeSmsText('')
    assert.equal(empty.segmentCount, 0)
    assert.equal(empty.encoding, 'GSM7')

    const exact160 = analyzeSmsText('a'.repeat(160))
    assert.equal(exact160.encoding, 'GSM7')
    assert.equal(exact160.segmentCount, 1)
    assert.equal(exact160.remainingInSegment, 0)

    const split161 = analyzeSmsText('a'.repeat(161))
    assert.equal(split161.encoding, 'GSM7')
    assert.equal(split161.segmentCount, 2)
    assert.equal(split161.maxPerSegment, 153)

    // Extension char '|' counts as 2 septets
    const ext = analyzeSmsText('a'.repeat(159) + '|')
    assert.equal(ext.septetCount, 161)
    assert.equal(ext.segmentCount, 2)

    const emoji70 = analyzeSmsText('Hi 😊')
    assert.equal(emoji70.encoding, 'UCS2')
    assert.equal(emoji70.hasNonGsm7, true)
    assert.equal(emoji70.segmentCount, 1)
    assert.equal(emoji70.maxPerSegment, 70)

    const ucs71 = analyzeSmsText('’' + 'a'.repeat(70))
    assert.equal(ucs71.encoding, 'UCS2')
    assert.equal(ucs71.segmentCount, 2)
    assert.equal(ucs71.maxPerSegment, 67)
  })

  it('replaces curly quotes, dashes, ellipsis, and non-breaking spaces into GSM-7 ASCII', () => {
    const cleaned = replaceSmartPunctuation('“Hi”—it’s ready…\u00A0call us')
    assert.equal(cleaned, '"Hi"-it\'s ready... call us')
    assert.equal(analyzeSmsText(cleaned).hasNonGsm7, false)
  })

  it('builds variables and renders templates for Service Orders and Subscribers', () => {
    const soVars = buildSmsTemplateVariables('SERVICE_ORDER', {
      id: 405,
      fullName: 'Maria Santos',
      accountNumber: 'SF-1009',
      concern: 'No Internet',
      visitStatus: 'Scheduled',
      barangay: 'San Isidro'
    })
    const soMsg = renderSmsTemplate(
      'Hi {{fullName}}, SO #{{serviceOrderId}} (Acct {{accountNumber}}) for {{concern}} in {{barangay}}.',
      soVars
    )
    assert.equal(soMsg, 'Hi Maria Santos, SO #405 (Acct SF-1009) for No Internet in San Isidro.')

    const subVars = buildSmsTemplateVariables('SUBSCRIBER', {
      accountNo: 'SF-2040',
      fullName: 'Pedro Cruz',
      plan: 'Fiber 100Mbps',
      accountBalance: 1499.5
    })
    const subMsg = renderSmsTemplate(
      'Hi {{fullName}}, Acct {{accountNumber}} ({{plan}}) balance: PHP {{accountBalance}}.',
      subVars
    )
    assert.equal(subMsg, 'Hi Pedro Cruz, Acct SF-2040 (Fiber 100Mbps) balance: PHP 1,499.50.')
  })

  it('selects recommended template by visitStatus, supportStatus, concern, or default', () => {
    const templates = [
      { code: 'SO_RECEIVED', scope: 'SERVICE_ORDER', matchSupportStatus: 'Pending', isDefault: true, isActive: true },
      { code: 'SO_RESCHEDULED', scope: 'SERVICE_ORDER', matchVisitStatus: 'Reschedule', isActive: true },
      { code: 'SO_COMPLETED', scope: 'SERVICE_ORDER', matchVisitStatus: 'Done', isActive: true },
      { code: 'SO_LOS', scope: 'SERVICE_ORDER', matchConcern: 'LOS', isActive: true }
    ]

    assert.equal(
      selectRecommendedSmsTemplate(templates, 'SERVICE_ORDER', { visitStatus: 'Rescheduled', supportStatus: 'Pending' })?.code,
      'SO_RESCHEDULED'
    )
    assert.equal(
      selectRecommendedSmsTemplate(templates, 'SERVICE_ORDER', { visitStatus: 'Completed' })?.code,
      'SO_COMPLETED'
    )
    assert.equal(
      selectRecommendedSmsTemplate(templates, 'SERVICE_ORDER', { visitStatus: '', supportStatus: 'Open', concern: 'Red LOS blinking' })?.code,
      'SO_LOS'
    )
    assert.equal(
      selectRecommendedSmsTemplate(templates, 'SERVICE_ORDER', { visitStatus: '', supportStatus: 'Open', concern: 'Slow speed' })?.code,
      'SO_RECEIVED'
    )
  })

  it('extracts and deduplicates Primary & Secondary recipients per entity type', () => {
    const soRecipients = extractEntityRecipients('SERVICE_ORDER', {
      contactNumber: '09171112222',
      secondContactNumber: '09173334444'
    })
    assert.equal(soRecipients.length, 1)
    assert.equal(soRecipients[0].normalized, '09171112222')

    const subRecipients = extractEntityRecipients('SUBSCRIBER', {
      contactNumber: '+63 917 111 2222',
      secondContactNumber: '09171112222'
    })
    assert.equal(subRecipients.length, 1)

    const subTwo = extractEntityRecipients('SUBSCRIBER', {
      contactNumber: '09171112222',
      secondContactNumber: '09183334444'
    })
    assert.equal(subTwo.length, 2)
    assert.equal(subTwo[1].normalized, '09183334444')
  })
})

describe('Azure Proxy SMS Gateway Headers (server.js)', () => {
  it('injects X-Sms-Api-Key only on /api/v2/sms* routes and forwards X-Sms-Notification & X-Actor-Id', async () => {
    const tempDist = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-sms-proxy-'))
    fs.writeFileSync(path.join(tempDist, 'index.html'), '<html></html>', 'utf8')

    const seen = []
    const mockApi = http.createServer((req, res) => {
      seen.push({ url: req.url, headers: req.headers })
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('X-Sms-Notification', 'dry-run')
      res.end(JSON.stringify({ ok: true }))
    })
    await new Promise(resolve => mockApi.listen(0, '127.0.0.1', resolve))

    const app = createAppServer({
      distDir: tempDist,
      backendBaseUrl: `http://127.0.0.1:${mockApi.address().port}`,
      smsInternalApiKey: 'test-internal-secret'
    })
    await new Promise(resolve => app.listen(0, '127.0.0.1', resolve))

    try {
      const base = `http://127.0.0.1:${app.address().port}`

      const smsRes = await fetch(`${base}/api/v2/sms/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Id': 'admin1'
        },
        body: JSON.stringify({ message: 'hi' })
      })
      assert.equal(smsRes.status, 200)
      assert.equal(smsRes.headers.get('x-sms-notification'), 'dry-run')
      assert.equal(seen[0].headers['x-sms-api-key'], 'test-internal-secret')
      assert.equal(seen[0].headers['x-actor-id'], 'admin1')

      const nonSmsRes = await fetch(`${base}/api/v2/ServiceOrders`, {
        headers: { 'X-Sms-Api-Key': 'spoofed' }
      })
      assert.equal(nonSmsRes.status, 200)
      assert.equal(seen[1].headers['x-sms-api-key'], undefined)
    } finally {
      await new Promise(resolve => app.close(resolve))
      await new Promise(resolve => mockApi.close(resolve))
      fs.rmSync(tempDist, { recursive: true, force: true })
    }
  })
})
