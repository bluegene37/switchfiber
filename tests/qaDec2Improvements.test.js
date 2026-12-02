// Gene - Dec, 2, 2026: Regression tests for Dec 2 QA improvements across formatters, ServiceOrders, Subscribers, Navbar, Map, ImageDropzone, Login, and DynamicApiTable
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  formatLocalDateIso,
  computeDurationMinutes,
  formatDurationFromTimestamps
} from '../src/utils/formatters.js'
import { deduplicateRadiusUserRows } from '../src/utils/radiusUserNormalizer.js'
import { mapSubscriberToServiceOrderDraft } from '../src/utils/subscriberServiceOrder.js'
import {
  sanitizeServiceOrderCreatePayload,
  buildServiceOrderMultipartFormData
} from '../src/services/serviceOrders.js'
import { MONITORED_ENDPOINTS } from '../src/models/monitoredEndpoints.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const read = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')

describe('Date Localization & Duration Helpers', () => {
  test('formatLocalDateIso keeps local calendar date without shifting backward to UTC', () => {
    const localMidnight = new Date(2026, 11, 2, 0, 0, 0)
    assert.equal(formatLocalDateIso(localMidnight), '2026-12-02T00:00:00')
    assert.equal(formatLocalDateIso('2026-12-02'), '2026-12-02T00:00:00')
    assert.equal(formatLocalDateIso('0001-01-01T00:00:00'), null)
    assert.equal(formatLocalDateIso(''), null)
    assert.equal(formatLocalDateIso(null), null)
  })

  test('computeDurationMinutes and formatDurationFromTimestamps compute readable durations', () => {
    assert.equal(computeDurationMinutes('2026-12-02T09:00:00', '2026-12-02T09:45:00'), 45)
    assert.equal(computeDurationMinutes('2026-12-02T09:00:00', '2026-12-02T09:00:25'), 0)
    assert.equal(computeDurationMinutes('2026-12-02T10:00:00', '2026-12-02T09:00:00'), null)
    assert.equal(formatDurationFromTimestamps('2026-12-02T09:00:00', '2026-12-02T09:00:25'), '< 1 min')
    assert.equal(formatDurationFromTimestamps('2026-12-02T09:00:00', '2026-12-02T09:45:00'), '45 mins')
    assert.equal(formatDurationFromTimestamps('2026-12-02T09:00:00', '2026-12-02T10:15:00'), '1h 15m')
    assert.equal(formatDurationFromTimestamps('2026-12-02T09:00:00', '2026-12-02T11:00:00'), '2h')
  })

  test('ServiceOrder Date objects serialize using local calendar dates except audit timestamps', () => {
    const localDate = new Date(2026, 11, 2, 0, 0, 0)
    const auditDate = new Date('2026-12-02T02:30:00.000Z')
    const sanitized = sanitizeServiceOrderCreatePayload({
      assignedDate: localDate,
      dateInstalled: localDate,
      createdDate: auditDate
    })
    assert.equal(sanitized.assignedDate, '2026-12-02T00:00:00')
    assert.equal(sanitized.dateInstalled, '2026-12-02T00:00:00')
    assert.equal(sanitized.createdDate, '2026-12-02T02:30:00.000Z')

    const form = buildServiceOrderMultipartFormData({
      payload: {
        assignedDate: localDate,
        modifiedDate: auditDate
      },
      getFieldType: (k) => (k === 'assignedDate' ? 'date' : 'text')
    })
    assert.equal(form.get('assignedDate'), '2026-12-02T00:00:00')
    assert.equal(form.get('modifiedDate'), '2026-12-02T02:30:00.000Z')
  })
})

describe('Subscribers Deduplication & Service Order Draft Normalization', () => {
  test('deduplicateRadiusUserRows merges duplicate subscriber records keeping the richer row', () => {
    const rows = [
      { id: 10, accountNo: '202309172', username: 'user2', fullName: '', plan: '' },
      { id: 11, accountNo: '202309172', username: 'user2', fullName: 'Testacc Two', plan: 'Switch 100Mbps' },
      { id: 12, accountNo: '202309173', username: 'user3', fullName: 'Ana Reyes', plan: 'Switch 50Mbps' }
    ]
    const deduped = deduplicateRadiusUserRows(rows)
    assert.equal(deduped.length, 2)
    assert.equal(deduped[0].id, 11)
    assert.equal(deduped[0].fullName, 'Testacc Two')
    assert.equal(deduped[1].accountNo, '202309173')
  })

  test('mapSubscriberToServiceOrderDraft restores leading 0 on 10-digit PH mobiles and falls back to *Id keys', () => {
    const draft = mapSubscriberToServiceOrderDraft({
      accountNo: '202309172',
      fullName: 'Juan Dela Cruz',
      contactNumber: '9171234567',
      lcpId: 'LCP-01',
      nap_id: 'NAP-09',
      portId: 'P3',
      vlan_id: '101'
    })
    assert.equal(draft.contactNumber, '09171234567')
    assert.equal(draft.lcp, 'LCP-01')
    assert.equal(draft.nap, 'NAP-09')
    assert.equal(draft.port, 'P3')
    assert.equal(draft.vlan, '101')
  })
})

describe('Admin UI & Wiring Safeguards', () => {
  test('RadiusSession telemetry endpoint is marked optional in MONITORED_ENDPOINTS and Navbar ignores optional failures for apiDegraded', () => {
    const radiusSession = MONITORED_ENDPOINTS.find((e) => e.path === '/RadiusSession')
    assert.ok(radiusSession, 'Expected /RadiusSession entry')
    assert.equal(radiusSession.optional, true)

    const navbarSrc = read('src/components/Navbar.vue')
    assert.ok(navbarSrc.includes('notifications.value.some(n => !n.optional)'))
    assert.ok(navbarSrc.includes('padding-right: 5rem !important'))
  })

  test('DashboardMapCard filters map bounds to PH bounding box with fallback center', () => {
    const mapSrc = stripBlockComments(read('src/components/DashboardMapCard.vue'))
    assert.ok(mapSrc.includes('s.lat >= 4 && s.lat <= 22 && s.lng >= 115 && s.lng <= 128'))
    assert.ok(mapSrc.includes('map.setView(FALLBACK_CENTER, 13)'))
  })

  test('StatCard allows title wrapping, ImageDropzone shows empty state when disabled, and Login adds ARIA labels', () => {
    const statSrc = stripHtmlComments(read('src/components/StatCard.vue'))
    assert.equal(statSrc.includes('text-truncate" :title="title"'), false)
    assert.ok(statSrc.includes('stat-card-title'))

    const dzSrc = stripHtmlComments(read('src/components/ImageDropzone.vue'))
    assert.ok(dzSrc.includes('No image attached'))
    assert.ok(dzSrc.includes('!hasStoredImage && !disabled'))

    const loginSrc = stripHtmlComments(read('src/views/Login.vue'))
    assert.ok(loginSrc.includes("aria-label': 'Show password'"))
    assert.ok(loginSrc.includes("aria-label': 'Hide password'"))
  })

  test('DynamicApiTable wires local date formatting, billing provisioning, Create JO optional dispatch, and select caret fix', () => {
    const tableSrc = read('src/components/DynamicApiTable.vue')
    const activeTpl = stripHtmlComments(tableSrc.slice(0, tableSrc.indexOf('<script')))
    const activeScript = stripBlockComments(tableSrc.slice(tableSrc.indexOf('<script')))

    assert.ok(activeTpl.includes('overflow-x: hidden;'))
    assert.ok(activeTpl.includes('Provision Billing Account'))
    assert.ok(activeTpl.includes('create-jo-assigned-email'))
    assert.ok(activeTpl.includes('create-jo-target-date'))
    assert.ok(activeTpl.includes('gap-1 py-0.5'))
    assert.ok(activeScript.includes('deduplicateRadiusUserRows'))
    assert.ok(activeScript.includes('formatLocalDateIso'))
    assert.ok(activeScript.includes('provisionBillingFromJobOrder'))
    assert.ok(activeScript.includes('BillingDetailService.createBillingDetail'))
    assert.ok(tableSrc.includes('appearance: none !important;'))
  })
})
