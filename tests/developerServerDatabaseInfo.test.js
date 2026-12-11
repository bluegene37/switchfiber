// Gene - Dec, 11, 2026: Unit, server integration, and wiring tests for Super-Admin server/database target info
import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  sanitizeTargetOrigin,
  maskIpHost,
  sanitizeDatabaseField,
  inferTargetEnvironment,
  recordObservedApiHeaders,
  getObservedApiMeta,
  onObservedApiMetaChange,
  resetObservedApiMeta,
  findEnabledAppConfigValue,
  resolveServerDatabaseInfo,
  fetchRuntimeServerInfo
} from '../src/utils/serverDatabaseInfo.js'
import {
  createAppServer,
  resolveServerRuntimeInfo,
  sanitizeRuntimeDbField
} from '../server.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const readRepo = (rel) => fs.readFileSync(path.resolve(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')

describe('serverDatabaseInfo Utilities & Sanitization', () => {
  beforeEach(() => {
    resetObservedApiMeta()
  })

  it('sanitizeTargetOrigin strips credentials, paths, query strings, and hashes', () => {
    assert.deepEqual(
      sanitizeTargetOrigin('https://example_user:example_pass@api.example.com:8443/api/Menus?foo=bar#hash'),
      {
        origin: 'https://api.example.com:8443',
        host: 'api.example.com:8443',
        hostname: 'api.example.com',
        port: '8443',
        protocol: 'https:'
      }
    )

    assert.deepEqual(sanitizeTargetOrigin('/api'), {
      origin: '',
      host: '',
      hostname: '',
      port: '',
      protocol: ''
    })
    assert.deepEqual(sanitizeTargetOrigin('ftp://files.example.com'), {
      origin: '',
      host: '',
      hostname: '',
      port: '',
      protocol: ''
    })
    assert.deepEqual(sanitizeTargetOrigin(null), {
      origin: '',
      host: '',
      hostname: '',
      port: '',
      protocol: ''
    })
  })

  it('maskIpHost masks non-loopback IPv4 hosts while preserving domains and loopback hosts', () => {
    assert.equal(maskIpHost('198.51.100.42:8090', { maskNonLoopbackIp: true }), '198.51.*.*:8090')
    assert.equal(maskIpHost('203.0.113.10', { maskNonLoopbackIp: true }), '203.0.*.*')
    assert.equal(maskIpHost('127.0.0.1:8080', { maskNonLoopbackIp: true }), '127.0.0.1:8080')
    assert.equal(maskIpHost('api.switchfiber.ph', { maskNonLoopbackIp: true }), 'api.switchfiber.ph')
    assert.equal(maskIpHost('198.51.100.42:8090', { maskNonLoopbackIp: false }), '198.51.100.42:8090')
  })

  it('sanitizeDatabaseField strips credentials from SQL connection strings, DB URIs, and inline secrets', () => {
    const sqlConn = 'Server=db.example.internal,1433;Initial Catalog=SwitchFiber_Prod;User Id=example_user;Password=example_pass;Encrypt=True;'
    assert.equal(sanitizeDatabaseField(sqlConn, 'name'), 'SwitchFiber_Prod')
    assert.equal(sanitizeDatabaseField(sqlConn, 'server'), 'db.example.internal,1433')
    assert.equal(sanitizeRuntimeDbField(sqlConn, 'name'), 'SwitchFiber_Prod')
    assert.equal(sanitizeRuntimeDbField(sqlConn, 'server'), 'db.example.internal,1433')

    const pgUri = 'postgresql://example_user:example_pass@pg.example.internal:5432/switchfiber_staging?sslmode=require'
    assert.equal(sanitizeDatabaseField(pgUri, 'name'), 'switchfiber_staging')
    assert.equal(sanitizeDatabaseField(pgUri, 'server'), 'pg.example.internal:5432')

    assert.equal(sanitizeDatabaseField('Password=secret_value', 'name'), '')
    assert.equal(sanitizeDatabaseField('User Id=admin;Password=123', 'server'), '')
    assert.equal(sanitizeDatabaseField('switchfiber_db_01', 'name'), 'switchfiber_db_01')
  })

  it('inferTargetEnvironment handles production, staging, UAT, local-to-local, and local-to-production', () => {
    const prod = inferTargetEnvironment({
      runtimeAppEnv: 'production',
      frontendHostname: 'admin.switchfiber.ph',
      apiHost: 'api.switchfiber.ph',
      isDevMode: false
    })
    assert.equal(prod.environmentKey, 'production')
    assert.equal(prod.badgeSeverity, 'danger')
    assert.equal(prod.isProductionTarget, true)
    assert.equal(prod.isLocalFrontendToProdApi, false)

    const staging = inferTargetEnvironment({
      runtimeAppEnv: 'staging',
      frontendHostname: 'staging.switchfiber.ph',
      apiHost: 'staging-api.switchfiber.ph',
      isDevMode: false
    })
    assert.equal(staging.environmentKey, 'staging')
    assert.equal(staging.environmentLabel, 'Staging')
    assert.equal(staging.badgeSeverity, 'warning')
    assert.equal(staging.isProductionTarget, false)

    const uat = inferTargetEnvironment({
      explicitAppEnv: 'uat',
      frontendHostname: 'uat.example.com',
      apiHost: 'uat-api.example.com'
    })
    assert.equal(uat.environmentKey, 'uat')
    assert.equal(uat.shortEnvTag, 'UAT')
    assert.equal(uat.badgeSeverity, 'warning')

    const localToLocal = inferTargetEnvironment({
      frontendHostname: 'localhost',
      apiHost: 'localhost:5001',
      isDevMode: true
    })
    assert.equal(localToLocal.environmentKey, 'local')
    assert.equal(localToLocal.badgeSeverity, 'info')
    assert.equal(localToLocal.isLocalFrontend, true)
    assert.equal(localToLocal.isLocalFrontendToProdApi, false)

    const localToProd = inferTargetEnvironment({
      runtimeAppEnv: '',
      explicitAppEnv: '',
      frontendHostname: 'localhost',
      apiHost: 'api.switchfiber.ph',
      isDevMode: true
    })
    assert.equal(localToProd.environmentKey, 'production')
    assert.equal(localToProd.badgeSeverity, 'danger')
    assert.equal(localToProd.isProductionTarget, true)
    assert.equal(localToProd.isLocalFrontend, true)
    assert.equal(localToProd.isLocalFrontendToProdApi, true)
  })

  it('resolveServerDatabaseInfo honors source priority across headers, appConfig, runtimeInfo, env, and defaults', () => {
    const disabledOnlyConfigs = [
      { name: 'DB_NAME', value: 'disabled_db', isEnable: false },
      { name: 'DB_SERVER', value: 'disabled-host', isEnable: false }
    ]
    assert.equal(findEnabledAppConfigValue(disabledOnlyConfigs, ['DB_NAME']), '')

    const fromRuntimeAndConfig = resolveServerDatabaseInfo({
      runtimeInfo: {
        appEnv: 'staging',
        proxyMode: 'azure-node-proxy',
        backendConfigured: true,
        apiServerOrigin: 'https://staging-api.switchfiber.ph',
        hasFallbackServer: false,
        databaseName: 'runtime_db',
        databaseServer: 'runtime-sql.internal',
        serverLabel: 'Runtime Staging Node'
      },
      appConfigs: [
        { name: 'DB_NAME', value: 'disabled_override', isEnable: false },
        { name: 'DB_NAME', value: 'SwitchFiber_Staging', isEnable: true },
        { name: 'DB_SERVER', value: 'db-staging.internal', isEnable: true }
      ],
      envVars: {
        VITE_DB_NAME: 'env_db',
        VITE_DB_SERVER: 'env-host'
      },
      clientBaseUrl: '/api',
      frontendHost: 'staging.switchfiber.ph'
    })

    assert.equal(fromRuntimeAndConfig.apiServerUrl, 'https://staging-api.switchfiber.ph')
    assert.equal(fromRuntimeAndConfig.apiServerSource, 'Runtime Proxy Config')
    assert.equal(fromRuntimeAndConfig.databaseName, 'SwitchFiber_Staging')
    assert.equal(fromRuntimeAndConfig.databaseServer, 'db-staging.internal')
    assert.equal(fromRuntimeAndConfig.databaseSourceLabel, 'Application Configuration')
    assert.equal(fromRuntimeAndConfig.proxyModeLabel, 'Azure Node Proxy (server.js)')
    assert.equal(fromRuntimeAndConfig.failoverLabel, 'Disabled (non-production isolation)')
    assert.equal(fromRuntimeAndConfig.pillText, 'STAGING · SwitchFiber_Staging')

    const headerWins = resolveServerDatabaseInfo({
      runtimeInfo: {
        appEnv: 'production',
        proxyMode: 'azure-node-proxy',
        backendConfigured: true,
        apiServerOrigin: 'https://api.switchfiber.ph',
        hasFallbackServer: true,
        fallbackServerHost: '198.51.*.*:8090',
        databaseName: 'runtime_db'
      },
      observedHeaders: {
        databaseName: 'SwitchFiber_Header_DB',
        databaseServer: 'sql-prod.internal',
        serverName: 'API-Node-01',
        proxyFailover: true
      },
      appConfigs: [{ name: 'DB_NAME', value: 'config_db', isEnable: true }],
      clientBaseUrl: '/api',
      frontendHost: 'admin.switchfiber.ph'
    })

    assert.equal(headerWins.databaseName, 'SwitchFiber_Header_DB')
    assert.equal(headerWins.databaseServer, 'sql-prod.internal')
    assert.equal(headerWins.databaseSourceLabel, 'API Header')
    assert.equal(headerWins.serverLabel, 'API-Node-01')
    assert.equal(headerWins.isFailoverActive, true)
    assert.equal(headerWins.failoverLabel, 'Active Failover (serving via fallback)')

    const unconfiguredStaging = resolveServerDatabaseInfo({
      runtimeInfo: {
        appEnv: 'staging',
        proxyMode: 'azure-node-proxy',
        backendConfigured: false,
        apiServerOrigin: '',
        hasFallbackServer: false
      },
      envVars: { VITE_APP_ENV: 'staging' },
      frontendHost: 'staging.switchfiber.ph'
    })
    assert.equal(unconfiguredStaging.backendConfigured, false)
    assert.equal(unconfiguredStaging.apiServerUrl, 'Not configured')
    assert.equal(unconfiguredStaging.inferredDatabaseLabel, 'No database target (backend URL not configured)')

    const fallbackLocalToProd = resolveServerDatabaseInfo({
      envVars: {},
      buildProxyTarget: '',
      clientBaseUrl: '/api',
      frontendHost: 'localhost:5173',
      isDevMode: true,
      mode: 'development'
    })
    assert.equal(fallbackLocalToProd.apiServerUrl, 'https://api.switchfiber.ph')
    assert.equal(fallbackLocalToProd.apiServerSource, 'Default Fallback')
    assert.equal(fallbackLocalToProd.isLocalFrontendToProdApi, true)
    assert.equal(fallbackLocalToProd.pillPrefix, 'LOCAL -> PROD')
    assert.equal(fallbackLocalToProd.pillText, 'LOCAL -> PROD · api.switchfiber.ph')
    assert.equal(fallbackLocalToProd.inferredDatabaseLabel, 'Production DB (via api.switchfiber.ph)')
  })

  it('recordObservedApiHeaders notifies listeners on changes and fetchRuntimeServerInfo ignores HTML fallbacks', async () => {
    const events = []
    const unsub = onObservedApiMetaChange((meta) => events.push(meta))

    recordObservedApiHeaders({
      'X-Database-Name': 'Server=db.internal;Database=SF_Observed;Password=secret_pw',
      'X-Database-Server': 'Server=db.internal;Database=SF_Observed;Password=secret_pw',
      'X-Proxy-Failover': '0',
      Server: 'Kestrel'
    })
    assert.equal(events.length, 1)
    assert.equal(getObservedApiMeta().databaseName, 'SF_Observed')
    assert.equal(getObservedApiMeta().databaseServer, 'db.internal')
    assert.equal(getObservedApiMeta().proxyFailover, false)
    assert.equal(getObservedApiMeta().serverSoftware, 'Kestrel')

    // Subsequent response without diagnostic headers must not trigger duplicate notifications
    recordObservedApiHeaders({ 'content-type': 'application/json' })
    assert.equal(events.length, 1)

    recordObservedApiHeaders({ 'X-Proxy-Failover': '1' })
    assert.equal(events.length, 2)
    assert.equal(getObservedApiMeta().proxyFailover, true)
    unsub()

    const htmlRes = await fetchRuntimeServerInfo({
      fetchImpl: async () => ({
        ok: true,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => ({ unexpected: true })
      })
    })
    assert.equal(htmlRes, null)

    const jsonRes = await fetchRuntimeServerInfo({
      fetchImpl: async () => ({
        ok: true,
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({ apiServerOrigin: 'https://api.switchfiber.ph' })
      })
    })
    assert.deepEqual(jsonRes, { apiServerOrigin: 'https://api.switchfiber.ph' })
  })
})

describe('Server /runtime-info & Failover Header Integration (server.js)', () => {
  let tempDistDir
  let primaryMock
  let fallbackMock
  let primaryUrl
  let fallbackUrl
  let primaryHandler = null
  const activeServers = []

  const startServer = async (options) => {
    const srv = createAppServer({ distDir: tempDistDir, ...options })
    activeServers.push(srv)
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
    return `http://127.0.0.1:${srv.address().port}`
  }

  before(async () => {
    tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'switchfiber-runtime-info-'))
    fs.writeFileSync(path.join(tempDistDir, 'index.html'), '<html><body>SPA</body></html>', 'utf8')

    primaryMock = http.createServer((req, res) => {
      req.resume()
      if (primaryHandler) {
        primaryHandler(req, res)
        return
      }
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('X-Database-Name', 'SF_Mock_Primary_DB')
      res.setHeader('X-Database-Server', 'db-mock.internal')
      res.end(JSON.stringify({ ok: true, target: 'primary' }))
    })

    fallbackMock = http.createServer((req, res) => {
      req.resume()
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('X-Database-Name', 'SF_Mock_Fallback_DB')
      res.end(JSON.stringify({ ok: true, target: 'fallback' }))
    })

    await new Promise((resolve) => primaryMock.listen(0, '127.0.0.1', resolve))
    await new Promise((resolve) => fallbackMock.listen(0, '127.0.0.1', resolve))
    primaryUrl = `http://127.0.0.1:${primaryMock.address().port}`
    fallbackUrl = `http://127.0.0.1:${fallbackMock.address().port}`
  })

  beforeEach(() => {
    primaryHandler = null
  })

  after(async () => {
    while (activeServers.length > 0) {
      const srv = activeServers.pop()
      await new Promise((resolve) => srv.close(resolve))
    }
    if (primaryMock) await new Promise((resolve) => primaryMock.close(resolve))
    if (fallbackMock) await new Promise((resolve) => fallbackMock.close(resolve))
    if (tempDistDir) fs.rmSync(tempDistDir, { recursive: true, force: true })
  })

  it('resolveServerRuntimeInfo masks non-loopback fallback IPs and strips DB credentials', () => {
    const info = resolveServerRuntimeInfo({
      env: {
        APP_ENV: 'production',
        BACKEND_API_URL: 'https://user:pass@api.switchfiber.ph/some-path',
        FALLBACK_BACKEND_API_URL: 'https://198.51.100.42:8090',
        DATABASE_NAME: 'Server=sql.internal;Database=SF_Prod_DB;Password=secret_pwd;',
        DATABASE_SERVER: 'Server=sql.internal;Database=SF_Prod_DB;Password=secret_pwd;',
        SERVER_LABEL: 'Primary API'
      }
    })

    assert.equal(info.apiServerOrigin, 'https://api.switchfiber.ph')
    assert.equal(info.apiServerHost, 'api.switchfiber.ph')
    assert.equal(info.hasFallbackServer, true)
    assert.equal(info.fallbackServerHost, '198.51.*.*:8090')
    assert.equal(info.databaseName, 'SF_Prod_DB')
    assert.equal(info.databaseServer, 'sql.internal')
    assert.equal(info.serverLabel, 'Primary API')
  })

  it('serves GET and HEAD /runtime-info with no-store, enforces 405 on POST, and handles staging without backend URL', async () => {
    const prodServerUrl = await startServer({
      appEnv: 'production',
      backendBaseUrl: primaryUrl,
      fallbackBackendUrl: 'https://198.51.100.42:8090',
      env: {
        DATABASE_NAME: 'SF_Live_DB',
        DATABASE_SERVER: 'db.example.internal'
      }
    })

    const getRes = await fetch(`${prodServerUrl}/runtime-info`)
    const json = await getRes.json()
    assert.equal(getRes.status, 200)
    assert.match(getRes.headers.get('cache-control') || '', /no-store/i)
    assert.equal(json.proxyMode, 'azure-node-proxy')
    assert.equal(json.backendConfigured, true)
    assert.equal(json.apiServerOrigin, primaryUrl)
    assert.equal(json.hasFallbackServer, true)
    assert.equal(json.fallbackServerHost, '198.51.*.*:8090')
    assert.equal(json.databaseName, 'SF_Live_DB')
    assert.equal(json.databaseServer, 'db.example.internal')

    const headRes = await fetch(`${prodServerUrl}/runtime-info`, { method: 'HEAD' })
    assert.equal(headRes.status, 200)
    assert.equal(await headRes.text(), '')

    const postRes = await fetch(`${prodServerUrl}/runtime-info`, { method: 'POST' })
    assert.equal(postRes.status, 405)

    const stagingUnconfiguredUrl = await startServer({
      appEnv: 'staging',
      env: {}
    })
    const stagingRes = await fetch(`${stagingUnconfiguredUrl}/runtime-info`)
    const stagingJson = await stagingRes.json()
    assert.equal(stagingRes.status, 200)
    assert.equal(stagingJson.appEnv, 'staging')
    assert.equal(stagingJson.backendConfigured, false)
    assert.equal(stagingJson.hasFallbackServer, false)
  })

  it('sets X-Proxy-Failover and forwards safe DB diagnostic headers on proxied /api/* calls', async () => {
    const proxyServerUrl = await startServer({
      appEnv: 'production',
      backendBaseUrl: primaryUrl,
      fallbackBackendUrl: fallbackUrl,
      env: {}
    })

    const primaryRes = await fetch(`${proxyServerUrl}/api/Menus`)
    await primaryRes.json()
    assert.equal(primaryRes.status, 200)
    assert.equal(primaryRes.headers.get('x-proxy-failover'), '0')
    assert.equal(primaryRes.headers.get('x-database-name'), 'SF_Mock_Primary_DB')
    assert.equal(primaryRes.headers.get('x-database-server'), 'db-mock.internal')

    primaryHandler = (_req, res) => {
      res.statusCode = 502
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'primary down' }))
    }

    const failoverRes = await fetch(`${proxyServerUrl}/api/Menus`)
    await failoverRes.json()
    assert.equal(failoverRes.status, 200)
    assert.equal(failoverRes.headers.get('x-proxy-failover'), '1')
    assert.equal(failoverRes.headers.get('x-database-name'), 'SF_Mock_Fallback_DB')
  })
})

describe('Super-Admin Gating & UI Wiring (Settings.vue, DeveloperServerInfoCard, api.js, vite.config.js)', () => {
  it('gates Settings header badge, DeveloperServerInfoCard, and /runtime-info fetch strictly behind isSuperAdmin', () => {
    const settingsSrc = readRepo('src/views/Settings.vue')
    const activeTemplate = stripHtmlComments(settingsSrc.slice(0, settingsSrc.indexOf('<script')))
    const scriptPart = settingsSrc.slice(settingsSrc.indexOf('<script'))

    assert.match(
      activeTemplate,
      /<button[^>]*v-if="isSuperAdmin"[^>]*sfa-tracker-settings-server-badge/,
      'Settings header server/DB badge must be gated with v-if="isSuperAdmin"'
    )
    assert.match(
      activeTemplate,
      /<DeveloperServerInfoCard[\s\S]*?v-if="isSuperAdmin"/,
      'DeveloperServerInfoCard must be gated with v-if="isSuperAdmin"'
    )
    assert.doesNotMatch(
      activeTemplate,
      /Target API Endpoint Host/,
      'Old unconditional Target API Endpoint Host input must not remain active outside isSuperAdmin'
    )
    assert.match(
      scriptPart,
      /loadRuntimeServerInfo[\s\S]*?if\s*\(!isSuperAdmin\.value\)\s*return/,
      'loadRuntimeServerInfo must short-circuit when user is not Super Admin'
    )
  })

  it('DeveloperServerInfoCard.vue, api.js, and vite.config.js wire runtime diagnostics cleanly', () => {
    const cardSrc = readRepo('src/components/DeveloperServerInfoCard.vue')
    assert.match(cardSrc, /sfa-tracker-settings-dev-server-card/)
    assert.match(cardSrc, /Super Admin Only/)
    assert.match(cardSrc, /info\.apiServerUrl/)
    assert.match(cardSrc, /info\.databaseName/)

    const apiSrc = readRepo('src/services/api.js')
    assert.match(apiSrc, /recordObservedApiHeaders/)

    const viteSrc = readRepo('vite.config.js')
    assert.match(viteSrc, /__APP_API_PROXY_TARGET__:/)
    assert.match(viteSrc, /devRuntimeInfoPlugin/)
    assert.match(viteSrc, /\/runtime-info/)
  })
})
