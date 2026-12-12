// Gene - Nov, 29, 2026: Unit & wiring tests for SwitchFiber staging/non-production environment guardrails and Azure workflow

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  NON_PRODUCTION_ENVS,
  normalizeAppEnv,
  isStagingHostname,
  resolveAppEnvironment,
  getAppEnvironment,
  formatEnvironmentTitle
} from '../src/utils/appEnvironment.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

describe('App Environment Detection & Title Guardrails (appEnvironment.js)', () => {
  it('normalizes explicit environment names cleanly', () => {
    assert.equal(normalizeAppEnv('  STAGING  '), 'staging')
    assert.equal(normalizeAppEnv('UAT'), 'uat')
    assert.equal(normalizeAppEnv(''), '')
    assert.equal(normalizeAppEnv(null), '')
    assert.equal(normalizeAppEnv(undefined), '')
  })

  it('detects staging hostnames while ignoring production and local hosts', () => {
    assert.equal(isStagingHostname('staging.switchfiber.ph'), true)
    assert.equal(isStagingHostname('switchfiber-admin-staging.azurewebsites.net'), true)
    assert.equal(isStagingHostname('app.staging.example.com'), true)
    assert.equal(isStagingHostname('staging-admin.switchfiber.ph'), true)

    assert.equal(isStagingHostname('admin.switchfiber.ph'), false)
    assert.equal(isStagingHostname('localhost'), false)
    assert.equal(isStagingHostname('127.0.0.1'), false)
    assert.equal(isStagingHostname(''), false)
    assert.equal(isStagingHostname(null), false)
  })

  it('resolves non-production envs (staging, uat, qa, preview) and defaults safely to production', () => {
    for (const envName of NON_PRODUCTION_ENVS) {
      const resolved = resolveAppEnvironment({ explicitEnv: envName, hostname: 'localhost' })
      assert.equal(resolved.env, envName)
      assert.equal(resolved.label, envName.toUpperCase())
      assert.equal(resolved.isNonProduction, true)
      assert.equal(resolved.isProduction, false)
      assert.equal(resolved.isStaging, envName === 'staging')
    }

    const prod = resolveAppEnvironment({ explicitEnv: 'production', hostname: 'admin.switchfiber.ph' })
    assert.deepEqual(prod, {
      env: 'production',
      label: '',
      isStaging: false,
      isNonProduction: false,
      isProduction: true
    })

    const unset = resolveAppEnvironment()
    assert.deepEqual(unset, prod)
  })

  it('forces non-production status on staging hostnames even if explicitEnv is production or unset', () => {
    const hostOverridesProd = resolveAppEnvironment({
      explicitEnv: 'production',
      hostname: 'switchfiber-admin-staging.azurewebsites.net'
    })
    assert.equal(hostOverridesProd.env, 'staging')
    assert.equal(hostOverridesProd.label, 'STAGING')
    assert.equal(hostOverridesProd.isStaging, true)
    assert.equal(hostOverridesProd.isNonProduction, true)
    assert.equal(hostOverridesProd.isProduction, false)

    const hostWithUat = resolveAppEnvironment({
      explicitEnv: 'uat',
      hostname: 'staging.switchfiber.ph'
    })
    assert.equal(hostWithUat.env, 'uat')
    assert.equal(hostWithUat.label, 'UAT')
    assert.equal(hostWithUat.isStaging, false)
    assert.equal(hostWithUat.isNonProduction, true)
  })

  it('getAppEnvironment falls back safely to production in Node test environments', () => {
    const envInfo = getAppEnvironment()
    assert.equal(envInfo.env, 'production')
    assert.equal(envInfo.isProduction, true)
  })

  it('formats browser titles with [ENV] prefix on non-production without double-prefixing', () => {
    const stagingEnv = resolveAppEnvironment({ explicitEnv: 'staging' })
    const prodEnv = resolveAppEnvironment({ explicitEnv: 'production' })

    assert.equal(
      formatEnvironmentTitle('SwitchFiber Admin | Home', stagingEnv),
      '[STAGING] SwitchFiber Admin | Home'
    )
    assert.equal(
      formatEnvironmentTitle('[STAGING] SwitchFiber Admin | Home', stagingEnv),
      '[STAGING] SwitchFiber Admin | Home'
    )
    assert.equal(
      formatEnvironmentTitle('SwitchFiber Admin | Home', prodEnv),
      'SwitchFiber Admin | Home'
    )
    assert.equal(formatEnvironmentTitle('', stagingEnv), '')
  })
})

describe('Staging UI Banner, Router & Azure Workflow Wiring', () => {
  it('EnvironmentBanner.vue renders non-production banner driven by getAppEnvironment', () => {
    const bannerSrc = fs.readFileSync(
      path.resolve(rootDir, 'src/components/EnvironmentBanner.vue'),
      'utf8'
    )
    assert.match(bannerSrc, /getAppEnvironment/)
    assert.match(bannerSrc, /v-if="envInfo\.isNonProduction"/)
    assert.match(bannerSrc, /sfa-tracker-env-banner/)
    assert.match(bannerSrc, /\{\{\s*envInfo\.label\s*\}\}\s*ENVIRONMENT/)
  })

  it('AppLayout.vue and AuthLayout.vue mount EnvironmentBanner cleanly', () => {
    const appLayoutSrc = fs.readFileSync(
      path.resolve(rootDir, 'src/layouts/AppLayout.vue'),
      'utf8'
    )
    assert.match(appLayoutSrc, /import EnvironmentBanner from ['"]\.\.\/components\/EnvironmentBanner\.vue['"]/)
    assert.match(appLayoutSrc, /<EnvironmentBanner\s*\/>/)

    const authLayoutSrc = fs.readFileSync(
      path.resolve(rootDir, 'src/layouts/AuthLayout.vue'),
      'utf8'
    )
    assert.match(authLayoutSrc, /import EnvironmentBanner from ['"]\.\.\/components\/EnvironmentBanner\.vue['"]/)
    assert.match(authLayoutSrc, /<EnvironmentBanner\s*\/>/)
    assert.match(authLayoutSrc, /sfa-tracker-auth-layout-wrapper/)
  })

  it('router/index.js formats document.title via formatEnvironmentTitle while keeping APP_TITLE intact', () => {
    const routerSrc = fs.readFileSync(path.resolve(rootDir, 'src/router/index.js'), 'utf8')
    assert.ok(routerSrc.includes("const APP_TITLE = 'SwitchFiber Admin'"))
    assert.match(routerSrc, /import\s*\{\s*getAppEnvironment,\s*formatEnvironmentTitle\s*\}\s*from\s*['"]\.\.\/utils\/appEnvironment\.js['"]/)
    assert.match(routerSrc, /formatEnvironmentTitle\(baseDocumentTitle,\s*getAppEnvironment\(\)\)/)
  })

  // Gene - Dec, 12, 2026: verify appConfig store keeps [ENV] prefix when rewriting document.title
  it('appConfig store formats document.title via formatEnvironmentTitle', () => {
    const appConfigSrc = fs.readFileSync(path.resolve(rootDir, 'src/stores/appConfig.js'), 'utf8')
    assert.match(appConfigSrc, /import\s*\{\s*getAppEnvironment,\s*formatEnvironmentTitle\s*\}\s*from\s*['"]\.\.\/utils\/appEnvironment\.js['"]/)
    assert.match(appConfigSrc, /formatEnvironmentTitle\(baseTitle,\s*getAppEnvironment\(\)\)/)
  })

  it('staging_switchfiber-admin.yml triggers on staging branch with GitHub staging environment and Azure slot/app vars', () => {
    const workflowSrc = fs.readFileSync(
      path.resolve(rootDir, '.github/workflows/staging_switchfiber-admin.yml'),
      'utf8'
    )
    assert.match(workflowSrc, /-\s*['"]?staging['"]?/)
    assert.match(workflowSrc, /workflow_dispatch:/)
    assert.match(workflowSrc, /VITE_APP_ENV:\s*['"]staging['"]/)
    assert.match(workflowSrc, /npm run lint/)
    assert.match(workflowSrc, /npm test/)
    assert.match(workflowSrc, /npm run build/)
    assert.match(workflowSrc, /environment:\s*\n\s*name:\s*staging/)
    assert.match(workflowSrc, /AZURE_STAGING_CLIENT_ID/)
    assert.match(workflowSrc, /AZURE_STAGING_TENANT_ID/)
    assert.match(workflowSrc, /AZURE_STAGING_SUBSCRIPTION_ID/)
    assert.match(workflowSrc, /AZURE_STAGING_WEBAPP_NAME/)
    assert.match(workflowSrc, /AZURE_STAGING_WEBAPP_SLOT/)
    assert.match(workflowSrc, /x-app-env:.*staging/)
    assert.match(workflowSrc, /x-robots-tag:.*noindex/)
  })
})
