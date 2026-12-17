import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  LEAF_MENU_CATALOG_ENTRIES,
  MENU_CATALOG,
  menuCodeForPath
} from '../src/constants/menuCatalog.js'
import {
  EMAIL_STATUS_FILTER_OPTIONS,
  SMS_STATUS_FILTER_OPTIONS,
  formatMessageEntityLabel,
  formatMessageTimestamp,
  getDeliveryStatusMeta,
  summarizeMessageOutcomes
} from '../src/utils/messageStatus.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('messageStatus helpers', () => {
  test('maps sent, not_sent, and failed statuses to clear labels, icons, and outcomes', () => {
    const cases = [
      { input: 'SENT', outcome: 'sent', shortLabel: 'Sent', labelIncludes: 'Sent' },
      { input: 'DELIVERED', outcome: 'sent', shortLabel: 'Sent', labelIncludes: 'Sent' },
      { input: 'QUEUED', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: 'PENDING', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: 'DRY_RUN', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: 'SKIPPED', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: 'FAILED', outcome: 'failed', shortLabel: 'Failed', labelIncludes: 'Failed' },
      { input: 'REJECTED', outcome: 'failed', shortLabel: 'Failed', labelIncludes: 'Failed' },
      { input: 'EXPIRED', outcome: 'failed', shortLabel: 'Failed', labelIncludes: 'Failed' },
      { input: '', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: null, outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' },
      { input: 'BOUNCED_UNKNOWN', outcome: 'not_sent', shortLabel: 'Not Sent', labelIncludes: 'Not Sent' }
    ]

    for (const c of cases) {
      const meta = getDeliveryStatusMeta(c.input)
      assert.equal(meta.outcome, c.outcome, `Unexpected outcome for ${String(c.input)}`)
      assert.equal(meta.shortLabel, c.shortLabel)
      assert.ok(meta.label.includes(c.labelIncludes), `Label '${meta.label}' should include '${c.labelIncludes}'`)
      assert.ok(meta.icon.startsWith('pi-'))
      assert.ok(meta.badgeClass.length > 0)
      assert.ok(meta.borderClass.startsWith('border-'))
    }

    assert.ok(EMAIL_STATUS_FILTER_OPTIONS.some(o => o.value === 'SKIPPED' && o.label.includes('Not Sent')))
    assert.ok(SMS_STATUS_FILTER_OPTIONS.some(o => o.value === 'DRY_RUN' && o.label.includes('Not Sent')))
  })

  test('summarizeMessageOutcomes counts sent, notSent, and failed items', () => {
    const summary = summarizeMessageOutcomes([
      { status: 'SENT' },
      { status: 'DELIVERED' },
      { status: 'DRY_RUN' },
      { status: 'SKIPPED' },
      { status: 'QUEUED' },
      { status: 'FAILED' },
      { status: 'REJECTED' }
    ])
    assert.deepEqual(summary, { total: 7, sent: 2, notSent: 3, failed: 2 })
    assert.deepEqual(summarizeMessageOutcomes([]), { total: 0, sent: 0, notSent: 0, failed: 0 })
    assert.deepEqual(summarizeMessageOutcomes(null), { total: 0, sent: 0, notSent: 0, failed: 0 })
  })

  test('formatMessageTimestamp and formatMessageEntityLabel handle valid and fallback values', () => {
    const utcFormatted = formatMessageTimestamp('2026-12-16T15:09:36Z')
    assert.ok(utcFormatted.includes('Dec'))
    assert.ok(utcFormatted.includes('2026'))

    const noZFormatted = formatMessageTimestamp('2026-12-16T15:09:36')
    assert.equal(noZFormatted, utcFormatted)

    assert.equal(formatMessageTimestamp(''), '')
    assert.equal(formatMessageTimestamp('not-a-date'), 'not-a-date')

    assert.equal(formatMessageEntityLabel('SUBSCRIBER'), 'Subscriber')
    assert.equal(formatMessageEntityLabel('JOB_ORDER'), 'Job Order')
    assert.equal(formatMessageEntityLabel('SERVICE_ORDER'), 'Service Order')
    assert.equal(formatMessageEntityLabel('GENERAL'), 'General')
    assert.equal(formatMessageEntityLabel('OTHER'), 'OTHER')
  })
})

describe('Communications menu catalog and routing', () => {
  test('registers Communications (COM1) with Email/SMS History and Templates without breaking Field Operations ordering', () => {
    const comm = MENU_CATALOG.find(item => item.code === 'communications')
    assert.ok(comm)
    assert.equal(comm.shortCode, 'COM1')
    assert.equal(comm.name, 'Communications')
    assert.equal(comm.serverMenu, undefined)

    const emailChild = comm.children.find(c => c.code === 'communications.email-history')
    const smsChild = comm.children.find(c => c.code === 'communications.sms-history')
    const emailTplChild = comm.children.find(c => c.code === 'communications.email-templates')
    const smsTplChild = comm.children.find(c => c.code === 'communications.sms-templates')
    assert.ok(emailChild)
    assert.equal(emailChild.shortCode, 'EMH1')
    assert.equal(emailChild.path, '/communications/email-history')
    assert.ok(smsChild)
    assert.equal(smsChild.shortCode, 'SMH1')
    assert.equal(smsChild.path, '/communications/sms-history')
    assert.ok(emailTplChild)
    assert.equal(emailTplChild.shortCode, 'EMT1')
    assert.equal(emailTplChild.path, '/communications/email-templates')
    assert.ok(smsTplChild)
    assert.equal(smsTplChild.shortCode, 'SMS1')
    assert.equal(smsTplChild.path, '/communications/sms-templates')

    const fmGroup = MENU_CATALOG.find(item => item.code === 'file-maintenance')
    assert.ok(fmGroup)
    assert.ok(!fmGroup.children.some(c => c.code === 'file-maintenance.sms-templates'))

    assert.ok(!LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'communications'))
    assert.ok(!LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'file-maintenance.sms-templates'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'communications.email-history'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'communications.sms-history'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'communications.email-templates'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'communications.sms-templates'))

    const soIdx = MENU_CATALOG.findIndex(item => item.code === 'service-orders')
    const foIdx = MENU_CATALOG.findIndex(item => item.code === 'field-operations')
    assert.ok(soIdx !== -1 && foIdx === soIdx + 1)

    assert.equal(menuCodeForPath('/communications/email-history'), 'communications.email-history')
    assert.equal(menuCodeForPath('/communications/sms-history'), 'communications.sms-history')
    assert.equal(menuCodeForPath('/communications/email-templates'), 'communications.email-templates')
    assert.equal(menuCodeForPath('/communications/sms-templates'), 'communications.sms-templates')
    assert.equal(menuCodeForPath('/email-history'), 'communications.email-history')
    assert.equal(menuCodeForPath('/sms-history'), 'communications.sms-history')
    assert.equal(menuCodeForPath('/message-history'), 'communications.email-history')
    assert.equal(menuCodeForPath('/email-templates'), 'communications.email-templates')
    assert.equal(menuCodeForPath('/sms-templates'), 'communications.sms-templates')
    assert.equal(menuCodeForPath('/text-templates'), 'communications.sms-templates')
  })

  test('wires getDeliveryStatusMeta across dialogs/views and registers router routes', () => {
    for (const rel of [
      'src/components/SendEmailDialog.vue',
      'src/components/SendSmsDialog.vue',
      'src/views/SmsTemplatesView.vue',
      'src/views/MessageHistoryView.vue'
    ]) {
      assert.ok(readRepo(rel).includes('getDeliveryStatusMeta'), `${rel} must use getDeliveryStatusMeta`)
    }

    const routerSrc = readRepo('src/router/index.js')
    assert.ok(routerSrc.includes("path: '/communications/email-history'"))
    assert.ok(routerSrc.includes("path: '/communications/sms-history'"))
    assert.ok(routerSrc.includes("path: '/communications/email-templates'"))
    assert.ok(routerSrc.includes("path: '/communications/sms-templates'"))
    assert.ok(routerSrc.includes("path: '/email-templates'"))
    assert.ok(routerSrc.includes("path: '/sms-templates'"))
    assert.ok(routerSrc.includes("path: '/text-templates'"))
    assert.ok(routerSrc.includes('MessageHistoryView.vue'))
    assert.ok(routerSrc.includes('EmailTemplatesView.vue'))
    assert.ok(routerSrc.includes('SmsTemplatesView.vue'))

    const emailTplSrc = readRepo('src/views/EmailTemplatesView.vue')
    const smsTplSrc = readRepo('src/views/SmsTemplatesView.vue')
    assert.ok(emailTplSrc.includes('/communications/sms-templates'))
    assert.ok(smsTplSrc.includes('/communications/email-templates'))
  })
})
