// Gene - Dec, 11, 2026: unit, server integration, and UI wiring tests for Live/Staging admin quick switch
import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  DEFAULT_LIVE_APP_URL,
  DEFAULT_STAGING_APP_URL,
  isLocalHostname,
  sanitizeEnvironmentUrl,
  buildEnvironmentSwitchUrl,
  isEnvironmentSwitchAdminRole,
  resolveEnvironmentSwitchState
} from '../src/utils/appEnvironment.js'
import {
  createAppServer,
  resolveServerRuntimeInfo,
  sanitizeRuntimeAppUrl
} from '../server.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const readRepo = (rel) => fs.readFileSync(path.resolve(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')

describe('Environment Quick Switch Utilities (appEnvironment.js)', () => {
  it('isLocalHostname detects loopback and .local hosts while rejecting live and staging domains', () => {
    assert.equal(isLocalHostname('localhost'), true)
    assert.equal(isLocalHostname('localhost:5173'), true)
    assert.equal(isLocalHostname('127.0.0.1:8080'), true)
    assert.equal(isLocalHostname('[::1]:5173'), true)
    assert.equal(isLocalHostname('::1'), true)
    assert.equal(isLocalHostname('workstation.local'), true)

    assert.equal(isLocalHostname('admin.switchfiber.ph'), false)
    assert.equal(isLocalHostname('staging-admin.switchfiber.ph'), false)
    assert.equal(isLocalHostname(''), false)
    assert.equal(isLocalHostname(null), false)
  })

  it('sanitizeEnvironmentUrl keeps http/https origins, strips credentials/query/hash, and rejects unsafe URLs', () => {
    assert.deepEqual(
      sanitizeEnvironmentUrl('https://user:pass@staging-admin.switchfiber.ph/admin/?foo=1#top'),
      {
        url: 'https://staging-admin.switchfiber.ph/admin',
        origin: 'https://staging-admin.switchfiber.ph',
        host: 'staging-admin.switchfiber.ph'
      }
    )

    assert.deepEqual(sanitizeEnvironmentUrl('https://admin.switchfiber.ph/'), {
      url: 'https://admin.switchfiber.ph',
      origin: 'https://admin.switchfiber.ph',
      host: 'admin.switchfiber.ph'
    })

    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'ftp://files.example.com',
      '/api',
      '',
      null,
      undefined
    ]) {
      assert.deepEqual(sanitizeEnvironmentUrl(bad), { url: '', origin: '', host: '' })
      assert.equal(sanitizeRuntimeAppUrl(bad), '')
    }
  })

  it('buildEnvironmentSwitchUrl preserves active routes and skips auth/error paths', () => {
    assert.equal(
      buildEnvironmentSwitchUrl('https://staging-admin.switchfiber.ph', '/applications'),
      'https://staging-admin.switchfiber.ph/applications'
    )
    assert.equal(
      buildEnvironmentSwitchUrl('https://admin.switchfiber.ph/', '//job-orders/in-progress/?tab=1#row'),
      'https://admin.switchfiber.ph/job-orders/in-progress'
    )
    assert.equal(
      buildEnvironmentSwitchUrl('https://admin.switchfiber.ph/portal/', '/settings'),
      'https://admin.switchfiber.ph/portal/settings'
    )

    for (const resetPath of ['', '/', '/login', '/LOGIN', '/not-found', '/404']) {
      assert.equal(
        buildEnvironmentSwitchUrl('https://admin.switchfiber.ph', resetPath),
        'https://admin.switchfiber.ph'
      )
    }

    assert.equal(buildEnvironmentSwitchUrl('javascript:alert(1)', '/settings'), '')
  })

  it('isEnvironmentSwitchAdminRole allows admin/developer roles and rejects non-admin roles', () => {
    for (const allowed of [
      'Super Admin',
      'Super Admin (SA1)',
      'SA1',
      'Developer',
      'Developer (DEV1)',
      'DEV1',
      'Admin',
      'Administrator',
      'SysAdmin',
      { role: 'Super Admin (SA1)' },
      { accessLevelName: 'Developer (DEV1)' },
      { shortCode: 'SA1' },
      { name: 'Admin' }
    ]) {
      assert.equal(isEnvironmentSwitchAdminRole(allowed), true, `Expected admin match for ${JSON.stringify(allowed)}`)
    }

    for (const denied of [
      'Supervisor',
      'Superintendent',
      'Billing Manager',
      'Billing Manager (BM1)',
      'Customer Support (CS1)',
      'Field Installation Team (FIT1)',
      'Cashier / Payment Collector (CPC1)',
      'Guest (GST1)',
      { role: 'Supervisor' },
      { accessLevelName: 'Cashier' },
      '',
      null,
      undefined
    ]) {
      assert.equal(isEnvironmentSwitchAdminRole(denied), false, `Expected denial for ${JSON.stringify(denied)}`)
    }
  })

  it('resolveEnvironmentSwitchState resolves Live, Staging, and Local switch targets with safe override precedence', () => {
    const onLive = resolveEnvironmentSwitchState({
      explicitEnv: 'production',
      hostname: 'admin.switchfiber.ph',
      routePath: '/settings'
    })
    assert.equal(onLive.isCurrentLive, true)
    assert.equal(onLive.isCurrentStaging, false)
    assert.equal(onLive.currentShortTag, 'LIVE')
    assert.equal(onLive.switchTargets.length, 1)
    assert.equal(onLive.switchTargets[0].key, 'staging')
    assert.equal(onLive.switchTargets[0].url, `${DEFAULT_STAGING_APP_URL}/settings`)

    const onAzureLive = resolveEnvironmentSwitchState({
      hostname: 'switchfiber-admin-dabtava9f3dteueh.eastasia-01.azurewebsites.net',
      routePath: '/applications'
    })
    assert.equal(onAzureLive.isCurrentLive, true)
    assert.equal(onAzureLive.switchTargets[0].url, `${DEFAULT_STAGING_APP_URL}/applications`)

    const onStaging = resolveEnvironmentSwitchState({
      explicitEnv: 'staging',
      hostname: 'staging-admin.switchfiber.ph',
      routePath: '/job-orders'
    })
    assert.equal(onStaging.isCurrentStaging, true)
    assert.equal(onStaging.isCurrentLive, false)
    assert.equal(onStaging.currentShortTag, 'STAGING')
    assert.equal(onStaging.switchTargets.length, 1)
    assert.equal(onStaging.switchTargets[0].key, 'production')
    assert.equal(onStaging.switchTargets[0].url, `${DEFAULT_LIVE_APP_URL}/job-orders`)

    const onAzureStaging = resolveEnvironmentSwitchState({
      hostname: 'switchfiber-admin-staging.azurewebsites.net',
      routePath: '/login'
    })
    assert.equal(onAzureStaging.isCurrentStaging, true)
    assert.equal(onAzureStaging.switchTargets[0].url, DEFAULT_LIVE_APP_URL)

    const onLocal = resolveEnvironmentSwitchState({
      hostname: 'localhost',
      routePath: '/subscribers'
    })
    assert.equal(onLocal.isCurrentLocal, true)
    assert.equal(onLocal.currentShortTag, 'LOCAL')
    assert.deepEqual(
      onLocal.switchTargets.map((item) => item.key),
      ['staging', 'production']
    )
    assert.equal(onLocal.switchTargets[0].url, `${DEFAULT_STAGING_APP_URL}/subscribers`)
    assert.equal(onLocal.switchTargets[1].url, `${DEFAULT_LIVE_APP_URL}/subscribers`)

    // Precedence: runtimeInfo > enabled appConfigs > envVars > defaults (with unsafe URL fallback)
    const fromEnv = resolveEnvironmentSwitchState({
      hostname: 'admin.switchfiber.ph',
      envVars: {
        VITE_LIVE_APP_URL: 'https://live-env.example.com',
        VITE_STAGING_APP_URL: 'https://staging-env.example.com'
      }
    })
    assert.equal(fromEnv.liveEnv.baseUrl, 'https://live-env.example.com')
    assert.equal(fromEnv.stagingEnv.baseUrl, 'https://staging-env.example.com')

    const fromAppConfig = resolveEnvironmentSwitchState({
      hostname: 'admin.switchfiber.ph',
      appConfigs: [
        { name: 'STAGING_APP_URL', value: 'https://disabled-staging.example.com', isEnable: false },
        { name: 'STAGING_APP_URL', value: 'https://cfg-staging.example.com', isEnable: true },
        { name: 'LIVE_APP_URL', value: 'javascript:alert(1)', isEnable: true }
      ],
      envVars: {
        VITE_LIVE_APP_URL: 'https://live-env.example.com',
        VITE_STAGING_APP_URL: 'https://staging-env.example.com'
      }
    })
    assert.equal(fromAppConfig.stagingEnv.baseUrl, 'https://cfg-staging.example.com')
    assert.equal(fromAppConfig.liveEnv.baseUrl, 'https://live-env.example.com')

    const fromRuntime = resolveEnvironmentSwitchState({
      hostname: 'admin.switchfiber.ph',
      runtimeInfo: {
        appEnv: 'staging',
        liveAppUrl: 'https://runtime-live.example.com',
        stagingAppUrl: 'https://runtime-staging.example.com'
      },
      appConfigs: [{ name: 'STAGING_APP_URL', value: 'https://cfg-staging.example.com', isEnable: true }],
      envVars: { VITE_STAGING_APP_URL: 'https://staging-env.example.com' }
    })
    assert.equal(fromRuntime.isCurrentStaging, true)
    assert.equal(fromRuntime.liveEnv.baseUrl, 'https://runtime-live.example.com')
    assert.equal(fromRuntime.stagingEnv.baseUrl, 'https://runtime-staging.example.com')
    assert.equal(fromRuntime.switchTargets[0].url, 'https://runtime-live.example.com')
  })
})

describe('Server /runtime-info Environment URL Overrides (server.js)', () => {
  let tempDistDir
  const activeServers = []

  after(async () => {
    while (activeServers.length > 0) {
      const srv = activeServers.pop()
      await new Promise((resolve) => srv.close(resolve))
    }
    if (tempDistDir) fs.rmSync(tempDistDir, { recursive: true, force: true })
  })

  it('resolveServerRuntimeInfo and /runtime-info expose sanitized liveAppUrl and stagingAppUrl', async () => {
    const info = resolveServerRuntimeInfo({
      env: {
        APP_ENV: 'staging',
        BACKEND_API_URL: 'https://staging-api.switchfiber.ph',
        LIVE_APP_URL: 'https://user:secret@admin.switchfiber.ph/?x=1',
        STAGING_APP_URL: 'https://staging-admin.switchfiber.ph/'
      }
    })
    assert.equal(info.liveAppUrl, 'https://admin.switchfiber.ph')
    assert.equal(info.stagingAppUrl, 'https://staging-admin.switchfiber.ph')

    tempDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'switchfiber-env-switch-'))
    fs.writeFileSync(path.join(tempDistDir, 'index.html'), '<html><body>SPA</body></html>', 'utf8')

    const srv = createAppServer({
      distDir: tempDistDir,
      appEnv: 'staging',
      backendBaseUrl: 'https://staging-api.switchfiber.ph',
      env: {
        LIVE_APP_URL: 'https://admin.switchfiber.ph',
        STAGING_APP_URL: 'https://staging-admin.switchfiber.ph'
      }
    })
    activeServers.push(srv)
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
    const baseUrl = `http://127.0.0.1:${srv.address().port}`

    const res = await fetch(`${baseUrl}/runtime-info`)
    const json = await res.json()
    assert.equal(res.status, 200)
    assert.equal(json.liveAppUrl, 'https://admin.switchfiber.ph')
    assert.equal(json.stagingAppUrl, 'https://staging-admin.switchfiber.ph')
  })
})

describe('Quick Switch Permissions & UI Component Wiring', () => {
  it('usePermissions exports canSwitchEnvironment and wires isEnvironmentSwitchAdminRole', () => {
    const permSrc = readRepo('src/composables/usePermissions.js')
    assert.match(permSrc, /isEnvironmentSwitchAdminRole/)
    assert.match(permSrc, /export\s*\{[^}]*canSwitchEnvironment[^}]*\}/)
    assert.match(permSrc, /return\s*\{[\s\S]*canSwitchEnvironment[\s\S]*\}/)
  })

  it('Navbar.vue renders admin-only new-tab quick switch links inside profile dropdown', () => {
    const navbarSrc = readRepo('src/components/Navbar.vue')
    const tpl = stripHtmlComments(navbarSrc.slice(0, navbarSrc.indexOf('<script')))
    assert.match(tpl, /v-if="showEnvQuickSwitch"[\s\S]*sfa-tracker-navbar-env-switch/)
    assert.match(tpl, /target="_blank"/)
    assert.match(tpl, /rel="noopener noreferrer"/)
    assert.match(navbarSrc, /useEnvironmentSwitch/)
  })

  it('EnvironmentBanner.vue shows Open Live link only when authenticated and allowed without calling usePermissions directly', () => {
    const bannerSrc = readRepo('src/components/EnvironmentBanner.vue')
    const tpl = stripHtmlComments(bannerSrc.slice(0, bannerSrc.indexOf('<script')))
    const script = bannerSrc.slice(bannerSrc.indexOf('<script'))

    assert.match(tpl, /v-if="showBannerLiveSwitch"/)
    assert.match(tpl, /sfa-tracker-env-banner-live-link/)
    assert.match(tpl, /target="_blank"/)
    assert.match(tpl, /rel="noopener noreferrer"/)
    assert.match(script, /authStore\.isAuthenticated\s*&&\s*canSwitchEnvironment\.value/)
    assert.doesNotMatch(script, /usePermissions\s*\(/, 'EnvironmentBanner mounts on /login and must not trigger permission fetches')
  })

  it('Settings.vue wires header pills and EnvironmentQuickSwitchCard while preserving Super-Admin-only DeveloperServerInfoCard', () => {
    const settingsSrc = readRepo('src/views/Settings.vue')
    const tpl = stripHtmlComments(settingsSrc.slice(0, settingsSrc.indexOf('<script')))

    assert.match(tpl, /v-if="showEnvQuickSwitch"[\s\S]*sfa-tracker-settings-env-switch-link/)
    assert.match(tpl, /<EnvironmentQuickSwitchCard[\s\S]*?v-if="canSwitchEnvironment"/)
    assert.match(tpl, /<DeveloperServerInfoCard[\s\S]*?v-if="isSuperAdmin"/)
    assert.match(tpl, /<button[^>]*v-if="isSuperAdmin"[^>]*sfa-tracker-settings-server-badge/)

    const cardSrc = readRepo('src/components/EnvironmentQuickSwitchCard.vue')
    const cardTpl = stripHtmlComments(cardSrc.slice(0, cardSrc.indexOf('<script')))
    assert.match(cardTpl, /sfa-tracker-settings-env-switch-card/)
    assert.match(cardTpl, /target="_blank"/)
    assert.match(cardTpl, /rel="noopener noreferrer"/)
  })
})
