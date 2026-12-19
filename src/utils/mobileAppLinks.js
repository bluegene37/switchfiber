// Gene - Dec, 19, 2026: mobile app store links and local SVG QR matrix helper
import QRCode from 'qrcode'

const createQr = QRCode?.create || QRCode?.default?.create

export const IOS_APP_STORE_URL = 'https://apps.apple.com/ph/app/switch-fiber-tech/id6820303227'
export const ANDROID_CLOSED_TESTING_URL = 'https://play.google.com/apps/testing/dev.genexis.swithfibertech'

export const SWITCHFIBER_MOBILE_APPS = Object.freeze([
  Object.freeze({
    key: 'ios',
    platform: 'iOS',
    storeName: 'Apple App Store',
    appName: 'Switch Fiber Tech',
    bundleId: 'dev.genexis.swithfibertech',
    appStoreId: '6820303227',
    url: IOS_APP_STORE_URL,
    statusLabel: 'Live on App Store',
    statusTone: 'success',
    icon: 'pi-apple',
    actionLabel: 'Open App Store',
    description: 'Scan the QR code with an iPhone or iPad camera to install Switch Fiber Tech from the Philippines App Store.',
    requiresEmailApproval: false,
    requirementTitle: '',
    requirementNote: ''
  }),
  Object.freeze({
    key: 'android',
    platform: 'Android',
    storeName: 'Google Play',
    appName: 'Switch Fiber Tech',
    packageId: 'dev.genexis.swithfibertech',
    url: ANDROID_CLOSED_TESTING_URL,
    statusLabel: 'Closed Testing',
    statusTone: 'warning',
    icon: 'pi-android',
    actionLabel: 'Open Testing Opt-In',
    description: 'Scan the QR code or open the link on your Android phone after your Google Play email has been approved.',
    requiresEmailApproval: true,
    requirementTitle: 'Email approval required before install',
    requirementNote: 'Android is still in Google Play Closed Testing. Share your Google Play (Gmail) email with an admin so they can add you to the tester list before opening this link.'
  })
])

export function buildQrSvgModel(text, { margin = 4, errorCorrectionLevel = 'M' } = {}) {
  const normalizedText = String(text ?? '').trim()
  if (!normalizedText) return null
  if (typeof createQr !== 'function') {
    throw new Error('QRCode.create is not available.')
  }

  const safeMargin = Math.max(0, Number.isFinite(Number(margin)) ? Math.floor(Number(margin)) : 4)
  const qr = createQr(normalizedText, { errorCorrectionLevel })
  const size = qr.modules.size
  const isDark = (row, col) => Boolean(
    typeof qr.modules.get === 'function'
      ? qr.modules.get(row, col)
      : qr.modules.data[row * size + col]
  )

  let path = ''
  let moduleCount = 0

  for (let row = 0; row < size; row++) {
    let col = 0
    while (col < size) {
      if (!isDark(row, col)) {
        col++
        continue
      }
      const runStart = col
      while (col < size && isDark(row, col)) {
        col++
        moduleCount++
      }
      const runLength = col - runStart
      path += `M${runStart + safeMargin} ${row + safeMargin}h${runLength}v1h-${runLength}z`
    }
  }

  const viewBoxSize = size + safeMargin * 2
  return {
    text: normalizedText,
    size,
    margin: safeMargin,
    viewBoxSize,
    viewBox: `0 0 ${viewBoxSize} ${viewBoxSize}`,
    path,
    moduleCount
  }
}

export function getMobileAppsWithQr(apps = SWITCHFIBER_MOBILE_APPS, options = {}) {
  return apps.map(app => ({
    ...app,
    qr: buildQrSvgModel(app.url, options)
  }))
}

// Gene - Dec, 19, 2026: shared localStorage helpers for showing/hiding the Home mobile app QR widget
export const LANDING_WIDGET_PREFS_KEY = 'sf_landing_widget_prefs'

function readLandingWidgetPrefsObject(storage) {
  if (!storage || typeof storage.getItem !== 'function') return {}
  try {
    const raw = storage.getItem(LANDING_WIDGET_PREFS_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export function readShowMobileAppsPref(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const prefs = readLandingWidgetPrefsObject(storage)
  return prefs.showMobileApps !== false
}

export function writeShowMobileAppsPref(visible, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const nextVisible = Boolean(visible)
  if (!storage || typeof storage.setItem !== 'function') return nextVisible
  try {
    const existing = readLandingWidgetPrefsObject(storage)
    storage.setItem(
      LANDING_WIDGET_PREFS_KEY,
      JSON.stringify({ ...existing, showMobileApps: nextVisible })
    )
  } catch {
    // Ignore storage quota or private mode failures
  }
  return nextVisible
}
