// Gene - Nov, 21, 2026: Production Node HTTP server for Azure App Service serving dist/ SPA and proxying /api/ and /openapi/ to the backend

import http from 'node:http'
import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import zlib from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// export const DEFAULT_BACKEND_BASE_URL = process.env.BACKEND_API_URL || 'https://admin.switchfiber.ph'
// Gene - Dec, 7, 2026: default backend proxy to api.switchfiber.ph
export const DEFAULT_BACKEND_BASE_URL = process.env.BACKEND_API_URL || 'https://api.switchfiber.ph'
export const DEFAULT_FALLBACK_BACKEND_URL = process.env.FALLBACK_BACKEND_API_URL || 'https://103.249.198.50:8090'
export const DEFAULT_UPSTREAM_TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS) || 60000
export const MAX_BODY_BYTES = 50 * 1024 * 1024

// Gene - Nov, 29, 2026: Environment-aware proxy isolation so non-production environments never fall back to production APIs
export function normalizeServerAppEnv(raw) {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return normalized || 'production'
}

export function isNonProductionServerEnv(appEnv) {
  return normalizeServerAppEnv(appEnv) !== 'production'
}

export const DEFAULT_APP_ENV = normalizeServerAppEnv(process.env.APP_ENV)

// Gene - Dec, 2, 2026: Resolve release version from APP_VERSION env or package.json for /healthz response header
export function resolveServerAppVersion(env = process.env) {
  const fromEnv = typeof env?.APP_VERSION === 'string' ? env.APP_VERSION.trim() : ''
  if (fromEnv) {
    const clean = fromEnv.replace(/^refs\/tags\//i, '').replace(/^v/i, '').trim()
    return `v${clean || '1.0.0'}`
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'))
    const ver = String(pkg?.version || '1.0.0').replace(/^v/i, '').trim() || '1.0.0'
    return `v${ver}`
  } catch {
    return 'v1.0.0'
  }
}

export const SERVER_APP_VERSION = resolveServerAppVersion()

export function resolveServerProxyConfig(env = process.env, explicitAppEnv) {
  const appEnv = normalizeServerAppEnv(explicitAppEnv ?? env?.APP_ENV)
  const isNonProduction = isNonProductionServerEnv(appEnv)

  if (isNonProduction) {
    return {
      appEnv,
      isNonProduction,
      backendBaseUrl: String(env?.BACKEND_API_URL || '').trim(),
      fallbackBackendUrl: String(env?.FALLBACK_BACKEND_API_URL || '').trim()
    }
  }

  return {
    appEnv,
    isNonProduction,
    backendBaseUrl: String(env?.BACKEND_API_URL || '').trim() || DEFAULT_BACKEND_BASE_URL,
    fallbackBackendUrl: String(env?.FALLBACK_BACKEND_API_URL || '').trim() || DEFAULT_FALLBACK_BACKEND_URL
  }
}

// Gene - Dec, 11, 2026: self-contained runtime info sanitizers for Azure deploy bundle
const RUNTIME_DB_URI_RE = /^(postgres(?:ql)?|mysql|mssql|sqlserver|mongodb(?:\+srv)?|mariadb|oracle|sqlite):\/\//i
const RUNTIME_CONN_STR_RE = /(?:^|[;\s])(?:server|data\s*source|database|initial\s*catalog|password|pwd|user\s*id|uid|host|addr|address|network\s*address|secret|token|accountkey)\s*=/i
const RUNTIME_CRED_INLINE_RE = /(?:password|pwd|user\s*id|uid|secret|accountkey|access[_-]?key|token)\s*=|\/\/[^/\s:@]+:[^/\s@]+@/i
const RUNTIME_SERVER_CONN_KEYS = new Set(['server', 'data source', 'host', 'addr', 'address', 'network address'])
const RUNTIME_DB_CONN_KEYS = new Set(['database', 'initial catalog', 'db', 'catalog'])

// const SAFE_UPSTREAM_DIAG_HEADERS = [
//   ['x-database-name', 'X-Database-Name'],
//   ['x-db-name', 'X-Db-Name'],
//   ['x-database-server', 'X-Database-Server'],
//   ['x-db-server', 'X-Db-Server'],
//   ['x-server-name', 'X-Server-Name'],
//   ['x-app-env', 'X-App-Env'],
//   ['x-environment', 'X-Environment']
// ]
// Gene - Dec, 12, 2026: forward v2 read API source, version, and elapsed time headers
// const SAFE_UPSTREAM_DIAG_HEADERS = [
//   ['x-database-name', 'X-Database-Name'],
//   ['x-db-name', 'X-Db-Name'],
//   ['x-database-server', 'X-Database-Server'],
//   ['x-db-server', 'X-Db-Server'],
//   ['x-server-name', 'X-Server-Name'],
//   ['x-app-env', 'X-App-Env'],
//   ['x-environment', 'X-Environment'],
//   ['x-readapi-source', 'X-ReadApi-Source'],
//   ['x-api-version', 'X-Api-Version'],
//   ['x-elapsed-ms', 'X-Elapsed-Ms']
// ]
// Gene - Dec, 12, 2026: also forward ETag, X-Total-Count, and X-Cache-Status from /api/v2 and v1 ETag endpoints
const SAFE_UPSTREAM_DIAG_HEADERS = [
  ['x-database-name', 'X-Database-Name'],
  ['x-db-name', 'X-Db-Name'],
  ['x-database-server', 'X-Database-Server'],
  ['x-db-server', 'X-Db-Server'],
  ['x-server-name', 'X-Server-Name'],
  ['x-app-env', 'X-App-Env'],
  ['x-environment', 'X-Environment'],
  ['x-readapi-source', 'X-ReadApi-Source'],
  ['x-api-version', 'X-Api-Version'],
  ['x-elapsed-ms', 'X-Elapsed-Ms'],
  ['etag', 'ETag'],
  ['x-total-count', 'X-Total-Count'],
  ['x-cache-status', 'X-Cache-Status'],
  ['x-sms-notification', 'X-Sms-Notification']
]

function maskRuntimeIpv4Host(host) {
  const m = String(host || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d+))?$/)
  if (!m) return host
  const [, a, b, c, d, port] = m
  const octets = [Number(a), Number(b), Number(c), Number(d)]
  if (octets.some((n) => n < 0 || n > 255) || octets[0] === 127) return host
  return `${a}.${b}.*.*${port ? `:${port}` : ''}`
}

export function sanitizeOriginForRuntimeInfo(rawUrl, { maskNonLoopbackIp = false } = {}) {
  const empty = { origin: '', host: '' }
  if (typeof rawUrl !== 'string') return empty
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('/')) return empty
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return empty
    const host = maskNonLoopbackIp ? maskRuntimeIpv4Host(parsed.host) : parsed.host
    return {
      origin: `${parsed.protocol}//${host}`,
      host
    }
  } catch {
    return empty
  }
}

// Gene - Dec, 11, 2026: sanitize optional Live/Staging admin URLs for /runtime-info
export function sanitizeRuntimeAppUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return ''
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('/')) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    const origin = `${parsed.protocol}//${parsed.host}`
    const cleanPath = String(parsed.pathname || '').replace(/\/+$/, '')
    return cleanPath && cleanPath !== '/' ? `${origin}${cleanPath}` : origin
  } catch {
    return ''
  }
}

export function sanitizeRuntimeDbField(rawValue, fieldType = 'name') {
  if (rawValue === null || rawValue === undefined) return ''
  const trimmed = String(rawValue).trim()
  if (!trimmed) return ''

  if (RUNTIME_DB_URI_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed)
      if (fieldType === 'server') {
        return String(parsed.host || '').trim().slice(0, 120)
      }
      const dbSegment = decodeURIComponent(String(parsed.pathname || '').replace(/^\/+/, '').split('/')[0] || '')
      if (!dbSegment || RUNTIME_CRED_INLINE_RE.test(dbSegment)) return ''
      return dbSegment.trim().slice(0, 120)
    } catch {
      return ''
    }
  }

  if ((trimmed.includes('=') && trimmed.includes(';')) || RUNTIME_CONN_STR_RE.test(trimmed)) {
    const allowedKeys = fieldType === 'server' ? RUNTIME_SERVER_CONN_KEYS : RUNTIME_DB_CONN_KEYS
    const parts = trimmed.split(';')
    for (const part of parts) {
      const eqIdx = part.indexOf('=')
      if (eqIdx <= 0) continue
      const key = part.slice(0, eqIdx).trim().toLowerCase().replace(/\s+/g, ' ')
      if (!allowedKeys.has(key)) continue
      const val = part.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '').trim()
      if (!val || RUNTIME_CRED_INLINE_RE.test(val)) return ''
      return val.slice(0, 120)
    }
    return ''
  }

  if (RUNTIME_CRED_INLINE_RE.test(trimmed)) return ''
  return trimmed.slice(0, 120)
}

export function resolveServerRuntimeInfo({
  env = process.env,
  appEnv,
  backendBaseUrl,
  fallbackBackendUrl
} = {}) {
  const envConfig = resolveServerProxyConfig(env, appEnv)
  const resolvedAppEnv = envConfig.appEnv
  const isNonProduction = envConfig.isNonProduction
  const resolvedBackendBaseUrl =
    backendBaseUrl !== undefined ? String(backendBaseUrl || '').trim() : envConfig.backendBaseUrl
  const resolvedFallbackBackendUrl =
    fallbackBackendUrl !== undefined ? String(fallbackBackendUrl || '').trim() : envConfig.fallbackBackendUrl

  const primary = sanitizeOriginForRuntimeInfo(resolvedBackendBaseUrl)
  const fallbackRaw = sanitizeOriginForRuntimeInfo(resolvedFallbackBackendUrl)
  const fallbackMasked = sanitizeOriginForRuntimeInfo(resolvedFallbackBackendUrl, { maskNonLoopbackIp: true })
  const hasFallbackServer = Boolean(primary.origin && fallbackRaw.origin && primary.origin !== fallbackRaw.origin)

  // return {
  //   appEnv: resolvedAppEnv,
  //   isNonProduction,
  //   appVersion: SERVER_APP_VERSION,
  //   proxyMode: 'azure-node-proxy',
  //   backendConfigured: Boolean(resolvedBackendBaseUrl),
  //   apiServerOrigin: primary.origin,
  //   apiServerHost: primary.host,
  //   hasFallbackServer,
  //   fallbackServerHost: hasFallbackServer ? fallbackMasked.host : '',
  //   databaseName: sanitizeRuntimeDbField(env?.BACKEND_DB_NAME || env?.DATABASE_NAME || env?.DB_NAME || '', 'name'),
  //   databaseServer: sanitizeRuntimeDbField(env?.BACKEND_DB_SERVER || env?.DATABASE_SERVER || env?.DB_SERVER || '', 'server'),
  //   serverLabel: sanitizeRuntimeDbField(env?.SERVER_LABEL || env?.BACKEND_SERVER_LABEL || '', 'name')
  // }
  // Gene - Dec, 11, 2026: include optional Live/Staging admin URL overrides in /runtime-info
  return {
    appEnv: resolvedAppEnv,
    isNonProduction,
    appVersion: SERVER_APP_VERSION,
    proxyMode: 'azure-node-proxy',
    backendConfigured: Boolean(resolvedBackendBaseUrl),
    apiServerOrigin: primary.origin,
    apiServerHost: primary.host,
    hasFallbackServer,
    fallbackServerHost: hasFallbackServer ? fallbackMasked.host : '',
    databaseName: sanitizeRuntimeDbField(env?.BACKEND_DB_NAME || env?.DATABASE_NAME || env?.DB_NAME || '', 'name'),
    databaseServer: sanitizeRuntimeDbField(env?.BACKEND_DB_SERVER || env?.DATABASE_SERVER || env?.DB_SERVER || '', 'server'),
    serverLabel: sanitizeRuntimeDbField(env?.SERVER_LABEL || env?.BACKEND_SERVER_LABEL || '', 'name'),
    liveAppUrl: sanitizeRuntimeAppUrl(env?.LIVE_APP_URL || env?.PRODUCTION_APP_URL || ''),
    stagingAppUrl: sanitizeRuntimeAppUrl(env?.STAGING_APP_URL || '')
  }
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 SwitchFiber-Admin/1.0'

const PROXY_ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
const PROXY_ALLOW_HEADER = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS'

// const FORWARDED_HEADER_MAP = [
//   ['authorization', 'Authorization'],
//   ['content-type', 'Content-Type'],
//   ['accept-language', 'Accept-Language'],
//   ['x-requested-with', 'X-Requested-With'],
//   ['if-none-match', 'If-None-Match'],
//   ['if-modified-since', 'If-Modified-Since']
// ]
// Gene - Dec, 13, 2026: forward v2 audit headers (X-Actor-Email, X-App-Source) to upstream API
const FORWARDED_HEADER_MAP = [
  ['authorization', 'Authorization'],
  ['content-type', 'Content-Type'],
  ['accept-language', 'Accept-Language'],
  ['x-requested-with', 'X-Requested-With'],
  ['x-actor-email', 'X-Actor-Email'],
  ['x-actor-id', 'X-Actor-Id'],
  ['x-app-source', 'X-App-Source'],
  ['x-settings-token', 'X-Settings-Token'],
  ['if-none-match', 'If-None-Match'],
  ['if-modified-since', 'If-Modified-Since']
]

export const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true
})

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

const LONG_MEDIA_EXTS = new Set([
  '.ico',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.gif',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.webmanifest',
  '.mp4',
  '.webm'
])

// function applySecurityHeaders(res) {
// Gene - Nov, 29, 2026: Add X-Robots-Tag noindex/nofollow on non-production environments
function applySecurityHeaders(res, { isNonProduction = false } = {}) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (isNonProduction) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  }
}

function sendJson(res, statusCode, payload) {
  if (res.headersSent) return
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Length', body.length)
  res.end(body)
}

function sendText(res, statusCode, text, { isHead = false } = {}) {
  if (res.headersSent) return
  const body = Buffer.from(text, 'utf8')
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Content-Length', body.length)
  if (isHead) {
    res.end()
    return
  }
  res.end(body)
}

export function isCloudflareChallenge(status, body = '', contentType = '') {
  if (status !== 403 && status !== 503) return false
  const isHtml = Boolean(contentType && String(contentType).toLowerCase().includes('text/html'))
  const strBody = typeof body === 'string' ? body : ''
  const hasChallengeMarkers =
    strBody.includes('challenges.cloudflare.com') ||
    strBody.includes('Just a moment...') ||
    strBody.includes('challenge-platform') ||
    strBody.includes('cf-mitigated') ||
    strBody.includes('Attention Required! | Cloudflare') ||
    (isHtml && strBody.toLowerCase().includes('cloudflare'))
  return isHtml || hasChallengeMarkers
}

function isCompressible(mimeType) {
  return (
    mimeType.startsWith('text/') ||
    mimeType.startsWith('application/javascript') ||
    mimeType.startsWith('application/json') ||
    mimeType.startsWith('application/manifest+json') ||
    mimeType.startsWith('application/xml') ||
    mimeType === 'image/svg+xml'
  )
}

function statFile(filePath) {
  try {
    const stat = fs.statSync(filePath)
    return stat.isFile() ? stat : null
  } catch {
    return null
  }
}

function getCacheControl(urlPath, filePath) {
  if (urlPath === '/index.html') {
    return 'no-store, no-cache, must-revalidate'
  }
  if (urlPath.startsWith('/assets/')) {
    return 'public, max-age=31536000, immutable'
  }
  const ext = path.extname(filePath).toLowerCase()
  if (LONG_MEDIA_EXTS.has(ext) || path.basename(filePath) === 'manifest.json') {
    return 'public, max-age=2592000'
  }
  return 'public, max-age=3600'
}

function sendFile(req, res, filePath, cacheControl, statusCode = 200) {
  const ext = path.extname(filePath).toLowerCase()
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream'
  let payload = fs.readFileSync(filePath)

  const acceptEncoding = String(req.headers['accept-encoding'] || '')
  const canGzip =
    isCompressible(mimeType) && payload.length > 1024 && /\bgzip\b/i.test(acceptEncoding)

  res.statusCode = statusCode
  res.setHeader('Content-Type', mimeType)
  res.setHeader('Cache-Control', cacheControl)

  if (canGzip) {
    payload = zlib.gzipSync(payload)
    res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Vary', 'Accept-Encoding')
  }

  res.setHeader('Content-Length', payload.length)
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  res.end(payload)
}

function readBodyBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    if (!req || typeof req.on !== 'function' || req.readableEnded) {
      resolve(Buffer.alloc(0))
      return
    }

    const chunks = []
    let total = 0
    let settled = false

    req.on('data', (chunk) => {
      if (settled) return
      total += chunk.length
      if (total > maxBytes) {
        settled = true
        const err = new Error(`Request body exceeds ${maxBytes} bytes`)
        err.statusCode = 413
        req.resume()
        reject(err)
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      if (!settled) {
        settled = true
        resolve(Buffer.concat(chunks))
      }
    })

    req.on('error', (err) => {
      if (!settled) {
        settled = true
        reject(err)
      }
    })
  })
}

// function buildProxyHeaders(req, payload) {
//   const headers = {
//     Accept: String(req.headers?.accept || 'application/json, */*'),
//     'User-Agent': String(req.headers?.['user-agent'] || DEFAULT_USER_AGENT)
//   }
//
//   for (const [incomingKey, outgoingKey] of FORWARDED_HEADER_MAP) {
//     const val = req.headers?.[incomingKey]
//     if (typeof val === 'string' && val.length > 0) {
//       headers[outgoingKey] = val
//     }
//   }
//
//   if (payload !== null) {
//     headers['Content-Length'] = payload.length
//   }
//
//   return headers
// }
//
// function dispatchUpstream(url, method, headers, payload, timeoutMs) {
//   const isHttpsUrl = url.protocol === 'https:'
//   const client = isHttpsUrl ? https : http
//
//   return new Promise((resolve) => {
//     let settled = false
//     const finish = (result) => {
//       if (!settled) {
//         settled = true
//         resolve(result)
//       }
//     }
//
//     const proxyReq = client.request(
//       url,
//       { method, agent: isHttpsUrl ? httpsAgent : undefined, headers },
//       (proxyRes) => {
//         const chunks = []
//         proxyRes.on('data', (chunk) => chunks.push(chunk))
//         proxyRes.on('end', () => {
//           finish({
//             networkError: false,
//             status: proxyRes.statusCode || 502,
//             headers: proxyRes.headers || {},
//             bodyBuffer: Buffer.concat(chunks)
//           })
//         })
//         proxyRes.on('error', (err) => {
//           finish({
//             networkError: true,
//             status: 502,
//             headers: {},
//             bodyBuffer: Buffer.alloc(0),
//             errorMessage: String(err?.message || err)
//           })
//         })
//       }
//     )
//
//     proxyReq.setTimeout(timeoutMs, () => {
//       proxyReq.destroy(new Error(`Upstream did not respond within ${timeoutMs}ms`))
//     })
//
//     proxyReq.on('error', (err) => {
//       finish({
//         networkError: true,
//         status: 502,
//         headers: {},
//         bodyBuffer: Buffer.alloc(0),
//         errorMessage: String(err?.message || err)
//       })
//     })
//
//     if (payload !== null && payload.length > 0) {
//       proxyReq.write(payload)
//     }
//     proxyReq.end()
//   })
// }
//
// async function handleProxyRequest(
//   req,
//   res,
//   upstreamPath,
//   { backendBaseUrl, fallbackBackendUrl, upstreamTimeoutMs, maxBodyBytes }
// ) {
//   res.setHeader('Vary', 'Origin')
//   res.setHeader('Cache-Control', 'no-store')
//
//   const method = String(req.method || 'GET').toUpperCase()
//   if (!PROXY_ALLOWED_METHODS.has(method)) {
//     res.setHeader('Allow', PROXY_ALLOW_HEADER)
//     sendJson(res, 405, { error: 'Method Not Allowed' })
//     return
//   }
//
//   if (method === 'OPTIONS') {
//     res.setHeader('Allow', PROXY_ALLOW_HEADER)
//     res.statusCode = 204
//     res.end()
//     return
//   }
//
//   let payload = null
//   if (method !== 'GET' && method !== 'HEAD') {
//     payload = await readBodyBuffer(req, maxBodyBytes)
//   }
//
//   const primaryUrl = new URL(upstreamPath, backendBaseUrl)
//   const headers = buildProxyHeaders(req, payload)
//
//   let upstream = await dispatchUpstream(primaryUrl, method, headers, payload, upstreamTimeoutMs)
//
//   const primaryPreview = upstream.bodyBuffer.subarray(0, 4096).toString('utf8')
//   const primaryContentType = String(upstream.headers['content-type'] || '')
//   const primaryWasCfChallenge = isCloudflareChallenge(
//     upstream.status,
//     primaryPreview,
//     primaryContentType
//   )
//
//   let fallbackOrigin = ''
//   if (fallbackBackendUrl) {
//     try {
//       fallbackOrigin = new URL(fallbackBackendUrl).origin
//     } catch {
//       fallbackOrigin = ''
//     }
//   }
//
//   const shouldFailover =
//     Boolean(fallbackOrigin) &&
//     primaryUrl.origin !== fallbackOrigin &&
//     (upstream.networkError ||
//       upstream.status === 502 ||
//       upstream.status === 504 ||
//       primaryWasCfChallenge)
//
//   // Gene - Dec, 11, 2026: track proxy failover state and forward safe DB/server diagnostic headers
//   let usedFailover = false
//
//   if (shouldFailover) {
//     console.warn(
//       `[Proxy] Upstream ${primaryUrl.origin} returned ${
//         upstream.networkError ? 'network error' : `HTTP ${upstream.status}`
//       }. Failing over to ${fallbackOrigin}...`
//     )
//     const fallbackUrl = new URL(upstreamPath, fallbackBackendUrl)
//     const fallback = await dispatchUpstream(fallbackUrl, method, headers, payload, upstreamTimeoutMs)
//     const fallbackPreview = fallback.bodyBuffer.subarray(0, 4096).toString('utf8')
//     const fallbackContentType = String(fallback.headers['content-type'] || '')
//     const fallbackWasCfChallenge = isCloudflareChallenge(
//       fallback.status,
//       fallbackPreview,
//       fallbackContentType
//     )
//
//     if (
//       !fallback.networkError &&
//       !fallbackWasCfChallenge &&
//       (fallback.status < 500 || upstream.networkError || primaryWasCfChallenge)
//     ) {
//       upstream = fallback
//       usedFailover = true
//     }
//   }
//
//   if (upstream.networkError) {
//     console.error(`[Proxy] Upstream connection failure on ${method} ${upstreamPath}: ${upstream.errorMessage}`)
//     sendJson(res, 502, {
//       error: 'Bad Gateway',
//       message: 'Unable to reach the SwitchFiber API server.'
//     })
//     return
//   }
//
//   res.statusCode = upstream.status
//   res.setHeader('X-Proxy-Failover', usedFailover ? '1' : '0')
//   for (const [incomingKey, outgoingKey] of SAFE_UPSTREAM_DIAG_HEADERS) {
//     const val = upstream.headers?.[incomingKey]
//     if (typeof val === 'string' && val.trim()) {
//       res.setHeader(outgoingKey, val.trim())
//     }
//   }
//   if (upstream.headers['content-type']) {
//     res.setHeader('Content-Type', upstream.headers['content-type'])
//   }
//   if (upstream.headers['content-disposition']) {
//     res.setHeader('Content-Disposition', upstream.headers['content-disposition'])
//   }
//
//   if (method === 'HEAD') {
//     if (upstream.headers['content-length']) {
//       res.setHeader('Content-Length', upstream.headers['content-length'])
//     }
//     res.end()
//     return
//   }
//
//   res.setHeader('Content-Length', upstream.bodyBuffer.length)
//   res.end(upstream.bodyBuffer)
// }

// Gene - Dec, 12, 2026: ask upstream for identity encoding and stream proxy responses with fast gzip
const FAILOVER_INSPECT_STATUSES = new Set([403, 502, 503, 504])

function buildProxyHeaders(req, payload, { upstreamPath = '', smsInternalApiKey = '' } = {}) {
  const headers = {
    Accept: String(req.headers?.accept || 'application/json, */*'),
    'Accept-Encoding': 'identity',
    'User-Agent': String(req.headers?.['user-agent'] || DEFAULT_USER_AGENT)
  }

  for (const [incomingKey, outgoingKey] of FORWARDED_HEADER_MAP) {
    const val = req.headers?.[incomingKey]
    if (typeof val === 'string' && val.length > 0) {
      headers[outgoingKey] = val
    }
  }

  const trimmedSmsKey = typeof smsInternalApiKey === 'string' ? smsInternalApiKey.trim() : ''
  const pathLower = String(upstreamPath || req.url || '').split(/[?#]/, 1)[0].toLowerCase()
  if (trimmedSmsKey && (pathLower === '/api/v2/sms' || pathLower.startsWith('/api/v2/sms/'))) {
    headers['X-Sms-Api-Key'] = trimmedSmsKey
  }

  if (payload !== null) {
    headers['Content-Length'] = payload.length
  }

  return headers
}

function openUpstreamRequest(url, method, headers, payload, timeoutMs) {
  const isHttpsUrl = url.protocol === 'https:'
  const client = isHttpsUrl ? https : http

  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (!settled) {
        settled = true
        resolve(result)
      }
    }

    const proxyReq = client.request(
      url,
      { method, agent: isHttpsUrl ? httpsAgent : undefined, headers },
      (proxyRes) => {
        finish({
          networkError: false,
          status: proxyRes.statusCode || 502,
          headers: proxyRes.headers || {},
          proxyReq,
          proxyRes
        })
      }
    )

    proxyReq.setTimeout(timeoutMs, () => {
      proxyReq.destroy(new Error(`Upstream did not respond within ${timeoutMs}ms`))
    })

    proxyReq.on('error', (err) => {
      finish({
        networkError: true,
        status: 502,
        headers: {},
        proxyReq,
        proxyRes: null,
        errorMessage: String(err?.message || err)
      })
    })

    if (payload !== null && payload.length > 0) {
      proxyReq.write(payload)
    }
    proxyReq.end()
  })
}

function bufferUpstreamResponse(proxyRes) {
  return new Promise((resolve) => {
    if (!proxyRes) {
      resolve({
        networkError: true,
        bodyBuffer: Buffer.alloc(0),
        errorMessage: 'Upstream response stream is missing'
      })
      return
    }

    const chunks = []
    let settled = false
    const finish = (result) => {
      if (!settled) {
        settled = true
        resolve(result)
      }
    }

    proxyRes.on('data', (chunk) => chunks.push(chunk))
    proxyRes.on('end', () => {
      finish({
        networkError: false,
        bodyBuffer: Buffer.concat(chunks)
      })
    })
    proxyRes.on('error', (err) => {
      finish({
        networkError: true,
        bodyBuffer: Buffer.alloc(0),
        errorMessage: String(err?.message || err)
      })
    })
  })
}

function shouldGzipProxyResponse(req, status, upstreamHeaders, knownByteLength) {
  if (req.method === 'HEAD' || status === 204 || status === 304) return false
  if (upstreamHeaders?.['content-encoding']) return false
  const baseMime = String(upstreamHeaders?.['content-type'] || '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (!isCompressible(baseMime) && !baseMime.endsWith('+json')) return false
  const acceptEncoding = String(req.headers?.['accept-encoding'] || '')
  if (!/\bgzip\b/i.test(acceptEncoding)) return false
  if (Number.isFinite(knownByteLength) && knownByteLength >= 0 && knownByteLength <= 1024) {
    return false
  }
  return true
}

// function writeProxyHeaders(
//   res,
//   status,
//   upstreamHeaders,
//   { usedFailover, isGzip, includeContentLength, contentLengthValue }
// ) {
//   res.statusCode = status
//   res.setHeader('X-Proxy-Failover', usedFailover ? '1' : '0')
//   for (const [incomingKey, outgoingKey] of SAFE_UPSTREAM_DIAG_HEADERS) {
//     const val = upstreamHeaders?.[incomingKey]
//     if (typeof val === 'string' && val.trim()) {
//       res.setHeader(outgoingKey, val.trim())
//     }
//   }
//   if (upstreamHeaders?.['content-type']) {
//     res.setHeader('Content-Type', upstreamHeaders['content-type'])
//   }
//   if (upstreamHeaders?.['content-disposition']) {
//     res.setHeader('Content-Disposition', upstreamHeaders['content-disposition'])
//   }
//   if (upstreamHeaders?.['content-encoding'] && !isGzip) {
//     res.setHeader('Content-Encoding', upstreamHeaders['content-encoding'])
//   }
//   if (isGzip) {
//     res.setHeader('Content-Encoding', 'gzip')
//     res.setHeader('Vary', 'Origin, Accept-Encoding')
//   } else if (includeContentLength && contentLengthValue !== undefined) {
//     res.setHeader('Content-Length', contentLengthValue)
//   }
// }
// Gene - Dec, 12, 2026: preserve upstream Cache-Control or enable ETag revalidation (private, no-cache) instead of forced no-store
function writeProxyHeaders(
  res,
  status,
  upstreamHeaders,
  { usedFailover, isGzip, includeContentLength, contentLengthValue }
) {
  res.statusCode = status
  res.setHeader('X-Proxy-Failover', usedFailover ? '1' : '0')
  for (const [incomingKey, outgoingKey] of SAFE_UPSTREAM_DIAG_HEADERS) {
    const val = upstreamHeaders?.[incomingKey]
    if (typeof val === 'string' && val.trim()) {
      res.setHeader(outgoingKey, val.trim())
    }
  }
  const upstreamCacheControl = upstreamHeaders?.['cache-control']
  if (typeof upstreamCacheControl === 'string' && upstreamCacheControl.trim()) {
    res.setHeader('Cache-Control', upstreamCacheControl.trim())
  } else if (upstreamHeaders?.['etag'] || status === 304) {
    res.setHeader('Cache-Control', 'private, no-cache')
  } else {
    res.setHeader('Cache-Control', 'no-store')
  }
  if (upstreamHeaders?.['content-type']) {
    res.setHeader('Content-Type', upstreamHeaders['content-type'])
  }
  if (upstreamHeaders?.['content-disposition']) {
    res.setHeader('Content-Disposition', upstreamHeaders['content-disposition'])
  }
  // Gene - Dec, 13, 2026: forward Location and X-Email-Notification from v2 create/update responses
  if (upstreamHeaders?.['location']) {
    res.setHeader('Location', upstreamHeaders['location'])
  }
  if (upstreamHeaders?.['x-email-notification']) {
    res.setHeader('X-Email-Notification', upstreamHeaders['x-email-notification'])
  }
  if (upstreamHeaders?.['content-encoding'] && !isGzip) {
    res.setHeader('Content-Encoding', upstreamHeaders['content-encoding'])
  }
  if (isGzip) {
    res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Vary', 'Origin, Accept-Encoding')
  } else if (includeContentLength && contentLengthValue !== undefined) {
    res.setHeader('Content-Length', contentLengthValue)
  }
}

function streamUpstreamToClient(req, res, upstream, { usedFailover, method }) {
  const { status, headers: upstreamHeaders, proxyReq, proxyRes } = upstream

  if (method === 'HEAD' || status === 204 || status === 304) {
    const rawLen = upstreamHeaders?.['content-length']
    writeProxyHeaders(res, status, upstreamHeaders, {
      usedFailover,
      isGzip: false,
      includeContentLength: method === 'HEAD' && rawLen !== undefined && rawLen !== '',
      contentLengthValue: rawLen
    })
    if (proxyRes) {
      proxyRes.on('error', () => {})
      proxyRes.resume()
    }
    res.end()
    return Promise.resolve()
  }

  const rawLen = upstreamHeaders?.['content-length']
  const parsedLen = rawLen !== undefined && rawLen !== '' ? Number(rawLen) : NaN
  const isGzip = shouldGzipProxyResponse(req, status, upstreamHeaders, parsedLen)

  writeProxyHeaders(res, status, upstreamHeaders, {
    usedFailover,
    isGzip,
    includeContentLength: !isGzip && rawLen !== undefined && rawLen !== '',
    contentLengthValue: rawLen
  })

  return new Promise((resolve) => {
    let settled = false
    let gzipStream = null

    const finish = () => {
      if (!settled) {
        settled = true
        resolve()
      }
    }

    const abortAll = (err) => {
      if (proxyRes && !proxyRes.destroyed) proxyRes.destroy()
      if (proxyReq && !proxyReq.destroyed) proxyReq.destroy()
      if (gzipStream && !gzipStream.destroyed) gzipStream.destroy()
      if (!res.destroyed && !res.writableEnded) {
        res.destroy(err)
      }
      finish()
    }

    res.on('close', () => {
      if (!res.writableEnded) {
        if (proxyRes && !proxyRes.destroyed) proxyRes.destroy()
        if (proxyReq && !proxyReq.destroyed) proxyReq.destroy()
        if (gzipStream && !gzipStream.destroyed) gzipStream.destroy()
      }
      finish()
    })

    res.on('finish', finish)
    res.on('error', abortAll)
    if (proxyRes) {
      proxyRes.on('error', abortAll)
    }

    if (!proxyRes) {
      res.end()
      finish()
      return
    }

    if (isGzip) {
      gzipStream = zlib.createGzip({ level: zlib.constants.Z_BEST_SPEED })
      gzipStream.on('error', abortAll)
      proxyRes.pipe(gzipStream).pipe(res)
    } else {
      proxyRes.pipe(res)
    }
  })
}

function sendBufferedUpstreamToClient(req, res, status, upstreamHeaders, bodyBuffer, { usedFailover, method }) {
  if (method === 'HEAD' || status === 204 || status === 304) {
    const rawLen = upstreamHeaders?.['content-length']
    const lenVal = rawLen !== undefined && rawLen !== '' ? rawLen : bodyBuffer.length
    writeProxyHeaders(res, status, upstreamHeaders, {
      usedFailover,
      isGzip: false,
      includeContentLength: method === 'HEAD',
      contentLengthValue: lenVal
    })
    res.end()
    return
  }

  const isGzip = shouldGzipProxyResponse(req, status, upstreamHeaders, bodyBuffer.length)
  if (isGzip) {
    const compressed = zlib.gzipSync(bodyBuffer, { level: zlib.constants.Z_BEST_SPEED })
    writeProxyHeaders(res, status, upstreamHeaders, {
      usedFailover,
      isGzip: true,
      includeContentLength: true,
      contentLengthValue: compressed.length
    })
    res.end(compressed)
    return
  }

  writeProxyHeaders(res, status, upstreamHeaders, {
    usedFailover,
    isGzip: false,
    includeContentLength: true,
    contentLengthValue: bodyBuffer.length
  })
  res.end(bodyBuffer)
}

async function handleProxyRequest(
  req,
  res,
  upstreamPath,
  { backendBaseUrl, fallbackBackendUrl, upstreamTimeoutMs, maxBodyBytes, smsInternalApiKey = '' }
) {
  res.setHeader('Vary', 'Origin')
  // res.setHeader('Cache-Control', 'no-store')
  // Gene - Dec, 12, 2026: let writeProxyHeaders forward ETag/Cache-Control and keep no-store only for proxy error responses

  const method = String(req.method || 'GET').toUpperCase()
  if (!PROXY_ALLOWED_METHODS.has(method)) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Allow', PROXY_ALLOW_HEADER)
    sendJson(res, 405, { error: 'Method Not Allowed' })
    return
  }

  if (method === 'OPTIONS') {
    res.setHeader('Allow', PROXY_ALLOW_HEADER)
    res.statusCode = 204
    res.end()
    return
  }

  let payload = null
  if (method !== 'GET' && method !== 'HEAD') {
    payload = await readBodyBuffer(req, maxBodyBytes)
  }

  const primaryUrl = new URL(upstreamPath, backendBaseUrl)
  const headers = buildProxyHeaders(req, payload, { upstreamPath, smsInternalApiKey })

  let fallbackOrigin = ''
  if (fallbackBackendUrl) {
    try {
      fallbackOrigin = new URL(fallbackBackendUrl).origin
    } catch {
      fallbackOrigin = ''
    }
  }
  const canFailover = Boolean(fallbackOrigin) && primaryUrl.origin !== fallbackOrigin

  const primary = await openUpstreamRequest(primaryUrl, method, headers, payload, upstreamTimeoutMs)

  // Stream immediately when upstream answers cleanly or failover cannot apply
  if (!primary.networkError && (!canFailover || !FAILOVER_INSPECT_STATUSES.has(primary.status))) {
    await streamUpstreamToClient(req, res, primary, { usedFailover: false, method })
    return
  }

  let primaryBuf = { networkError: primary.networkError, bodyBuffer: Buffer.alloc(0), errorMessage: primary.errorMessage }
  let primaryWasCfChallenge = false

  if (!primary.networkError) {
    primaryBuf = await bufferUpstreamResponse(primary.proxyRes)
    const primaryPreview = primaryBuf.bodyBuffer.subarray(0, 4096).toString('utf8')
    const primaryContentType = String(primary.headers['content-type'] || '')
    primaryWasCfChallenge = isCloudflareChallenge(primary.status, primaryPreview, primaryContentType)
  }

  const primaryFailed = primary.networkError || primaryBuf.networkError
  const shouldFailover =
    canFailover &&
    (primaryFailed ||
      primary.status === 502 ||
      primary.status === 504 ||
      primaryWasCfChallenge)

  if (!shouldFailover) {
    if (primaryFailed) {
      const errMsg = primary.errorMessage || primaryBuf.errorMessage || 'Upstream network error'
      console.error(`[Proxy] Upstream connection failure on ${method} ${upstreamPath}: ${errMsg}`)
      res.setHeader('Cache-Control', 'no-store')
      sendJson(res, 502, {
        error: 'Bad Gateway',
        message: 'Unable to reach the SwitchFiber API server.'
      })
      return
    }

    sendBufferedUpstreamToClient(req, res, primary.status, primary.headers, primaryBuf.bodyBuffer, {
      usedFailover: false,
      method
    })
    return
  }

  console.warn(
    `[Proxy] Upstream ${primaryUrl.origin} returned ${
      primaryFailed ? 'network error' : `HTTP ${primary.status}`
    }. Failing over to ${fallbackOrigin}...`
  )

  const fallbackUrl = new URL(upstreamPath, fallbackBackendUrl)
  const fallback = await openUpstreamRequest(fallbackUrl, method, headers, payload, upstreamTimeoutMs)

  if (!fallback.networkError && fallback.status < 500 && fallback.status !== 403) {
    await streamUpstreamToClient(req, res, fallback, { usedFailover: true, method })
    return
  }

  let fallbackBuf = { networkError: fallback.networkError, bodyBuffer: Buffer.alloc(0), errorMessage: fallback.errorMessage }
  let fallbackWasCfChallenge = false

  if (!fallback.networkError) {
    fallbackBuf = await bufferUpstreamResponse(fallback.proxyRes)
    const fallbackPreview = fallbackBuf.bodyBuffer.subarray(0, 4096).toString('utf8')
    const fallbackContentType = String(fallback.headers['content-type'] || '')
    fallbackWasCfChallenge = isCloudflareChallenge(fallback.status, fallbackPreview, fallbackContentType)
  }

  const fallbackFailed = fallback.networkError || fallbackBuf.networkError
  const useFallback =
    !fallbackFailed &&
    !fallbackWasCfChallenge &&
    (fallback.status < 500 || primaryFailed || primaryWasCfChallenge)

  if (useFallback) {
    sendBufferedUpstreamToClient(req, res, fallback.status, fallback.headers, fallbackBuf.bodyBuffer, {
      usedFailover: true,
      method
    })
    return
  }

  if (primaryFailed) {
    const errMsg = fallback.errorMessage || fallbackBuf.errorMessage || primary.errorMessage || primaryBuf.errorMessage || 'Upstream network error'
    console.error(`[Proxy] Upstream connection failure on ${method} ${upstreamPath}: ${errMsg}`)
    res.setHeader('Cache-Control', 'no-store')
    sendJson(res, 502, {
      error: 'Bad Gateway',
      message: 'Unable to reach the SwitchFiber API server.'
    })
    return
  }

  sendBufferedUpstreamToClient(req, res, primary.status, primary.headers, primaryBuf.bodyBuffer, {
    usedFailover: false,
    method
  })
}

function serveStaticOrSpa(req, res, rawPathname, resolvedDist) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    sendText(res, 405, 'Method Not Allowed')
    return
  }

  const isHead = req.method === 'HEAD'
  let decodedPath
  try {
    decodedPath = decodeURIComponent(rawPathname)
  } catch {
    sendText(res, 400, 'Bad Request', { isHead })
    return
  }

  if (decodedPath.includes('\0')) {
    sendText(res, 404, 'Not Found', { isHead })
    return
  }

  const segments = decodedPath.split(/[\\/]/).filter(Boolean)
  if (segments.some((segment) => segment.startsWith('.') || segment.toLowerCase() === 'web.config')) {
    sendText(res, 404, 'Not Found', { isHead })
    return
  }

  const normalizedUrlPath = '/' + segments.join('/')
  const candidate = path.resolve(resolvedDist, '.' + normalizedUrlPath)
  if (candidate !== resolvedDist && !candidate.startsWith(resolvedDist + path.sep)) {
    sendText(res, 404, 'Not Found', { isHead })
    return
  }

  if (normalizedUrlPath !== '/' && statFile(candidate)) {
    sendFile(req, res, candidate, getCacheControl(normalizedUrlPath, candidate))
    return
  }

  if (normalizedUrlPath === '/assets' || normalizedUrlPath.startsWith('/assets/')) {
    sendText(res, 404, 'Not Found', { isHead })
    return
  }

  const indexPath = path.join(resolvedDist, 'index.html')
  if (!statFile(indexPath)) {
    sendText(res, 503, 'Application bundle not built. Run npm run build first.', { isHead })
    return
  }

  sendFile(req, res, indexPath, 'no-store, no-cache, must-revalidate')
}

// export function createAppServer({
//   distDir = path.resolve(__dirname, 'dist'),
//   backendBaseUrl = DEFAULT_BACKEND_BASE_URL,
//   fallbackBackendUrl = DEFAULT_FALLBACK_BACKEND_URL,
//   upstreamTimeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
//   maxBodyBytes = MAX_BODY_BYTES
// } = {}) {
// Gene - Nov, 29, 2026: Support isolated staging/non-production appEnv and fail-closed proxy configuration
export function createAppServer({
  distDir = path.resolve(__dirname, 'dist'),
  backendBaseUrl,
  fallbackBackendUrl,
  appEnv,
  env = process.env,
  upstreamTimeoutMs = DEFAULT_UPSTREAM_TIMEOUT_MS,
  maxBodyBytes = MAX_BODY_BYTES,
  smsInternalApiKey
} = {}) {
  const resolvedDist = path.resolve(distDir)
  const envConfig = resolveServerProxyConfig(env, appEnv)
  const resolvedAppEnv = envConfig.appEnv
  const isNonProduction = envConfig.isNonProduction
  const resolvedBackendBaseUrl =
    backendBaseUrl !== undefined ? backendBaseUrl : envConfig.backendBaseUrl
  const resolvedFallbackBackendUrl =
    fallbackBackendUrl !== undefined ? fallbackBackendUrl : envConfig.fallbackBackendUrl
  const resolvedSmsInternalApiKey =
    typeof (smsInternalApiKey !== undefined ? smsInternalApiKey : env?.SMS_INTERNAL_API_KEY) === 'string'
      ? String(smsInternalApiKey !== undefined ? smsInternalApiKey : env?.SMS_INTERNAL_API_KEY).trim()
      : ''

  return http.createServer(async (req, res) => {
    // applySecurityHeaders(res)
    applySecurityHeaders(res, { isNonProduction })

    let parsedUrl
    let rawPathPart = '/'
    try {
      const rawUrl = req.url || '/'
      const safeRawUrl = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`
      rawPathPart = safeRawUrl.split(/[?#]/, 1)[0] || '/'
      parsedUrl = new URL(`http://localhost${safeRawUrl}`)
    } catch {
      sendJson(res, 400, { error: 'Bad Request' })
      return
    }

    if (rawPathPart === '/healthz') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        res.setHeader('Cache-Control', 'no-store')
        sendText(res, 405, 'Method Not Allowed')
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      // Gene - Nov, 29, 2026: Expose active runtime environment in health check header
      res.setHeader('X-App-Env', resolvedAppEnv)
      // Gene - Dec, 2, 2026: Expose active release version in health check header
      res.setHeader('X-App-Version', SERVER_APP_VERSION)
      sendText(res, 200, 'healthy\n', { isHead: req.method === 'HEAD' })
      return
    }

    // Gene - Dec, 11, 2026: expose sanitized runtime proxy and DB target info
    if (rawPathPart === '/runtime-info') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        res.setHeader('Cache-Control', 'no-store')
        sendText(res, 405, 'Method Not Allowed')
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-App-Env', resolvedAppEnv)
      res.setHeader('X-App-Version', SERVER_APP_VERSION)
      if (req.method === 'HEAD') {
        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end()
        return
      }
      sendJson(
        res,
        200,
        resolveServerRuntimeInfo({
          env,
          appEnv: resolvedAppEnv,
          backendBaseUrl: resolvedBackendBaseUrl,
          fallbackBackendUrl: resolvedFallbackBackendUrl
        })
      )
      return
    }

    // Gene - Nov, 29, 2026: Block search engine crawlers on staging/non-production environments
    if (isNonProduction && rawPathPart === '/robots.txt') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD')
        res.setHeader('Cache-Control', 'no-store')
        sendText(res, 405, 'Method Not Allowed')
        return
      }
      res.setHeader('Cache-Control', 'no-store')
      sendText(res, 200, 'User-agent: *\nDisallow: /\n', { isHead: req.method === 'HEAD' })
      return
    }

    if (rawPathPart === '/api' || rawPathPart.startsWith('/api/') || rawPathPart.startsWith('/openapi/')) {
      // Gene - Nov, 29, 2026: Fail closed with 503 if staging/non-production has no explicit backend URL configured
      if (!resolvedBackendBaseUrl) {
        res.setHeader('Cache-Control', 'no-store')
        sendJson(res, 503, {
          error: 'Backend Not Configured',
          message: 'BACKEND_API_URL must be configured for non-production environments.'
        })
        return
      }
      try {
        const upstreamPath = `${rawPathPart}${parsedUrl.search || ''}`
        await handleProxyRequest(req, res, upstreamPath, {
          // backendBaseUrl,
          // fallbackBackendUrl,
          backendBaseUrl: resolvedBackendBaseUrl,
          fallbackBackendUrl: resolvedFallbackBackendUrl,
          upstreamTimeoutMs,
          maxBodyBytes,
          smsInternalApiKey: resolvedSmsInternalApiKey
        })
      } catch (err) {
        if (err?.statusCode === 413) {
          sendJson(res, 413, {
            error: 'Payload Too Large',
            message: `Request body exceeds ${maxBodyBytes} bytes.`
          })
          return
        }
        console.error(`[server proxy error] ${req.method} ${rawPathPart}:`, err)
        if (!res.headersSent) {
          sendJson(res, 502, {
            error: 'Bad Gateway',
            message: 'Unable to reach the SwitchFiber API server.'
          })
        }
      }
      return
    }

    try {
      serveStaticOrSpa(req, res, rawPathPart, resolvedDist)
    } catch (err) {
      console.error(`[server static error] ${req.method} ${rawPathPart}:`, err)
      if (!res.headersSent) {
        sendText(res, 500, 'Internal Server Error', { isHead: req.method === 'HEAD' })
      }
    }
  })
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isMain) {
  const port = Number(process.env.PORT) || 8080
  const server = createAppServer()

  server.listen(port, '0.0.0.0', () => {
    // console.log(`SwitchFiber Admin Azure server listening on http://0.0.0.0:${port}`)
    // Gene - Nov, 29, 2026: Include active APP_ENV in Azure server startup log
    console.log(`SwitchFiber Admin Azure server (${DEFAULT_APP_ENV}) listening on http://0.0.0.0:${port}`)
  })

  const shutdown = () => {
    server.close(() => {
      process.exit(0)
    })
  }

  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)
}
