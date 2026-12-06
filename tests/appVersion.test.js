// Gene - Dec, 2, 2026: Unit and integration tests for release versioning, SemVer bump helper, and UI/CI/server wiring
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  normalizeVersionTag,
  normalizeShortCommit,
  formatBuildTimestamp,
  resolveAppVersionInfo,
  getAppVersionInfo
} from '../src/utils/appVersion.js'
import {
  computeNextSemver,
  updateChangelogContent
} from '../scripts/bump_version.js'
import { resolveServerAppVersion } from '../server.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepo = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')

describe('Release Version & Build Metadata Utilities', () => {
  test('normalizeVersionTag strips refs/tags/ and v prefix cleanly with 1.0.0 fallback', () => {
    assert.deepEqual(normalizeVersionTag('1.4.2'), { version: '1.4.2', versionTag: 'v1.4.2' })
    assert.deepEqual(normalizeVersionTag('v1.4.2'), { version: '1.4.2', versionTag: 'v1.4.2' })
    assert.deepEqual(normalizeVersionTag('refs/tags/v2.0.1'), { version: '2.0.1', versionTag: 'v2.0.1' })
    assert.deepEqual(normalizeVersionTag(''), { version: '1.0.0', versionTag: 'v1.0.0' })
    assert.deepEqual(normalizeVersionTag(null), { version: '1.0.0', versionTag: 'v1.0.0' })
  })

  test('normalizeShortCommit validates hex SHAs and truncates to 7 chars', () => {
    assert.equal(normalizeShortCommit('51B069ABCDEF1234567890'), '51b069a')
    assert.equal(normalizeShortCommit('abcdef1'), 'abcdef1')
    assert.equal(normalizeShortCommit('not-a-sha'), '')
    assert.equal(normalizeShortCommit('1234'), '')
    assert.equal(normalizeShortCommit(''), '')
  })

  test('resolveAppVersionInfo formats production and staging versions, build badges, and safe fallbacks', () => {
    const prod = resolveAppVersionInfo({
      version: 'v1.2.3',
      commit: '51b069a1234567',
      buildNumber: '42',
      buildTime: '2026-12-02T02:55:00.000Z',
      envInfo: { env: 'production', isNonProduction: false }
    })

    assert.equal(prod.version, '1.2.3')
    assert.equal(prod.versionTag, 'v1.2.3')
    assert.equal(prod.displayVersion, 'v1.2.3')
    assert.equal(prod.fullDisplayVersion, 'v1.2.3-production')
    assert.equal(prod.buildBadge, '#42 • 51b069a')
    assert.ok(prod.buildTimeFormatted.length > 0)
    assert.ok(prod.tooltip.includes('v1.2.3-production'))
    assert.ok(prod.tooltip.includes('#42 • 51b069a'))

    const staging = resolveAppVersionInfo({
      version: '1.2.3',
      commit: 'abc1234',
      buildNumber: '',
      buildTime: '',
      envInfo: { env: 'staging', isNonProduction: true }
    })

    assert.equal(staging.displayVersion, 'v1.2.3-staging')
    assert.equal(staging.fullDisplayVersion, 'v1.2.3-staging')
    assert.equal(staging.buildBadge, 'abc1234')
    assert.equal(staging.buildTimeFormatted, '')

    const bare = getAppVersionInfo()
    assert.equal(bare.versionTag, 'v1.0.0')
    assert.equal(formatBuildTimestamp('invalid-date'), '')
  })
})

describe('SemVer Release Bump Helper (scripts/bump_version.js)', () => {
  test('computeNextSemver increments patch, minor, major, accepts explicit versions, and rejects invalid input', () => {
    assert.equal(computeNextSemver('1.0.0', 'patch'), '1.0.1')
    assert.equal(computeNextSemver('1.0.4', 'minor'), '1.1.0')
    assert.equal(computeNextSemver('1.2.9', 'major'), '2.0.0')
    assert.equal(computeNextSemver('1.0.0', 'v2.3.4'), '2.3.4')
    assert.equal(computeNextSemver('1.0.0', '2.3.4'), '2.3.4')

    assert.throws(() => computeNextSemver('1.0.0', ''), /Missing version bump target/)
    assert.throws(() => computeNextSemver('1.0.0', 'bogus'), /Invalid version target/)
    assert.throws(() => computeNextSemver('invalid', 'patch'), /Invalid current version/)
  })

  test('updateChangelogContent prepends dated section idempotently', () => {
    const sample = '# Changelog\n\n---\n\n## [1.0.0] - 2026-08-27\n\n### Added\n- Initial release.\n'
    const updated = updateChangelogContent(sample, '1.0.1', '2026-12-02')
    assert.ok(updated.indexOf('## [1.0.1] - 2026-12-02') !== -1)
    assert.ok(updated.indexOf('## [1.0.1] - 2026-12-02') < updated.indexOf('## [1.0.0] - 2026-08-27'))

    const secondPass = updateChangelogContent(updated, '1.0.1', '2026-12-02')
    assert.equal(secondPass, updated, 'Should not duplicate existing version heading')
  })
})

describe('UI, Server & CI Release Versioning Wiring', () => {
  test('vite.config.js injects __APP_VERSION__, __APP_COMMIT__, __APP_BUILD_NUMBER__, and __APP_BUILD_TIME__', () => {
    const viteCfg = readRepo('vite.config.js')
    assert.match(viteCfg, /__APP_VERSION__:/)
    assert.match(viteCfg, /__APP_COMMIT__:/)
    assert.match(viteCfg, /__APP_BUILD_NUMBER__:/)
    assert.match(viteCfg, /__APP_BUILD_TIME__:/)
  })

  test('Navbar.vue renders live release version footer inside the profile dropdown', () => {
    const navbarSrc = readRepo('src/components/Navbar.vue')
    const activeTpl = stripHtmlComments(navbarSrc.slice(0, navbarSrc.indexOf('<script')))
    assert.match(activeTpl, /sfa-tracker-navbar-version-row/)
    assert.match(activeTpl, /appVersionInfo\.displayVersion/)
    assert.match(navbarSrc, /getAppVersionInfo/)
    // Gene - Dec, 6, 2026: verify visible build timestamp under navbar version row
    assert.match(activeTpl, /sfa-tracker-navbar-build-time/)
    assert.match(activeTpl, /appVersionInfo\.buildTimeFormatted/)
  })

  // Gene - Dec, 6, 2026: verify sidebar footer shows version, build badge, and build date/time
  test('Sidebar.vue renders live release version, build badge, and build timestamp in footer', () => {
    const sidebarSrc = readRepo('src/components/Sidebar.vue')
    const activeTpl = stripHtmlComments(sidebarSrc.slice(0, sidebarSrc.indexOf('<script')))
    assert.match(activeTpl, /sfa-tracker-sidebar-version/)
    assert.match(activeTpl, /appVersionInfo\.displayVersion/)
    assert.match(activeTpl, /appVersionInfo\.buildBadge/)
    assert.match(activeTpl, /appVersionInfo\.buildTimeFormatted/)
    assert.match(sidebarSrc, /getAppVersionInfo/)
  })

  test('Settings.vue replaces hardcoded v1.2.0-production with live appVersionInfo in header and system info', () => {
    const settingsSrc = readRepo('src/views/Settings.vue')
    const activeTpl = stripHtmlComments(settingsSrc.slice(0, settingsSrc.indexOf('<script')))
    assert.doesNotMatch(activeTpl, /v1\.2\.0-production/, 'Hardcoded v1.2.0-production must not remain active in Settings.vue')
    assert.match(activeTpl, /sfa-tracker-settings-version-badge/)
    assert.match(activeTpl, /appVersionInfo\.displayVersion/)
    assert.match(activeTpl, /appVersionInfo\.fullDisplayVersion/)
    // Gene - Dec, 6, 2026: verify Settings header pill includes build timestamp
    assert.match(activeTpl, /sfa-tracker-settings-version-badge[\s\S]*?appVersionInfo\.buildTimeFormatted/)
    assert.match(settingsSrc, /getAppVersionInfo/)
  })

  test('server.js resolves release version and sets X-App-Version header on /healthz', () => {
    const serverSrc = readRepo('server.js')
    assert.match(serverSrc, /res\.setHeader\('X-App-Version', SERVER_APP_VERSION\)/)
    assert.equal(resolveServerAppVersion({ APP_VERSION: 'refs/tags/v1.5.0' }), 'v1.5.0')
    assert.equal(resolveServerAppVersion({ APP_VERSION: '1.5.0' }), 'v1.5.0')
    assert.match(resolveServerAppVersion({}), /^v\d+\.\d+\.\d+/)
  })

  test('GitHub Actions workflows and package.json expose release versioning hooks', () => {
    const mainWf = readRepo('.github/workflows/main_switchfiber-admin.yml')
    const stagingWf = readRepo('.github/workflows/staging_switchfiber-admin.yml')
    const releaseWf = readRepo('.github/workflows/release.yml')
    // Gene - Dec, 6, 2026: also verify IIS workflow injects GitHub build number and commit SHA
    const iisWf = readRepo('.github/workflows/deploy-ms-server.yml')
    const pkg = JSON.parse(readRepo('package.json'))

    /*
    for (const [name, wf] of [
      ['main', mainWf],
      ['staging', stagingWf],
      ['release', releaseWf]
    ]) {
    */
    for (const [name, wf] of [
      ['main', mainWf],
      ['staging', stagingWf],
      ['release', releaseWf],
      ['deploy-ms-server', iisWf]
    ]) {
      assert.match(wf, /VITE_BUILD_NUMBER:\s*\$\{\{\s*github\.run_number\s*\}\}/, `${name} workflow must inject VITE_BUILD_NUMBER`)
      assert.match(wf, /VITE_APP_COMMIT:\s*\$\{\{\s*github\.sha\s*\}\}/, `${name} workflow must inject VITE_APP_COMMIT`)
    }
    assert.match(releaseWf, /VITE_APP_VERSION:/)

    assert.equal(pkg.scripts['release:patch'], 'node scripts/bump_version.js patch')
    assert.equal(pkg.scripts['release:minor'], 'node scripts/bump_version.js minor')
    assert.equal(pkg.scripts['release:major'], 'node scripts/bump_version.js major')
  })
})
