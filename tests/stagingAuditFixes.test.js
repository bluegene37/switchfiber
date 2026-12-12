// Gene - Dec, 12, 2026: regression and unit tests for staging CRUD audit fixes
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { EndpointColumns } from '../src/models/columns.js'
import { resolveRequiredFields } from '../src/models/requiredFields.js'
import {
  MONITORED_ENDPOINTS,
  HEALTH_PROBE_CONCURRENCY,
  HEALTH_PROBE_TIMEOUT_MS,
  SLOW_HEALTH_PROBE_TIMEOUT_MS,
  probePathFor,
  timeoutForProbe
} from '../src/models/monitoredEndpoints.js'
import { buildMissingMenusToSeed, seedMissingMenus, linkMenusToAccessLevels } from '../src/utils/menuSeeder.js'
import { LEAF_MENU_CATALOG_ENTRIES, isParentMenu } from '../src/constants/menuCatalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')

describe('Staging Audit Fixes Suite', () => {
  it('appConfig.js keeps [ENV] tab title prefix via formatEnvironmentTitle', () => {
    const appConfigSrc = read('src/stores/appConfig.js')
    assert.match(appConfigSrc, /formatEnvironmentTitle\(baseTitle,\s*getAppEnvironment\(\)\)/)
  })

  it('Invoice view, AccountingDashboard, columns, and requiredFields target populated /Invoice while keeping Invoices compatibility', () => {
    const fmSrc = stripBlockComments(read('src/views/FileMaintenance.vue'))
    assert.match(fmSrc, /'\/invoice':\s*\{[\s\S]*?endpoint:\s*'Invoice'/)

    const dashSrc = read('src/views/AccountingDashboard.vue')
    const activeDash = dashSrc
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n')
    assert.ok(activeDash.includes("apiClient.get('/Invoice')"), 'AccountingDashboard must query /Invoice first')
    assert.ok(activeDash.includes("unwrap(res).length > 0 ? res : apiClient.get('/Invoices')"), 'AccountingDashboard must fall back when /Invoice is empty')

    assert.ok(Array.isArray(EndpointColumns.Invoice) && EndpointColumns.Invoice.includes('totalAmount'))
    assert.ok(Array.isArray(EndpointColumns.Invoices) && EndpointColumns.Invoices.includes('amount'))
    assert.ok(Array.isArray(EndpointColumns.BillingStatuses) && EndpointColumns.BillingStatuses.includes('name'))

    assert.deepEqual(
      resolveRequiredFields('Invoice', EndpointColumns.Invoice, 'create'),
      ['accountNo', 'totalAmount', 'dueDate']
    )

    const dtSrc = read('src/components/DynamicApiTable.vue')
    assert.ok(dtSrc.includes("ep === 'billingstatuses'"), 'isStringAuditEndpoint must recognize BillingStatuses')
  })

  it('MONITORED_ENDPOINTS uses lightweight probe paths, covers missing CRUD entities, and assigns slow timeouts', () => {
    const expectedPaths = [
      '/AccessLevel',
      '/AccesslevelMenu',
      '/Barangays',
      '/BillingStatuses',
      '/LCPNapLocations',
      '/Menus',
      '/ServiceOrders',
      '/Invoice'
    ]
    for (const p of expectedPaths) {
      assert.ok(MONITORED_ENDPOINTS.some(e => e.path === p), `MONITORED_ENDPOINTS must monitor ${p}`)
    }

    // const payments = MONITORED_ENDPOINTS.find(e => e.path === '/Payments')
    // assert.equal(probePathFor(payments), '/Payments/search?accountNo=__probe__')
    //
    // const jobOrders = MONITORED_ENDPOINTS.find(e => e.path === '/JobOrders')
    // assert.equal(probePathFor(jobOrders), '/JobOrders/status-date?status=__probe__')
    // Gene - Dec, 12, 2026: verify all 7 migrated tables use /v2 single-row health probes
    for (const [pathKey, expectedV2] of [
      ['/Applications', '/v2/Applications?pageNumber=1&pageSize=1'],
      ['/JobOrders', '/v2/JobOrders?pageNumber=1&pageSize=1'],
      ['/Invoice', '/v2/Invoice?pageNumber=1&pageSize=1'],
      ['/BillingDetails', '/v2/BillingDetails?pageNumber=1&pageSize=1'],
      ['/Discounts', '/v2/Discounts?pageNumber=1&pageSize=1'],
      ['/Payments', '/v2/Payments?pageNumber=1&pageSize=1'],
      ['/ServiceOrders', '/v2/ServiceOrders?pageNumber=1&pageSize=1']
    ]) {
      const entry = MONITORED_ENDPOINTS.find(e => e.path === pathKey)
      assert.equal(probePathFor(entry), expectedV2)
      assert.ok(!entry.slow, `${pathKey} v2 probe should not be marked slow`)
    }

    assert.equal(HEALTH_PROBE_CONCURRENCY, 3)
    assert.equal(timeoutForProbe({ slow: false }), HEALTH_PROBE_TIMEOUT_MS)
    assert.equal(timeoutForProbe({ slow: true }), SLOW_HEALTH_PROBE_TIMEOUT_MS)
    assert.equal(SLOW_HEALTH_PROBE_TIMEOUT_MS, 30000)

    const navbarSrc = read('src/components/Navbar.vue')
    assert.ok(navbarSrc.includes('HEALTH_PROBE_CONCURRENCY'), 'Navbar must throttle probe concurrency')
    assert.ok(navbarSrc.includes('timeoutForProbe(check)'), 'Navbar must pass per-endpoint timeout')
    assert.ok(navbarSrc.includes('healthInitTimer = setTimeout'), 'Navbar must defer initial probe slightly')
    assert.ok(navbarSrc.includes('HEALTH_CHECKS.filter(c => !c.slow)'), 'Navbar passive mount must skip slow full-table probes')
    assert.ok(navbarSrc.includes('refreshNotifications({ includeSlow: true })'), 'Opening notifications bell must include slow probes')
  })

  it('DynamicApiTable uses lightweight fetchPlansLookup and avoids per-row JobOrder 404 flooding on initial load', () => {
    const dtSrc = read('src/components/DynamicApiTable.vue')
    assert.ok(dtSrc.includes('const fetchPlansLookup = (force = false) =>'), 'DynamicApiTable must define fetchPlansLookup')
    assert.ok(dtSrc.includes('if (needsPlanLookup.value) fetchPlansLookup()'), 'refreshTableLookups must call fetchPlansLookup')
    assert.ok(dtSrc.includes('bulkPreindexSucceeded = true'), 'syncVisibleApplicationJobOrderLinks must mark unmatched rows unlinked after bulk lookup')
    assert.ok(!dtSrc.includes('const workers = Array.from({ length: Math.min(concurrency, queue.length) }') || dtSrc.includes('//   const workers = Array.from({ length: Math.min(concurrency, queue.length) }'), 'Active table mount must not fan out per-row JobOrder calls')
  })

  it('LcpNapMap tracks photo flags and skips GetReadingImage when a site has no readingImage', () => {
    const mapSrc = read('src/views/LcpNapMap.vue')
    assert.ok(mapSrc.includes('hasReadingImage: Boolean('), 'LcpNapMap must record hasReadingImage flag')
    assert.ok(mapSrc.includes('!readingUrl && site.hasReadingImage !== false'), 'LcpNapMap must gate GetReadingImage behind hasReadingImage !== false')
  })

  it('usePermissions queries /AccesslevelMenu once and excludes parent folders from unresolvedMenuCodes', () => {
    const permSrc = read('src/composables/usePermissions.js')
    const activeLines = permSrc.split('\n').filter(l => !l.trim().startsWith('//')).join('\n')
    assert.ok(!activeLines.includes('/AccesslevelMenu/${levelId}'), 'usePermissions must not query AccesslevelMenu/{levelId}')
    assert.ok(activeLines.includes('!isParentMenu(code) && !codeToIdsMap.has(code)'), 'unresolvedMenuCodes must exclude folder groups')
  })

  it('menuSeeder detects missing leaf menus, creates int32 payloads cleanly, and is idempotent', async () => {
    const sampleRows = [
      { id: 1, name: 'Main Dashboard (MD1)' },
      { id: 2, name: 'Promo (PR1)' }
    ]
    const missing = buildMissingMenusToSeed(sampleRows)
    assert.ok(missing.length > 0)
    assert.ok(missing.every(m => !isParentMenu(m.code)), 'menuSeeder must never emit parent folder groups')
    assert.ok(!missing.some(m => m.code === 'dashboard.main' || m.code === 'file-maintenance.promo'), 'Already seeded menus must be excluded')

    const createdPayloads = []
    let store = LEAF_MENU_CATALOG_ENTRIES
      .filter(e => e.serverMenu && e.code !== 'file-maintenance.promo' && e.code !== 'file-maintenance.status')
      .map((e, i) => ({ id: i + 1, name: `${e.serverMenu} (${e.shortCode})` }))

    const firstPass = await seedMissingMenus({
      listMenus: async () => store,
      createMenu: async (payload) => {
        createdPayloads.push(payload)
        const rec = { id: store.length + 1, ...payload }
        store.push(rec)
        return rec
      },
      loggedInUserId: 2
    })

    assert.equal(firstPass.created.length, 2)
    assert.equal(firstPass.failed.length, 0)
    assert.equal(typeof createdPayloads[0].createdBy, 'number')
    assert.equal(createdPayloads[0].createdBy, 2)
    assert.equal(createdPayloads[0].modifiedBy, 2)
    assert.ok(typeof createdPayloads[0].createdDate === 'string' && createdPayloads[0].createdDate.includes('T'))

    const secondPass = await seedMissingMenus({
      listMenus: async () => store,
      createMenu: async (payload) => payload,
      loggedInUserId: 2
    })
    assert.equal(secondPass.created.length, 0)
    assert.equal(secondPass.failed.length, 0)
  })

  it('linkMenusToAccessLevels and seedMissingMenus auto-link newly seeded menus idempotently', async () => {
    const linkStore = [{ id: 1, accessLevelId: 4, menuId: 50 }]
    const linkRes = await linkMenusToAccessLevels({
      menuIds: [50, 51],
      accessLevelIds: [4],
      listAccessLevelMenus: async () => linkStore,
      createAccessLevelMenu: async (payload) => {
        const rec = { id: linkStore.length + 1, ...payload }
        linkStore.push({ id: rec.id, accessLevelId: payload.accesslevel_id, menuId: payload.menu_id })
        return rec
      }
    })
    assert.equal(linkRes.linked.length, 1)
    assert.equal(linkRes.linked[0].menuId, 51)
    assert.equal(linkRes.skippedCount, 1)
    assert.equal(linkRes.failed.length, 0)

    const menuStore = LEAF_MENU_CATALOG_ENTRIES
      .filter(e => e.serverMenu && e.code !== 'file-maintenance.promo')
      .map((e, i) => ({ id: i + 1, name: `${e.serverMenu} (${e.shortCode})` }))
    const seedLinks = []
    const autoSeedRes = await seedMissingMenus({
      listMenus: async () => menuStore,
      createMenu: async (payload) => {
        const rec = { id: 99, ...payload }
        menuStore.push(rec)
        return rec
      },
      loggedInUserId: 2,
      grantAccessLevelIds: [4],
      listAccessLevelMenus: async () => seedLinks,
      createAccessLevelMenu: async (payload) => {
        const rec = { id: seedLinks.length + 1, accessLevelId: payload.accesslevel_id, menuId: payload.menu_id }
        seedLinks.push(rec)
        return rec
      }
    })
    assert.equal(autoSeedRes.created.length, 1)
    assert.equal(autoSeedRes.linked.length, 1)
    assert.deepEqual(seedLinks[0], { id: 1, accessLevelId: 4, menuId: 99 })
  })

  // Gene - Dec, 12, 2026: keep /Payments out of initial Promise.allSettled in AccountingDashboard so it only loads on empty invoices
  it('AccountingDashboard skips eager /Payments in Promise.allSettled and fetches /Payments only as fallback', () => {
    const activeDash = stripBlockComments(read('src/views/AccountingDashboard.vue'))
      .split('\n')
      .filter(l => !l.trim().startsWith('//'))
      .join('\n')

    const settledMatch = activeDash.match(/await\s+Promise\.allSettled\(\s*\[([\s\S]*?)\]\s*\)/)
    assert.ok(settledMatch, 'Expected Promise.allSettled([...]) in active AccountingDashboard code')
    assert.ok(
      !settledMatch[1].includes("'/Payments'"),
      'Promise.allSettled in AccountingDashboard must not eagerly fetch /Payments'
    )
    assert.match(
      activeDash,
      /if\s*\(!Array\.isArray\(loadedInvoices\)\s*\|\|\s*loadedInvoices\.length === 0\)\s*\{[\s\S]*?apiClient\.get\('\/Payments'\)/,
      'AccountingDashboard must fetch /Payments only when loadedInvoices is empty'
    )
  })
})
