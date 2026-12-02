// Gene - Dec, 2, 2026: Release version & build metadata helpers shared across Vite builds, UI surfaces, and tests
import { getAppEnvironment } from './appEnvironment.js'

const DEFAULT_VERSION = '1.0.0'

/**
 * Normalize a version string or tag (e.g. "refs/tags/v1.2.3", "v1.2.3", "1.2.3")
 * into `{ version, versionTag }`.
 * @param {unknown} raw
 * @returns {{ version: string, versionTag: string }}
 */
export function normalizeVersionTag(raw) {
  let cleaned = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : ''
  cleaned = cleaned.replace(/^refs\/tags\//i, '').replace(/^v/i, '').trim()
  const version = cleaned || DEFAULT_VERSION
  return {
    version,
    versionTag: `v${version}`
  }
}

/**
 * Normalize a commit SHA into a 7-character lowercase short hash, or '' when invalid/absent.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeShortCommit(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return ''
  const cleaned = String(raw).trim().toLowerCase()
  if (!/^[0-9a-f]{7,40}$/.test(cleaned)) return ''
  return cleaned.slice(0, 7)
}

/**
 * Format an ISO build timestamp into a compact human-readable string.
 * @param {unknown} iso
 * @returns {string}
 */
export function formatBuildTimestamp(iso) {
  if (!iso || typeof iso !== 'string') return ''
  const trimmed = iso.trim()
  if (!trimmed) return ''
  const d = new Date(trimmed)
  if (Number.isNaN(d.getTime())) return ''
  try {
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    })
  } catch {
    return trimmed
  }
}

/**
 * Resolve normalized application version, environment, and build badge metadata.
 * @param {{ version?: unknown, commit?: unknown, buildNumber?: unknown, buildTime?: unknown, envInfo?: Object }} [options]
 */
export function resolveAppVersionInfo({
  version: rawVersion,
  commit: rawCommit,
  buildNumber: rawBuildNumber,
  buildTime: rawBuildTime,
  envInfo
} = {}) {
  const { version, versionTag } = normalizeVersionTag(rawVersion)
  const resolvedEnvInfo = envInfo && typeof envInfo === 'object' ? envInfo : getAppEnvironment()
  const env = String(resolvedEnvInfo?.env || 'production').trim().toLowerCase() || 'production'
  const isNonProduction = Boolean(resolvedEnvInfo?.isNonProduction)

  const commit = normalizeShortCommit(rawCommit)
  const buildNumber =
    rawBuildNumber !== undefined && rawBuildNumber !== null ? String(rawBuildNumber).trim() : ''
  const buildTime = typeof rawBuildTime === 'string' ? rawBuildTime.trim() : ''
  const buildTimeFormatted = formatBuildTimestamp(buildTime)

  const displayVersion = isNonProduction && env ? `${versionTag}-${env}` : versionTag
  const fullDisplayVersion = `${versionTag}-${env}`
  const buildBadge = [buildNumber ? `#${buildNumber}` : '', commit].filter(Boolean).join(' • ')
  const tooltip = [
    fullDisplayVersion,
    buildBadge,
    buildTimeFormatted ? `Built ${buildTimeFormatted}` : ''
  ]
    .filter(Boolean)
    .join(' • ')

  return {
    version,
    versionTag,
    env,
    isNonProduction,
    commit,
    buildNumber,
    buildTime,
    buildTimeFormatted,
    displayVersion,
    fullDisplayVersion,
    buildBadge,
    tooltip
  }
}

/**
 * Read compile-time Vite build metadata (with import.meta.env fallback) safely in browser and Node tests.
 */
export function getAppVersionInfo() {
  const envObj = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}
  const version =
    (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '') || envObj.VITE_APP_VERSION || ''
  const commit =
    (typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '') || envObj.VITE_APP_COMMIT || ''
  const buildNumber =
    (typeof __APP_BUILD_NUMBER__ !== 'undefined' ? __APP_BUILD_NUMBER__ : '') ||
    envObj.VITE_BUILD_NUMBER ||
    ''
  const buildTime =
    (typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '') ||
    envObj.VITE_BUILD_TIME ||
    ''

  return resolveAppVersionInfo({ version, commit, buildNumber, buildTime })
}
