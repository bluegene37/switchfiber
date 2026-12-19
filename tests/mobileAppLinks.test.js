// Gene - Dec, 19, 2026: unit and wiring tests for mobile app links, QR SVG generation, compact hero layout, and Settings toggle
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  IOS_APP_STORE_URL,
  ANDROID_CLOSED_TESTING_URL,
  SWITCHFIBER_MOBILE_APPS,
  LANDING_WIDGET_PREFS_KEY,
  buildQrSvgModel,
  getMobileAppsWithQr,
  readShowMobileAppsPref,
  writeShowMobileAppsPref
} from '../src/utils/mobileAppLinks.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const componentPath = path.resolve(__dirname, '../src/components/MobileAppsCard.vue')
const landingPath = path.resolve(__dirname, '../src/views/Landing.vue')
const settingsPath = path.resolve(__dirname, '../src/views/Settings.vue')

const createMemoryStorage = (initial = {}) => {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => { map.set(key, String(val)) }
  }
}

describe('Switch Fiber Tech mobile app links and QR helper', () => {
  test('exports expected iOS App Store and Android Closed Testing URLs', () => {
    assert.equal(IOS_APP_STORE_URL, 'https://apps.apple.com/ph/app/switch-fiber-tech/id6820303227')
    assert.equal(ANDROID_CLOSED_TESTING_URL, 'https://play.google.com/apps/testing/dev.genexis.swithfibertech')
  })

  test('defines iOS as live and Android as Closed Testing requiring email approval', () => {
    assert.equal(SWITCHFIBER_MOBILE_APPS.length, 2)
    const ios = SWITCHFIBER_MOBILE_APPS.find(app => app.key === 'ios')
    const android = SWITCHFIBER_MOBILE_APPS.find(app => app.key === 'android')

    assert.ok(ios, 'ios entry must exist')
    assert.equal(ios.url, IOS_APP_STORE_URL)
    assert.equal(ios.statusLabel, 'Live on App Store')
    assert.equal(ios.requiresEmailApproval, false)

    assert.ok(android, 'android entry must exist')
    assert.equal(android.url, ANDROID_CLOSED_TESTING_URL)
    assert.equal(android.statusLabel, 'Closed Testing')
    assert.equal(android.requiresEmailApproval, true)
    assert.match(android.requirementNote, /Google Play/i)
    assert.match(android.requirementNote, /email/i)
  })

  test('buildQrSvgModel returns null for empty input and valid SVG paths for both URLs', () => {
    assert.equal(buildQrSvgModel(''), null)
    assert.equal(buildQrSvgModel('   '), null)

    for (const url of [IOS_APP_STORE_URL, ANDROID_CLOSED_TESTING_URL]) {
      const model = buildQrSvgModel(url)
      assert.ok(model, `QR model must be created for ${url}`)
      assert.equal(model.text, url)
      assert.ok(model.size >= 21, `expected QR size >= 21, got ${model.size}`)
      assert.equal(model.margin, 4)
      assert.equal(model.viewBox, `0 0 ${model.size + 8} ${model.size + 8}`)
      assert.ok(model.moduleCount > 0, 'QR code must have dark modules')
      assert.ok(model.path.startsWith('M4 4'), 'top-left finder corner must start at M4 4')
    }
  })

  test('getMobileAppsWithQr attaches distinct non-empty QR paths to both apps', () => {
    const apps = getMobileAppsWithQr()
    assert.equal(apps.length, 2)
    const ios = apps.find(app => app.key === 'ios')
    const android = apps.find(app => app.key === 'android')
    assert.ok(ios?.qr?.path?.length > 0)
    assert.ok(android?.qr?.path?.length > 0)
    assert.notEqual(ios.qr.path, android.qr.path)
  })

  test('readShowMobileAppsPref and writeShowMobileAppsPref persist safely and preserve sibling prefs', () => {
    assert.equal(LANDING_WIDGET_PREFS_KEY, 'sf_landing_widget_prefs')
    assert.equal(readShowMobileAppsPref(null), true)
    assert.equal(readShowMobileAppsPref(createMemoryStorage()), true)
    assert.equal(readShowMobileAppsPref(createMemoryStorage({ [LANDING_WIDGET_PREFS_KEY]: '{invalid' })), true)

    const storage = createMemoryStorage({
      [LANDING_WIDGET_PREFS_KEY]: JSON.stringify({ showVerse: false, showQuote: true })
    })
    assert.equal(readShowMobileAppsPref(storage), true)

    assert.equal(writeShowMobileAppsPref(false, storage), false)
    assert.equal(readShowMobileAppsPref(storage), false)
    assert.deepEqual(JSON.parse(storage.getItem(LANDING_WIDGET_PREFS_KEY)), {
      showVerse: false,
      showQuote: true,
      showMobileApps: false
    })

    assert.equal(writeShowMobileAppsPref(true, storage), true)
    assert.equal(readShowMobileAppsPref(storage), true)
  })

  test('MobileAppsCard supports compact mode with safe white SVG QR codes and is mounted inside Landing hero and toggled in Settings', () => {
    const componentSource = fs.readFileSync(componentPath, 'utf8')
    const landingSource = fs.readFileSync(landingPath, 'utf8')
    const settingsSource = fs.readFileSync(settingsPath, 'utf8')

    assert.ok(!componentSource.includes('v-html'), 'must not use v-html')
    assert.ok(!/qrserver|chart\.googleapis/i.test(componentSource), 'must not call external QR image APIs')
    assert.ok(componentSource.includes('#ffffff'), 'must keep a pure white quiet-zone background')
    assert.ok(componentSource.includes('getMobileAppsWithQr'), 'must use shared mobileAppLinks helper')
    assert.ok(componentSource.includes('compact'), 'MobileAppsCard must support compact prop')
    assert.ok(componentSource.includes('sfa-tracker-mobile-apps-compact'), 'MobileAppsCard must render compact branch')

    assert.ok(
      landingSource.includes("import MobileAppsCard from '../components/MobileAppsCard.vue'"),
      'Landing.vue must import MobileAppsCard'
    )
    assert.ok(
      landingSource.includes('<MobileAppsCard v-if="widgetPrefs.showMobileApps" compact />'),
      'Landing.vue must render compact MobileAppsCard gated by widgetPrefs.showMobileApps'
    )
    assert.ok(
      landingSource.includes('sfa-tracker-hero-btn-compact'),
      'Landing.vue must shrink hero buttons when MobileAppsCard is visible'
    )

    const heroIdx = landingSource.indexOf('sfa-tracker-landing-hero')
    const compactCardIdx = landingSource.indexOf('<MobileAppsCard v-if="widgetPrefs.showMobileApps" compact />')
    const heroActionsIdx = landingSource.indexOf('sfa-tracker-hero-actions')
    const healthIdx = landingSource.indexOf('<DataHealthCard')
    assert.ok(
      heroIdx > 0 && compactCardIdx > heroIdx && compactCardIdx < heroActionsIdx && heroActionsIdx < healthIdx,
      'Compact MobileAppsCard must sit inside Welcome hero before Account Settings / Refresh Data and before DataHealthCard'
    )

    assert.ok(
      settingsSource.includes('readShowMobileAppsPref') && settingsSource.includes('writeShowMobileAppsPref'),
      'Settings.vue must use shared mobile app visibility preference helpers'
    )
    assert.ok(
      settingsSource.includes('sfa-tracker-settings-mobile-apps-toggle'),
      'Settings.vue must render the Home Welcome Banner Mobile App QR toggle'
    )
  })
})
