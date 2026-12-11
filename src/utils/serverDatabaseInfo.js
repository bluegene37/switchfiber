// Gene - Dec, 11, 2026: Helper utilities for Super-Admin server, environment, and database target diagnostics
import {
  NON_PRODUCTION_ENVS,
  isStagingHostname,
  normalizeAppEnv
} from './appEnvironment.js'

const DEFAULT_API_URL = 'https://api.switchfiber.ph'
const DB_URI_RE = /^(postgres(?:ql)?|mysql|mssql|sqlserver|mongodb(?:\+srv)?|mariadb|oracle|sqlite):\/\//i
const CONN_STR_MARKERS_RE = /(?:^|[;\s])(?:server|data\s*source|database|initial\s*catalog|password|pwd|user\s*id|uid|host|addr|address|network\s*address|secret|token|accountkey)\s*=/i
const CREDENTIAL_INLINE_RE = /(?:password|pwd|user\s*id|uid|secret|accountkey|access[_-]?key|token)\s*=|\/\/[^/\s:@]+:[^/\s@]+@/i

const SERVER_CONN_KEYS = new Set([
  'server',
  'data source',
  'host',
  'addr',
  'address',
  'network address'
])

const DATABASE_CONN_KEYS = new Set([
  'database',
  'initial catalog',
  'db',
  'catalog'
])

const ENV_DISPLAY_LABELS = {
  production: { label: 'Production', shortTag: 'PROD', severity: 'danger' },
  staging: { label: 'Staging', shortTag: 'STAGING', severity: 'warning' },
  uat: { label: 'UAT', shortTag: 'UAT', severity: 'warning' },
  qa: { label: 'QA', shortTag: 'QA', severity: 'warning' },
  preview: { label: 'Preview', shortTag: 'PREVIEW', severity: 'warning' },
  local: { label: 'Local', shortTag: 'LOCAL', severity: 'info' },
  development: { label: 'Development', shortTag: 'DEV', severity: 'info' }
}

const normalizeKey = (key) => String(key || '').trim().toUpperCase().replace(/[\s-]+/g, '_')

const createEmptyObservedMeta = () => ({
  databaseName: '',
  databaseServer: '',
  serverName: '',
  appEnv: '',
  proxyFailover: false,
  serverSoftware: '',
  lastObservedAt: ''
})

let observedApiMeta = createEmptyObservedMeta()
const observedMetaListeners = new Set()

/**
 * Strip credentials, path, query, and hash from an HTTP/HTTPS URL.
 */
export function sanitizeTargetOrigin(rawUrl) {
  const empty = { origin: '', host: '', hostname: '', port: '', protocol: '' }
  if (typeof rawUrl !== 'string') return empty
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('/')) return empty

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return empty
    const origin = `${parsed.protocol}//${parsed.host}`
    return {
      origin,
      host: parsed.host,
      hostname: parsed.hostname,
      port: parsed.port || '',
      protocol: parsed.protocol
    }
  } catch {
    return empty
  }
}

/**
 * Mask non-loopback IPv4 hosts (a.b.*.*) while leaving domains and loopback hosts intact.
 */
export function maskIpHost(host, { maskNonLoopbackIp = false } = {}) {
  const trimmed = typeof host === 'string' ? host.trim() : ''
  if (!trimmed) return ''
  if (!maskNonLoopbackIp) return trimmed

  const ipv4Match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d+))?$/)
  if (!ipv4Match) return trimmed

  const [, a, b, c, d, port] = ipv4Match
  const octets = [Number(a), Number(b), Number(c), Number(d)]
  if (octets.some((n) => n < 0 || n > 255)) return trimmed
  if (octets[0] === 127) return trimmed

  return `${a}.${b}.*.*${port ? `:${port}` : ''}`
}

/**
 * Extract only safe database name or host from raw text, DB URIs, or connection strings.
 */
export function sanitizeDatabaseField(rawValue, fieldType = 'name') {
  if (rawValue === null || rawValue === undefined) return ''
  const trimmed = String(rawValue).trim()
  if (!trimmed) return ''

  if (DB_URI_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      if (fieldType === 'server') {
        return String(parsed.host || '').trim().slice(0, 120)
      }
      const dbSegment = decodeURIComponent(String(parsed.pathname || '').replace(/^\/+/, '').split('/')[0] || '')
      if (!dbSegment || CREDENTIAL_INLINE_RE.test(dbSegment)) return ''
      return dbSegment.trim().slice(0, 120)
    } catch {
      return ''
    }
  }

  if ((trimmed.includes('=') && trimmed.includes(';')) || CONN_STR_MARKERS_RE.test(trimmed)) {
    const allowedKeys = fieldType === 'server' ? SERVER_CONN_KEYS : DATABASE_CONN_KEYS
    const parts = trimmed.split(';')
    for (const part of parts) {
      const eqIdx = part.indexOf('=')
      if (eqIdx <= 0) continue
      const key = part.slice(0, eqIdx).trim().toLowerCase().replace(/\s+/g, ' ')
      if (!allowedKeys.has(key)) continue
      const val = part.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '').trim()
      if (!val || CREDENTIAL_INLINE_RE.test(val)) return ''
      return val.slice(0, 120)
    }
    return ''
  }

  if (CREDENTIAL_INLINE_RE.test(trimmed)) return ''
  return trimmed.slice(0, 120)
}

const stripPortFromHost = (rawHost) => {
  const s = String(rawHost || '').trim().toLowerCase()
  if (!s) return ''
  if (s.startsWith('[')) {
    const closing = s.indexOf(']')
    return closing > 0 ? s.slice(1, closing) : s
  }
  const parts = s.split(':')
  return parts.length === 2 ? parts[0] : s
}

const isLoopbackHostname = (hostname) => {
  const h = stripPortFromHost(hostname)
  if (!h) return false
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local')
}

const detectEnvFromApiHost = (apiHost) => {
  const h = stripPortFromHost(apiHost)
  if (!h) return ''
  if (isLoopbackHostname(h)) return 'local'
  if (isStagingHostname(h)) return 'staging'
  const match = h.match(/(?:^|\.)(staging|uat|qa|preview|dev|development)(?:[.-]|$)|-(staging|uat|qa|preview|dev)(?:\.|$)/i)
  if (match) {
    const token = (match[1] || match[2] || '').toLowerCase()
    return token === 'dev' ? 'development' : token
  }
  return ''
}

/**
 * Determine target API environment, warning severity, and local-to-prod mismatch state.
 */
export function inferTargetEnvironment({
  runtimeAppEnv,
  explicitAppEnv,
  frontendHostname,
  apiHost,
  isDevMode = false
} = {}) {
  const normalizedRuntime = normalizeAppEnv(runtimeAppEnv)
  const normalizedExplicit = normalizeAppEnv(explicitAppEnv)
  const hostEnv = detectEnvFromApiHost(apiHost)
  const frontHostEnv = isStagingHostname(frontendHostname) ? 'staging' : ''
  const isLocalFrontend = Boolean(isDevMode) || isLoopbackHostname(frontendHostname)

  let environmentKey = 'production'

  if (hostEnv === 'local') {
    environmentKey = 'local'
  } else if (NON_PRODUCTION_ENVS.has(normalizedRuntime)) {
    environmentKey = normalizedRuntime
  } else if (NON_PRODUCTION_ENVS.has(normalizedExplicit)) {
    environmentKey = normalizedExplicit
  } else if (hostEnv) {
    environmentKey = hostEnv
  } else if (frontHostEnv) {
    environmentKey = frontHostEnv
  } else if (normalizedRuntime === 'dev' || normalizedRuntime === 'development') {
    environmentKey = 'development'
  } else if (normalizedExplicit === 'dev' || normalizedExplicit === 'development') {
    environmentKey = 'development'
  }

  const meta = ENV_DISPLAY_LABELS[environmentKey] || {
    label: environmentKey.toUpperCase(),
    shortTag: environmentKey.toUpperCase(),
    severity: 'warning'
  }

  const isProductionTarget = environmentKey === 'production'
  const isNonProduction = !isProductionTarget
  const isLocalFrontendToProdApi = Boolean(isLocalFrontend && isProductionTarget)

  return {
    environmentKey,
    environmentLabel: meta.label,
    shortEnvTag: meta.shortTag,
    badgeSeverity: meta.severity,
    isProductionTarget,
    isNonProduction,
    isLocalFrontend,
    isLocalFrontendToProdApi
  }
}

const readHeaderCaseInsensitive = (headers, headerName) => {
  if (!headers) return ''
  if (typeof headers.get === 'function') {
    const direct = headers.get(headerName)
    if (direct !== undefined && direct !== null) return String(direct)
  }
  if (typeof headers === 'object') {
    const targetLower = headerName.toLowerCase()
    for (const [k, v] of Object.entries(headers)) {
      if (String(k).toLowerCase() === targetLower && v !== undefined && v !== null) {
        return Array.isArray(v) ? String(v[0] ?? '') : String(v)
      }
    }
  }
  return ''
}

const notifyObservedListeners = () => {
  const snapshot = getObservedApiMeta()
  observedMetaListeners.forEach((listener) => {
    try {
      listener(snapshot)
    } catch {
      // Ignore subscriber errors
    }
  })
}

/**
 * Passively extract safe server/DB diagnostic headers from Axios responses.
 */
export function recordObservedApiHeaders(headers, _config) {
  if (!headers) return getObservedApiMeta()

  const nextDbName = sanitizeDatabaseField(
    readHeaderCaseInsensitive(headers, 'x-database-name') || readHeaderCaseInsensitive(headers, 'x-db-name'),
    'name'
  )
  const nextDbServer = sanitizeDatabaseField(
    readHeaderCaseInsensitive(headers, 'x-database-server') || readHeaderCaseInsensitive(headers, 'x-db-server'),
    'server'
  )
  const rawServerName =
    readHeaderCaseInsensitive(headers, 'x-server-name') || readHeaderCaseInsensitive(headers, 'x-api-server')
  const nextServerName = CREDENTIAL_INLINE_RE.test(rawServerName)
    ? ''
    : rawServerName.trim().slice(0, 120)
  const nextAppEnv = normalizeAppEnv(
    readHeaderCaseInsensitive(headers, 'x-app-env') || readHeaderCaseInsensitive(headers, 'x-environment')
  )
  const failoverRaw = readHeaderCaseInsensitive(headers, 'x-proxy-failover').trim().toLowerCase()
  const nextProxyFailover = failoverRaw === '1' || failoverRaw === 'true'
  const nextServerSoftware = readHeaderCaseInsensitive(headers, 'server').trim().slice(0, 80)

  const nextState = {
    databaseName: nextDbName || observedApiMeta.databaseName,
    databaseServer: nextDbServer || observedApiMeta.databaseServer,
    serverName: nextServerName || observedApiMeta.serverName,
    appEnv: nextAppEnv || observedApiMeta.appEnv,
    proxyFailover: failoverRaw ? nextProxyFailover : observedApiMeta.proxyFailover,
    serverSoftware: nextServerSoftware || observedApiMeta.serverSoftware
  }

  const changed =
    observedApiMeta.databaseName !== nextState.databaseName ||
    observedApiMeta.databaseServer !== nextState.databaseServer ||
    observedApiMeta.serverName !== nextState.serverName ||
    observedApiMeta.appEnv !== nextState.appEnv ||
    observedApiMeta.proxyFailover !== nextState.proxyFailover ||
    observedApiMeta.serverSoftware !== nextState.serverSoftware

  if (changed || !observedApiMeta.lastObservedAt) {
    observedApiMeta = {
      ...nextState,
      lastObservedAt: new Date().toISOString()
    }
    if (changed) {
      notifyObservedListeners()
    }
  }

  return getObservedApiMeta()
}

export function getObservedApiMeta() {
  return { ...observedApiMeta }
}

export function onObservedApiMetaChange(listener) {
  if (typeof listener !== 'function') return () => {}
  observedMetaListeners.add(listener)
  return () => {
    observedMetaListeners.delete(listener)
  }
}

export function resetObservedApiMeta() {
  observedApiMeta = createEmptyObservedMeta()
}

/**
 * Find first enabled non-empty value from /api/ApplicationConfiguration rows.
 */
export function findEnabledAppConfigValue(appConfigs, keys = []) {
  if (!Array.isArray(appConfigs) || !Array.isArray(keys) || keys.length === 0) return ''
  for (const rawKey of keys) {
    const targetKey = normalizeKey(rawKey)
    if (!targetKey) continue
    const match = appConfigs.find((row) => {
      if (!row || row.isEnable === false) return false
      return normalizeKey(row.name) === targetKey || normalizeKey(row.code) === targetKey
    })
    if (match && match.value !== undefined && match.value !== null) {
      const trimmed = String(match.value).trim()
      if (trimmed !== '') return trimmed
    }
  }
  return ''
}

const pickFirstSource = (candidates) => {
  for (const candidate of candidates) {
    if (candidate && candidate.value) {
      return candidate
    }
  }
  return { value: '', source: '' }
}

/**
 * Resolve complete server, environment, proxy, and database target summary for Super Admins.
 */
export function resolveServerDatabaseInfo({
  runtimeInfo = null,
  observedHeaders = null,
  appConfigs = [],
  envVars = {},
  clientBaseUrl = '',
  frontendHost = '',
  isDevMode = false,
  mode = '',
  buildProxyTarget = ''
} = {}) {
  const safeEnvVars = envVars && typeof envVars === 'object' ? envVars : {}
  const observed = observedHeaders && typeof observedHeaders === 'object' ? observedHeaders : {}

  // 1. Target API server URL and source
  const hasExplicitRuntimeUnconfigured =
    Boolean(runtimeInfo) && runtimeInfo.backendConfigured === false
  const runtimeOrigin = sanitizeTargetOrigin(runtimeInfo?.apiServerOrigin || '')
  const clientOrigin = sanitizeTargetOrigin(clientBaseUrl)
  const buildOrigin = sanitizeTargetOrigin(buildProxyTarget || safeEnvVars.VITE_API_URL || '')
  const defaultOrigin = sanitizeTargetOrigin(DEFAULT_API_URL)

  let backendConfigured = true
  let apiServerUrl = ''
  let apiServerHost = ''
  let apiServerSource = ''

  if (hasExplicitRuntimeUnconfigured) {
    backendConfigured = false
    apiServerUrl = 'Not configured'
    apiServerHost = ''
    apiServerSource = 'Runtime Proxy Config'
  } else if (runtimeOrigin.origin) {
    apiServerUrl = runtimeOrigin.origin
    apiServerHost = runtimeOrigin.host
    apiServerSource = 'Runtime Proxy Config'
  } else if (clientOrigin.origin) {
    apiServerUrl = clientOrigin.origin
    apiServerHost = clientOrigin.host
    apiServerSource = 'Client API Base URL'
  } else if (buildOrigin.origin) {
    apiServerUrl = buildOrigin.origin
    apiServerHost = buildOrigin.host
    apiServerSource = 'Build / .env Config'
  } else {
    apiServerUrl = defaultOrigin.origin
    apiServerHost = defaultOrigin.host
    apiServerSource = 'Default Fallback'
  }

  // 2. Environment resolution
  const frontendHostname = stripPortFromHost(frontendHost)
  const env = inferTargetEnvironment({
    runtimeAppEnv: runtimeInfo?.appEnv || observed.appEnv || '',
    explicitAppEnv: safeEnvVars.VITE_APP_ENV || '',
    frontendHostname,
    apiHost: apiServerHost,
    isDevMode
  })

  // 3. Explicit database name & server (all sanitized)
  const dbNameResolution = pickFirstSource([
    {
      value: sanitizeDatabaseField(observed.databaseName, 'name'),
      source: 'API Header'
    },
    {
      value: sanitizeDatabaseField(
        findEnabledAppConfigValue(appConfigs, ['DB_NAME', 'DATABASE_NAME', 'DB1', 'DB_LABEL']),
        'name'
      ),
      source: 'Application Configuration'
    },
    {
      value: sanitizeDatabaseField(runtimeInfo?.databaseName, 'name'),
      source: 'Server Runtime Env'
    },
    {
      value: sanitizeDatabaseField(
        safeEnvVars.VITE_DB_NAME || safeEnvVars.VITE_DATABASE_NAME,
        'name'
      ),
      source: 'Build / .env Config'
    }
  ])

  const dbServerResolution = pickFirstSource([
    {
      value: sanitizeDatabaseField(observed.databaseServer, 'server'),
      source: 'API Header'
    },
    {
      value: sanitizeDatabaseField(
        findEnabledAppConfigValue(appConfigs, ['DB_SERVER', 'DATABASE_SERVER', 'DBSERVER1', 'DB_HOST']),
        'server'
      ),
      source: 'Application Configuration'
    },
    {
      value: sanitizeDatabaseField(runtimeInfo?.databaseServer, 'server'),
      source: 'Server Runtime Env'
    },
    {
      value: sanitizeDatabaseField(
        safeEnvVars.VITE_DB_SERVER || safeEnvVars.VITE_DATABASE_SERVER,
        'server'
      ),
      source: 'Build / .env Config'
    }
  ])

  const databaseName = dbNameResolution.value
  const databaseServer = dbServerResolution.value
  const hasExplicitDatabaseInfo = Boolean(databaseName || databaseServer)

  let databaseSourceLabel = 'Inferred from API Target'
  if (databaseName) {
    databaseSourceLabel = dbNameResolution.source
  } else if (databaseServer) {
    databaseSourceLabel = dbServerResolution.source
  }

  const inferredDatabaseLabel = !backendConfigured
    ? 'No database target (backend URL not configured)'
    : apiServerHost
      ? `${env.environmentLabel} DB (via ${apiServerHost})`
      : `${env.environmentLabel} DB`

  // 4. Server label
  const serverLabelResolution = pickFirstSource([
    {
      value: sanitizeDatabaseField(observed.serverName, 'name'),
      source: 'API Header'
    },
    {
      value: sanitizeDatabaseField(
        findEnabledAppConfigValue(appConfigs, ['SERVER_NAME', 'SERVER1', 'SERVER_LABEL']),
        'name'
      ),
      source: 'Application Configuration'
    },
    {
      value: sanitizeDatabaseField(runtimeInfo?.serverLabel, 'name'),
      source: 'Server Runtime Env'
    },
    {
      value: sanitizeDatabaseField(safeEnvVars.VITE_SERVER_LABEL, 'name'),
      source: 'Build / .env Config'
    }
  ])
  const serverLabel = serverLabelResolution.value || `SwitchFiber ${env.environmentLabel} API`

  // 5. Routing / Proxy mode
  const normalizedClientBase = String(clientBaseUrl || '').trim()
  let proxyModeLabel = 'Same-Origin Proxy / Rewrite (/api)'
  if (runtimeInfo?.proxyMode === 'azure-node-proxy') {
    proxyModeLabel = 'Azure Node Proxy (server.js)'
  } else if (runtimeInfo?.proxyMode === 'vite-dev-proxy') {
    proxyModeLabel = 'Vite Dev Proxy (/api)'
  } else if (/^https?:\/\//i.test(normalizedClientBase)) {
    proxyModeLabel = 'Direct Browser Request'
  } else if (isDevMode) {
    proxyModeLabel = 'Vite Dev Proxy (/api)'
  }

  // 6. Failover status
  const isFailoverActive = Boolean(observed.proxyFailover)
  let failoverLabel = 'Not configured'
  if (isFailoverActive) {
    failoverLabel = 'Active Failover (serving via fallback)'
  } else if (runtimeInfo?.hasFallbackServer) {
    failoverLabel = runtimeInfo.fallbackServerHost
      ? `Ready (${runtimeInfo.fallbackServerHost})`
      : 'Ready'
  } else if (env.isNonProduction) {
    failoverLabel = 'Disabled (non-production isolation)'
  }

  // 7. Header badge pill & tooltip
  const pillPrefix = env.isLocalFrontendToProdApi ? 'LOCAL -> PROD' : env.shortEnvTag
  const pillTarget = databaseName || apiServerHost || 'Unconfigured'
  const pillText = `${pillPrefix} · ${pillTarget}`
  const pillTooltip = [
    `Env: ${env.environmentLabel}`,
    `API: ${apiServerUrl}`,
    `DB: ${databaseName || inferredDatabaseLabel}`,
    databaseServer ? `DB Server: ${databaseServer}` : ''
  ]
    .filter(Boolean)
    .join(' | ')

  return {
    backendConfigured,
    apiServerUrl,
    apiServerHost,
    apiServerSource,
    serverLabel,
    databaseName,
    databaseServer,
    hasExplicitDatabaseInfo,
    databaseSourceLabel,
    inferredDatabaseLabel,
    environmentKey: env.environmentKey,
    environmentLabel: env.environmentLabel,
    shortEnvTag: env.shortEnvTag,
    badgeSeverity: env.badgeSeverity,
    isProductionTarget: env.isProductionTarget,
    isNonProduction: env.isNonProduction,
    isLocalFrontend: env.isLocalFrontend,
    isLocalFrontendToProdApi: env.isLocalFrontendToProdApi,
    proxyModeLabel,
    clientBaseUrl: normalizedClientBase || '/api',
    frontendHost: frontendHost || 'unknown',
    buildMode: mode || (isDevMode ? 'development' : 'production'),
    isFailoverActive,
    failoverLabel,
    observedServerSoftware: observed.serverSoftware || '',
    lastObservedAt: observed.lastObservedAt || '',
    pillPrefix,
    pillTarget,
    pillText,
    pillTooltip
  }
}

/**
 * Safely read Vite compile-time globals, env vars, and browser host info across browser and Node tests.
 */
export function getCurrentClientServerEnv() {
  const envVars = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}
  const buildProxyTarget =
    typeof __APP_API_PROXY_TARGET__ !== 'undefined' ? __APP_API_PROXY_TARGET__ : ''
  const frontendHost =
    typeof window !== 'undefined' && window.location ? window.location.host || window.location.hostname || '' : ''
  const isDevMode = Boolean(envVars.DEV)
  const mode = String(envVars.MODE || (isDevMode ? 'development' : 'production'))

  return {
    envVars,
    buildProxyTarget,
    frontendHost,
    isDevMode,
    mode
  }
}

/**
 * Fetch live runtime proxy info from /runtime-info (returns null on SPA HTML fallback or network failure).
 */
export async function fetchRuntimeServerInfo({ endpoint = '/runtime-info', fetchImpl } = {}) {
  const fn = fetchImpl || (typeof fetch === 'function' ? fetch : null)
  if (!fn) return null

  try {
    const res = await fn(endpoint, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    })
    if (!res || !res.ok) return null
    const contentType = res.headers?.get?.('content-type') || ''
    if (!String(contentType).toLowerCase().includes('application/json')) return null
    const data = await res.json()
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}
