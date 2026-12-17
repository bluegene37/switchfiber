import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  buildTechMarkerHtml,
  decodeEncodedPolyline,
  formatBatteryLevel,
  formatDistanceKm,
  formatSpeedKmh,
  formatStaleAge,
  getGpsStatusMeta,
  getTechInitials,
  getTodayManilaDate
} from '../src/utils/gpsHelpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('gpsHelpers polyline decoding, formatting & marker safety', () => {
  test('decodeEncodedPolyline decodes Google Encoded Polyline format accurately', () => {
    const vector = '_p~iF~ps|U_ulLnnqC_mqNvxq`@'
    const decoded = decodeEncodedPolyline(vector)
    assert.equal(decoded.length, 3)
    const expected = [
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453]
    ]
    decoded.forEach(([lat, lng], idx) => {
      assert.ok(Math.abs(lat - expected[idx][0]) < 1e-5, `lat mismatch at ${idx}: ${lat}`)
      assert.ok(Math.abs(lng - expected[idx][1]) < 1e-5, `lng mismatch at ${idx}: ${lng}`)
    })

    assert.deepEqual(decodeEncodedPolyline(''), [])
    assert.deepEqual(decodeEncodedPolyline(null), [])
  })

  test('getGpsStatusMeta and formatting helpers handle valid and edge values', () => {
    const moving = getGpsStatusMeta('MOVING', false)
    assert.equal(moving.label, 'Moving')
    assert.equal(moving.ringColor, '#ffffff')

    const mocked = getGpsStatusMeta('ON_SITE', true)
    assert.equal(mocked.label, 'On Site')
    assert.equal(mocked.isMocked, true)
    assert.equal(mocked.ringColor, '#dc2626')

    assert.equal(formatDistanceKm(12.345), '12.3 km')
    assert.equal(formatDistanceKm(null), '0.0 km')
    assert.equal(formatSpeedKmh(28.6), '29 km/h')
    assert.equal(formatBatteryLevel(104), '100%')
    assert.equal(formatBatteryLevel(null), '-')
    assert.equal(formatStaleAge(45), '45s ago')
    assert.equal(formatStaleAge(125), '2m ago')
    assert.equal(formatStaleAge(7260), '2h 1m ago')
    assert.match(getTodayManilaDate(), /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(getTechInitials('Juan Dela Cruz'), 'JC')
  })

  test('buildTechMarkerHtml escapes XSS-sensitive technician names', () => {
    const html = buildTechMarkerHtml({
      fullName: '<img src=x onerror=alert(1)>',
      connectionStatus: 'MOVING',
      isMocked: true
    })
    assert.ok(!html.includes('<img'))
    assert.ok(html.includes('sfa-gps-marker-pulse'))
    assert.ok(html.includes('sfa-gps-mock-dot'))
  })
})

describe('GPS Tracking service & GpsTrackingView wiring', () => {
  test('GpsService exposes live, route, summary, and policy endpoints', () => {
    const svcSrc = readRepo('src/services/gps.js')
    assert.ok(svcSrc.includes("'/v2/gps'"))
    assert.ok(svcSrc.includes('/live'))
    assert.ok(svcSrc.includes('/routes/'))
    assert.ok(svcSrc.includes('/summary'))
    assert.ok(svcSrc.includes('/config'))
    assert.ok(svcSrc.includes('X-Settings-Token'))
  })

  test('GpsTrackingView wires Leaflet live fleet map, route replay, and GPS policy editing', () => {
    const viewSrc = readRepo('src/views/GpsTrackingView.vue')
    assert.ok(viewSrc.includes('GpsService'))
    assert.ok(viewSrc.includes("from 'leaflet'"))
    assert.ok(viewSrc.includes('Live Fleet'))
    assert.ok(viewSrc.includes('Route Replay'))
    assert.ok(viewSrc.includes('GpsService.updateConfig'))
  })
})
