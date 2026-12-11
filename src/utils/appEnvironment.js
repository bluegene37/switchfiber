// Gene - Nov, 29, 2026: Environment detection and title formatting helpers for staging/non-production UI guardrails

export const NON_PRODUCTION_ENVS = new Set(['staging', 'uat', 'qa', 'preview'])

/**
 * Normalize an explicit environment string (trim + lowercase).
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeAppEnv(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

/**
 * Detect whether a hostname represents a staging deployment host.
 * @param {unknown} hostname
 * @returns {boolean}
 */
export function isStagingHostname(hostname) {
  if (typeof hostname !== 'string') return false
  const host = hostname.trim().toLowerCase()
  if (!host) return false
  return /(^|\.)staging[.-]|-staging(\.|$)/i.test(host)
}

/**
 * Resolve normalized environment metadata from explicit env flag and hostname.
 * @param {{ explicitEnv?: unknown, hostname?: unknown }} [options]
 * @returns {{ env: string, label: string, isStaging: boolean, isNonProduction: boolean, isProduction: boolean }}
 */
export function resolveAppEnvironment({ explicitEnv, hostname } = {}) {
  const explicit = normalizeAppEnv(explicitEnv)

  if (isStagingHostname(hostname)) {
    const env = NON_PRODUCTION_ENVS.has(explicit) ? explicit : 'staging'
    return {
      env,
      label: env.toUpperCase(),
      isStaging: !NON_PRODUCTION_ENVS.has(explicit) || explicit === 'staging',
      isNonProduction: true,
      isProduction: false
    }
  }

  if (NON_PRODUCTION_ENVS.has(explicit)) {
    return {
      env: explicit,
      label: explicit.toUpperCase(),
      isStaging: explicit === 'staging',
      isNonProduction: true,
      isProduction: false
    }
  }

  return {
    env: 'production',
    label: '',
    isStaging: false,
    isNonProduction: false,
    isProduction: true
  }
}

/**
 * Resolve current browser/build app environment safely across browser and Node test contexts.
 * @returns {{ env: string, label: string, isStaging: boolean, isNonProduction: boolean, isProduction: boolean }}
 */
export function getAppEnvironment() {
  const explicitEnv =
    typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_APP_ENV : ''
  const hostname =
    typeof window !== 'undefined' && window.location ? window.location.hostname : ''
  return resolveAppEnvironment({ explicitEnv, hostname })
}

/**
 * Prefix a browser document title with [ENV] on non-production environments without double-prefixing.
 * @param {string} baseTitle
 * @param {{ label?: string, isNonProduction?: boolean }} [envInfo]
 * @returns {string}
 */
export function formatEnvironmentTitle(baseTitle, envInfo = getAppEnvironment()) {
  if (!baseTitle || !envInfo?.isNonProduction || !envInfo?.label) {
    return baseTitle
  }
  const title = String(baseTitle)
  const prefix = `[${envInfo.label}] `
  if (title.startsWith(prefix)) {
    return title
  }
  return `${prefix}${title}`
}

// Gene - Dec, 11, 2026: quick-switch URL helpers and admin role gate for Live and Staging
export const DEFAULT_LIVE_APP_URL = 'https://admin.switchfiber.ph'
export const DEFAULT_STAGING_APP_URL = 'https://staging-admin.switchfiber.ph'

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1'])
const AUTH_AND_ERROR_ROUTES = new Set(['/', '/login', '/not-found', '/404'])
const ENV_SWITCH_ADMIN_KEYS = new Set([
  'superadmin',
  'superadministrator',
  'supersadmin',
  'developer',
  'admin',
  'administrator',
  'sysadmin',
  'systemadministrator',
  'sa1',
  'sa',
  'dev1',
  'dev'
])

function stripPortAndBrackets(rawHost) {
  const s = typeof rawHost === 'string' ? rawHost.trim().toLowerCase() : ''
  if (!s) return ''
  if (s.startsWith('[')) {
    const closeIdx = s.indexOf(']')
    return closeIdx > 0 ? s.slice(1, closeIdx) : s
  }
  const parts = s.split(':')
  return parts.length === 2 ? parts[0] : s
}

/**
 * Check if a hostname belongs to a local development machine.
 * @param {unknown} hostname
 * @returns {boolean}
 */
export function isLocalHostname(hostname) {
  const host = stripPortAndBrackets(hostname)
  if (!host) return false
  return LOCAL_HOSTNAMES.has(host) || host.endsWith('.local')
}

/**
 * Validate and normalize an HTTP/HTTPS environment base URL without credentials, query, or hash.
 * @param {unknown} rawUrl
 * @returns {{ url: string, origin: string, host: string }}
 */
export function sanitizeEnvironmentUrl(rawUrl) {
  const empty = { url: '', origin: '', host: '' }
  if (typeof rawUrl !== 'string') return empty
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('/')) return empty

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return empty
    const origin = `${parsed.protocol}//${parsed.host}`
    const cleanPath = String(parsed.pathname || '').replace(/\/+$/, '')
    const url = cleanPath && cleanPath !== '/' ? `${origin}${cleanPath}` : origin
    return {
      url,
      origin,
      host: parsed.host
    }
  } catch {
    return empty
  }
}

/**
 * Build a safe destination URL on the target environment while preserving non-auth page paths.
 * @param {unknown} baseUrl
 * @param {unknown} [routePath]
 * @returns {string}
 */
export function buildEnvironmentSwitchUrl(baseUrl, routePath = '') {
  const base = sanitizeEnvironmentUrl(baseUrl)
  if (!base.url) return ''

  const rawPath = typeof routePath === 'string' ? routePath.split(/[?#]/, 1)[0].trim() : ''
  if (!rawPath) return base.url

  const collapsed = `/${rawPath.replace(/^\/+/, '').replace(/\/{2,}/g, '/')}`.replace(/\/+$/, '') || '/'
  if (AUTH_AND_ERROR_ROUTES.has(collapsed.toLowerCase())) {
    return base.url
  }

  return `${base.url}${collapsed}`
}

/**
 * Strict role check for admin/developer users allowed to see Live/Staging quick-switch links.
 * @param {unknown} input
 * @returns {boolean}
 */
export function isEnvironmentSwitchAdminRole(input) {
  if (!input) return false

  const candidates = []
  if (typeof input === 'object') {
    for (const key of ['shortCode', 'ShortCode', 'code', 'Code', 'role', 'accessLevelName', 'name', 'Name']) {
      if (input[key]) candidates.push(String(input[key]))
    }
  } else {
    candidates.push(String(input))
  }

  for (const raw of candidates) {
    const str = raw.trim()
    if (!str) continue

    const trailingTag = str.match(/[\(\[\{<]\s*([A-Za-z0-9_.-]+)\s*[\)\]\}>]\s*$/)
    if (trailingTag) {
      const codeNorm = trailingTag[1].toLowerCase().replace(/[^a-z0-9]/g, '')
      if (ENV_SWITCH_ADMIN_KEYS.has(codeNorm)) return true
    }

    const stripped = str
      .replace(/^[\(\[\{<]\s*[A-Za-z0-9_.-]+\s*[\)\]\}>]\s*[-:|]?\s*/, '')
      .replace(/\s*[\(\[\{<]\s*[A-Za-z0-9_.-]+\s*[\)\]\}>]\s*$/, '')
      .trim()

    const normStripped = stripped.toLowerCase().replace(/[^a-z0-9]/g, '')
    const normFull = str.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (ENV_SWITCH_ADMIN_KEYS.has(normStripped) || ENV_SWITCH_ADMIN_KEYS.has(normFull)) {
      return true
    }
  }

  return false
}

function findEnabledConfigUrl(appConfigs, keys = []) {
  if (!Array.isArray(appConfigs) || !Array.isArray(keys) || keys.length === 0) return ''
  const normKey = (val) => String(val || '').trim().toUpperCase().replace(/[\s-]+/g, '_')

  for (const rawKey of keys) {
    const target = normKey(rawKey)
    if (!target) continue
    const match = appConfigs.find((row) => {
      if (!row || row.isEnable === false) return false
      return normKey(row.name) === target || normKey(row.code) === target
    })
    if (match && match.value !== undefined && match.value !== null) {
      const sanitized = sanitizeEnvironmentUrl(String(match.value))
      if (sanitized.url) return sanitized.url
    }
  }

  return ''
}

function pickEnvironmentBaseUrl(candidates = [], fallbackUrl = '') {
  for (const raw of candidates) {
    const sanitized = sanitizeEnvironmentUrl(raw)
    if (sanitized.url) return sanitized
  }
  return sanitizeEnvironmentUrl(fallbackUrl)
}

/**
 * Compute current environment state, Live/Staging destinations, and counterpart switch targets.
 * @param {object} [options]
 */
export function resolveEnvironmentSwitchState({
  explicitEnv,
  runtimeAppEnv,
  hostname,
  routePath = '',
  runtimeInfo = null,
  appConfigs = [],
  envVars = {}
} = {}) {
  const safeEnvVars = envVars && typeof envVars === 'object' ? envVars : {}

  const liveBase = pickEnvironmentBaseUrl(
    [
      runtimeInfo?.liveAppUrl,
      findEnabledConfigUrl(appConfigs, ['LIVE_APP_URL', 'PROD_APP_URL', 'PRODUCTION_URL']),
      safeEnvVars.VITE_LIVE_APP_URL,
      safeEnvVars.VITE_PRODUCTION_APP_URL
    ],
    DEFAULT_LIVE_APP_URL
  )

  const stagingBase = pickEnvironmentBaseUrl(
    [
      runtimeInfo?.stagingAppUrl,
      findEnabledConfigUrl(appConfigs, ['STAGING_APP_URL', 'STAGING_URL']),
      safeEnvVars.VITE_STAGING_APP_URL
    ],
    DEFAULT_STAGING_APP_URL
  )

  const effectiveExplicit = runtimeAppEnv || runtimeInfo?.appEnv || explicitEnv
  const envInfo = resolveAppEnvironment({ explicitEnv: effectiveExplicit, hostname })

  let currentKey = 'production'
  let currentLabel = 'Live (Prod)'
  let currentShortTag = 'LIVE'
  let currentBadgeTone = 'success'
  let isCurrentLive = true
  let isCurrentStaging = false
  let isCurrentLocal = false

  if (envInfo.isNonProduction) {
    currentKey = envInfo.env
    currentLabel = envInfo.env === 'staging' ? 'Staging' : envInfo.label
    currentShortTag = envInfo.label
    currentBadgeTone = 'warning'
    isCurrentLive = false
    isCurrentStaging = true
    isCurrentLocal = false
  } else if (isLocalHostname(hostname)) {
    currentKey = 'local'
    currentLabel = 'Local Dev'
    currentShortTag = 'LOCAL'
    currentBadgeTone = 'info'
    isCurrentLive = false
    isCurrentStaging = false
    isCurrentLocal = true
  }

  const liveEnv = {
    key: 'production',
    name: 'Live (Prod)',
    fullName: 'Live (Production)',
    shortLabel: 'Live',
    actionLabel: 'Open Live (Prod)',
    compactActionLabel: 'Open Live',
    description: 'Production admin console connected to live customer and billing data.',
    baseUrl: liveBase.url,
    host: liveBase.host,
    url: buildEnvironmentSwitchUrl(liveBase.url, routePath),
    isCurrent: isCurrentLive,
    tone: 'success',
    icon: 'pi-globe'
  }

  const stagingEnv = {
    key: 'staging',
    name: 'Staging',
    fullName: 'Staging',
    shortLabel: 'Staging',
    actionLabel: 'Open Staging',
    compactActionLabel: 'Open Staging',
    description: 'Isolated test environment for QA checks and pre-release verification.',
    baseUrl: stagingBase.url,
    host: stagingBase.host,
    url: buildEnvironmentSwitchUrl(stagingBase.url, routePath),
    isCurrent: isCurrentStaging,
    tone: 'warning',
    icon: 'pi-box'
  }

  let switchTargets = []
  if (isCurrentLive) {
    switchTargets = stagingEnv.url ? [stagingEnv] : []
  } else if (isCurrentStaging) {
    switchTargets = liveEnv.url ? [liveEnv] : []
  } else {
    switchTargets = [stagingEnv, liveEnv].filter((item) => Boolean(item.url))
  }

  return {
    currentKey,
    currentLabel,
    currentShortTag,
    currentBadgeTone,
    isCurrentLive,
    isCurrentStaging,
    isCurrentLocal,
    liveEnv,
    stagingEnv,
    environments: [liveEnv, stagingEnv],
    switchTargets,
    primaryTarget: switchTargets[0] || null
  }
}
