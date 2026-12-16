import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
// Gene - Dec, 2, 2026: Import fs and child_process to inject release version, commit SHA, build number, and build time at build time
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
// Gene - Dec, 11, 2026: reuse runtime info sanitizers for Vite dev /runtime-info middleware
// import { sanitizeOriginForRuntimeInfo, sanitizeRuntimeDbField } from './server.js'
import { sanitizeOriginForRuntimeInfo, sanitizeRuntimeAppUrl, sanitizeRuntimeDbField } from './server.js'

function resolveBuildMetadata(env = {}) {
  let pkgVersion = '1.0.0'
  try {
    const pkgPath = fileURLToPath(new URL('./package.json', import.meta.url))
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    if (pkg?.version) pkgVersion = String(pkg.version)
  } catch {
    pkgVersion = '1.0.0'
  }

  const rawVersion = env.VITE_APP_VERSION || process.env.VITE_APP_VERSION || pkgVersion
  const version = String(rawVersion)
    .replace(/^refs\/tags\//i, '')
    .replace(/^v/i, '')
    .trim() || '1.0.0'

  let commit = String(env.VITE_APP_COMMIT || process.env.VITE_APP_COMMIT || process.env.GITHUB_SHA || '').trim()
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
    } catch {
      commit = ''
    }
  }
  if (commit.length > 7) {
    commit = commit.slice(0, 7)
  }

  const buildNumber = String(
    env.VITE_BUILD_NUMBER || process.env.VITE_BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || ''
  ).trim()

  const buildTime = String(
    env.VITE_BUILD_TIME || process.env.VITE_BUILD_TIME || new Date().toISOString()
  ).trim()

  return { version, commit: commit.toLowerCase(), buildNumber, buildTime }
}

// Gene - Dec, 11, 2026: serve sanitized /runtime-info JSON during local Vite dev
function devRuntimeInfoPlugin(env, buildMeta, apiProxyTarget) {
  const base = String(env.VITE_BASE_PATH || '/switchfiberadmin/')
  const normalizedBase = base.endsWith('/') ? base : `${base}/`
  const baseEndpoint = `${normalizedBase}runtime-info`

  return {
    name: 'switchfiber-dev-runtime-info',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '/'
        const pathOnly = String(rawUrl).split(/[?#]/, 1)[0]
        if (pathOnly !== '/runtime-info' && pathOnly !== baseEndpoint) {
          next()
          return
        }

        const method = String(req.method || 'GET').toUpperCase()
        if (method !== 'GET' && method !== 'HEAD') {
          res.statusCode = 405
          res.setHeader('Allow', 'GET, HEAD')
          res.setHeader('Cache-Control', 'no-store')
          res.end('Method Not Allowed')
          return
        }

        const primary = sanitizeOriginForRuntimeInfo(apiProxyTarget)
        const explicitAppEnv = String(env.VITE_APP_ENV || '').trim().toLowerCase()
        // const payload = {
        //   appEnv: explicitAppEnv,
        //   isNonProduction: Boolean(explicitAppEnv && explicitAppEnv !== 'production'),
        //   appVersion: `v${buildMeta.version}`,
        //   proxyMode: 'vite-dev-proxy',
        //   backendConfigured: Boolean(primary.origin),
        //   apiServerOrigin: primary.origin,
        //   apiServerHost: primary.host,
        //   hasFallbackServer: false,
        //   fallbackServerHost: '',
        //   databaseName: sanitizeRuntimeDbField(
        //     env.VITE_DB_NAME || env.VITE_DATABASE_NAME || env.DATABASE_NAME || env.DB_NAME || '',
        //     'name'
        //   ),
        //   databaseServer: sanitizeRuntimeDbField(
        //     env.VITE_DB_SERVER || env.VITE_DATABASE_SERVER || env.DATABASE_SERVER || env.DB_SERVER || '',
        //     'server'
        //   ),
        //   serverLabel: sanitizeRuntimeDbField(env.VITE_SERVER_LABEL || env.SERVER_LABEL || '', 'name')
        // }
        // Gene - Dec, 11, 2026: expose optional Live/Staging URL overrides in Vite dev /runtime-info
        const payload = {
          appEnv: explicitAppEnv,
          isNonProduction: Boolean(explicitAppEnv && explicitAppEnv !== 'production'),
          appVersion: `v${buildMeta.version}`,
          proxyMode: 'vite-dev-proxy',
          backendConfigured: Boolean(primary.origin),
          apiServerOrigin: primary.origin,
          apiServerHost: primary.host,
          hasFallbackServer: false,
          fallbackServerHost: '',
          databaseName: sanitizeRuntimeDbField(
            env.VITE_DB_NAME || env.VITE_DATABASE_NAME || env.DATABASE_NAME || env.DB_NAME || '',
            'name'
          ),
          databaseServer: sanitizeRuntimeDbField(
            env.VITE_DB_SERVER || env.VITE_DATABASE_SERVER || env.DATABASE_SERVER || env.DB_SERVER || '',
            'server'
          ),
          serverLabel: sanitizeRuntimeDbField(env.VITE_SERVER_LABEL || env.SERVER_LABEL || '', 'name'),
          liveAppUrl: sanitizeRuntimeAppUrl(
            env.LIVE_APP_URL || env.PRODUCTION_APP_URL || env.VITE_LIVE_APP_URL || env.VITE_PRODUCTION_APP_URL || ''
          ),
          stagingAppUrl: sanitizeRuntimeAppUrl(env.STAGING_APP_URL || env.VITE_STAGING_APP_URL || '')
        }

        res.statusCode = 200
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        if (method === 'HEAD') {
          res.end()
          return
        }
        res.end(JSON.stringify(payload))
      })
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Gene - Dec, 2, 2026: Resolve build metadata for compile-time global injection
  const buildMeta = resolveBuildMetadata(env)
  // Gene - Dec, 11, 2026: resolve proxy target once for compile-time globals and Vite dev proxy
  const apiProxyTarget = env.VITE_API_URL || 'https://api.switchfiber.ph'
  
  return {
    base: env.VITE_BASE_PATH || '/switchfiberadmin/',
    /*
    define: {
      __APP_VERSION__: JSON.stringify(buildMeta.version),
      __APP_COMMIT__: JSON.stringify(buildMeta.commit),
      __APP_BUILD_NUMBER__: JSON.stringify(buildMeta.buildNumber),
      __APP_BUILD_TIME__: JSON.stringify(buildMeta.buildTime)
    },
    plugins: [
      vue(),
    ],
    */
    define: {
      __APP_VERSION__: JSON.stringify(buildMeta.version),
      __APP_COMMIT__: JSON.stringify(buildMeta.commit),
      __APP_BUILD_NUMBER__: JSON.stringify(buildMeta.buildNumber),
      __APP_BUILD_TIME__: JSON.stringify(buildMeta.buildTime),
      __APP_API_PROXY_TARGET__: JSON.stringify(apiProxyTarget)
    },
    plugins: [
      vue(),
      devRuntimeInfoPlugin(env, buildMeta, apiProxyTarget),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    // Strip development chatter from production bundles. console.error and
    // console.warn are kept so real failures still surface in the field.
    esbuild: {
      pure: mode === 'production' ? ['console.log', 'console.debug', 'console.info'] : []
    },
    build: {
      chunkSizeWarningLimit: 1000,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('primevue') || id.includes('@primevue')) {
                return 'vendor-primevue'
              }
              if (id.includes('echarts') || id.includes('vue-echarts')) {
                return 'vendor-echarts'
              }
              if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('purify')) {
                return 'vendor-pdf'
              }
              if (id.includes('bootstrap')) {
                return 'vendor-bootstrap'
              }
              return 'vendor-core'
            }
          }
        }
      }
    },
    server: {
      proxy: {
        // Trailing slash on purpose: vite matches proxy keys by prefix, so a
        // bare '/api' also swallowed the app's own /api-management/* and
        // /api-services routes, and a direct load or refresh of those pages
        // was forwarded to the backend and answered 404 with a blank screen.
        /*
        '/api/': {
          target: env.VITE_API_URL || 'https://103.249.198.50:8090',
          changeOrigin: true,
          secure: false // ignores self-signed cert in dev mode
        },
        // Lets the Models page pull the live OpenAPI document same-origin.
        // The trailing slash matters: vite matches proxy keys by prefix, so a
        // bare '/openapi' would also swallow the bundled /openapi.json asset.
        '/openapi/': {
          target: env.VITE_API_URL || 'https://103.249.198.50:8090',
          changeOrigin: true,
          secure: false // ignores self-signed cert in dev mode
        }
        */
        /*
        // Gene - Oct 5, 2026: Updated dev proxy targets to use the production domain https://admin.switchfiber.ph with valid CA SSL
        '/api/': {
          target: env.VITE_API_URL || 'https://admin.switchfiber.ph',
          changeOrigin: true,
          secure: true
        },
        '/openapi/': {
          target: env.VITE_API_URL || 'https://admin.switchfiber.ph',
          changeOrigin: true,
          secure: true
        }
        */
        // Gene - Dec, 7, 2026: proxy local dev API requests to api.switchfiber.ph
        '/api/': {
          target: env.VITE_API_URL || 'https://api.switchfiber.ph',
          changeOrigin: true,
          secure: true,
          configure: (proxy) => {
            const smsInternalKey = String(env.SMS_INTERNAL_API_KEY || '').trim()
            if (!smsInternalKey) return
            proxy.on('proxyReq', (proxyReq, req) => {
              const pathOnly = String(req.url || '').split(/[?#]/, 1)[0].toLowerCase()
              if (pathOnly === '/api/v2/sms' || pathOnly.startsWith('/api/v2/sms/')) {
                proxyReq.setHeader('X-Sms-Api-Key', smsInternalKey)
              }
            })
          }
        },
        '/openapi/': {
          target: env.VITE_API_URL || 'https://api.switchfiber.ph',
          changeOrigin: true,
          secure: true
        }
      }
    }
  }
})
