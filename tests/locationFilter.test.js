// Gene - Dec, 13, 2026: unit, store, scan, and source-wiring tests for City/Town -> Barangay location filter and navigator
import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'

import apiClient from '../src/services/api.js'
import { useLocationStore } from '../src/stores/locations.js'
import {
  endpointSupportsLocationFilter,
  normalizeExactLocation,
  normalizeLooseLocation,
  isNoiseLocationValue,
  buildLocationTree,
  getBarangaysForCity,
  matchesLocationFilter,
  filterLocationTree,
  buildFallbackRowsFromPsgc
} from '../src/utils/locationCatalog.js'
import {
  getResidualV2ClientFilters,
  fetchV2WindowForResidualFilters
} from '../src/utils/v2ResidualFilterScan.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')

describe('locationCatalog helpers', () => {
  const sampleBarangays = [
    { id: 1, name: 'Bangad', city: 'Binangonan' },
    { id: 3, name: 'Bilibiran', city: 'Binangonan' },
    { id: 7, name: 'Calumpang', city: 'Binangonan' },
    { id: 20, name: 'Libis', city: 'Binangonan' },
    { id: 31, name: 'Pila Pila', city: 'Binangonan' },
    { id: 35, name: 'San Carlos Heights', city: 'Binangonan' },
    { id: 42, name: 'Bagumbayan', city: 'Angono' },
    { id: 44, name: 'Mahabang Parang', city: 'Angono' },
    { id: 45, name: 'Mahabang Parang', city: 'Binangonan' },
    { id: 99, name: 'test barangay', city: 'test' },
    { id: 100, name: 'All', city: 'All' },
    { id: 101, name: '123', city: '' }
  ]

  it('builds a sorted City/Town -> Barangay tree excluding noise and preserving canonical spellings', () => {
    const extraRows = [
      { id: 9001, city: 'binangonan', barangay: 'Libis (Pob.)' },
      { id: 9002, city: 'Cainta', barangay: 'San Isidro' },
      { id: 9003, city: 'All', barangay: 'N/A' }
    ]

    const tree = buildLocationTree(sampleBarangays, extraRows)
    assert.deepEqual(tree.cities.map(c => c.name), ['Angono', 'Binangonan', 'Cainta'])
    assert.equal(tree.totalCities, 3)

    const binBrgys = getBarangaysForCity(tree, 'Binangonan').map(b => b.name)
    assert.deepEqual(binBrgys, [
      'Bangad',
      'Bilibiran',
      'Calumpang',
      'Libis',
      'Mahabang Parang',
      'Pila Pila',
      'San Carlos Heights'
    ])
    assert.equal(binBrgys.includes('Libis (Pob.)'), false, 'loose duplicate from extraRows should not duplicate Libis')
    assert.equal(getBarangaysForCity(tree, '').length, 0)
    assert.equal(getBarangaysForCity(tree, 'Unknown Town').length, 0)

    assert.equal(tree.barangayById.get('3')?.name, 'Bilibiran')
    assert.equal(tree.barangayById.get('3')?.city, 'Binangonan')
    assert.equal(tree.barangayById.has('9001'), false, 'extraRows record IDs must not enter barangayById')
    assert.equal(isNoiseLocationValue('test'), true)
    assert.equal(isNoiseLocationValue('0'), true)
    assert.equal(normalizeExactLocation('  San   Carlos  '), 'san carlos')
    assert.equal(normalizeLooseLocation('Brgy. Libis (Pob.)'), 'libis')
  })

  it('matches rows across exact names, loose variants, numeric Invoice IDs, and nested billingDetails', () => {
    const tree = buildLocationTree(sampleBarangays)
    const opts = { barangayById: tree.barangayById }

    assert.equal(
      matchesLocationFilter({ city: 'Binangonan', barangay: 'Calumpang' }, { city: 'Binangonan', barangay: 'Calumpang' }, opts),
      true
    )
    assert.equal(
      matchesLocationFilter({ city: 'City of Binangonan', barangay: 'Brgy. Libis (Pob.)' }, { city: 'Binangonan', barangay: 'Libis' }, opts),
      true
    )
    assert.equal(
      matchesLocationFilter({ city: 'Binangonan', barangay: 3 }, { city: 'Binangonan', barangay: 'Bilibiran' }, opts),
      true
    )
    assert.equal(
      matchesLocationFilter({ city: 'Angono', barangay: 3 }, { city: 'Angono', barangay: 'Bilibiran' }, opts),
      false,
      'barangay ID belonging to Binangonan must not match Angono when city is Angono'
    )
    assert.equal(
      matchesLocationFilter({ billingDetails: { city: 'Angono', barangay: 'Mahabang Parang' } }, { city: 'Angono', barangay: 'Mahabang Parang' }, opts),
      true
    )
    assert.equal(
      matchesLocationFilter({ city: 'Binangonan', barangay: 'Mahabang Parang' }, { city: 'Angono', barangay: 'Mahabang Parang' }, opts),
      false
    )
  })

  it('filters the tree cleanly by parent city or child barangay search query', () => {
    const tree = buildLocationTree(sampleBarangays)

    const byCity = filterLocationTree(tree, 'angono')
    assert.equal(byCity.length, 1)
    assert.equal(byCity[0].name, 'Angono')
    assert.equal(byCity[0].expandedBySearch, true)
    assert.deepEqual(byCity[0].barangays.map(b => b.name), ['Bagumbayan', 'Mahabang Parang'])

    const byBrgy = filterLocationTree(tree, 'calumpang')
    assert.equal(byBrgy.length, 1)
    assert.equal(byBrgy[0].name, 'Binangonan')
    assert.equal(byBrgy[0].expandedBySearch, true)
    assert.deepEqual(byBrgy[0].barangays.map(b => b.name), ['Calumpang'])

    const sharedBrgy = filterLocationTree(tree, 'mahabang')
    assert.deepEqual(sharedBrgy.map(c => c.name), ['Angono', 'Binangonan'])
    assert.deepEqual(sharedBrgy[0].barangays.map(b => b.name), ['Mahabang Parang'])
    assert.deepEqual(sharedBrgy[1].barangays.map(b => b.name), ['Mahabang Parang'])
  })

  it('identifies location-bearing endpoints vs non-location maintenance tables', () => {
    for (const ep of [
      'Applications',
      'JobOrders',
      'ServiceOrders',
      'BillingDetails',
      'RadiusUser',
      'LCPNapLocations',
      'Payments',
      'Invoice',
      'Discounts'
    ]) {
      assert.equal(endpointSupportsLocationFilter(ep), true, `${ep} should support location filter`)
    }

    for (const nonLoc of ['Users', 'Plans', 'Lcps', 'Status', 'Menus', 'AccessLevel', 'InventoryItem', 'PaymentMethods']) {
      assert.equal(endpointSupportsLocationFilter(nonLoc), false, `${nonLoc} should not show location filter`)
    }
  })

  it('builds fallback rows from PSGC CALABARZON city and barangay dictionaries', () => {
    const rows = buildFallbackRowsFromPsgc(
      [
        { code: '045804000', name: 'Binangonan', regionCode: '040000000' },
        { code: '137404000', name: 'Quezon City', regionCode: '130000000' }
      ],
      {
        '045804000': [{ name: 'Batingan' }, { name: 'Calumpang' }],
        '137404000': [{ name: 'Bagong Pag-asa' }]
      },
      '040000000'
    )
    assert.deepEqual(rows, [
      { id: null, name: 'Batingan', city: 'Binangonan' },
      { id: null, name: 'Calumpang', city: 'Binangonan' }
    ])
  })
})

describe('v2ResidualFilterScan helpers', () => {
  it('detects residual vs server-supported city/barangay filters per v2 endpoint', () => {
    for (const serverSupported of ['Applications', 'BillingDetails', 'RadiusUser']) {
      assert.deepEqual(
        getResidualV2ClientFilters(serverSupported, { city: 'Binangonan', barangay: 'Calumpang' }),
        []
      )
    }

    for (const scanNeeded of ['JobOrders', 'ServiceOrders']) {
      assert.deepEqual(
        getResidualV2ClientFilters(scanNeeded, { city: 'Binangonan', barangay: 'Calumpang', assignedEmail: 'a@b.ph' }),
        [['city', 'Binangonan'], ['barangay', 'Calumpang']]
      )
    }

    for (const scanNeeded of ['Payments', 'Invoice', 'Discounts']) {
      assert.deepEqual(
        getResidualV2ClientFilters(scanNeeded, { city: 'Binangonan', barangay: 'Calumpang' }),
        [['city', 'Binangonan'], ['barangay', 'Calumpang']]
      )
    }
  })

  it('makes a single request when totalCount fits in one page', async () => {
    const calls = []
    const res = await fetchV2WindowForResidualFilters({
      path: '/v2/JobOrders',
      baseParams: { fromDate: '2026-12-01', toDate: '2026-12-13' },
      listFn: async (p, params) => {
        calls.push([p, params])
        return {
          items: [{ id: 1, city: 'Binangonan' }, { id: 2, city: 'Angono' }],
          pageNumber: 1,
          pageSize: 500,
          totalCount: 2,
          totalPages: 1
        }
      }
    })
    assert.equal(calls.length, 1)
    assert.equal(res.items.length, 2)
    assert.equal(res.serverTotalCount, 2)
    assert.equal(res.isTruncated, false)
  })

  it('pages up to maxPages, deduplicates IDs, and marks truncation when total exceeds scan cap', async () => {
    const pagesRequested = []
    const res = await fetchV2WindowForResidualFilters({
      path: '/v2/ServiceOrders',
      baseParams: { sortBy: 'id', sortDir: 'desc' },
      maxPages: 3,
      pageSize: 2,
      batchSize: 2,
      listFn: async (_p, params) => {
        pagesRequested.push(params.pageNumber)
        if (params.pageNumber === 1) {
          return { items: [{ id: 10 }, { id: 9 }], pageNumber: 1, pageSize: 2, totalCount: 10, totalPages: 5 }
        }
        if (params.pageNumber === 2) {
          return { items: [{ id: 9 }, { id: 8 }], pageNumber: 2, pageSize: 2, totalCount: 10, totalPages: 5 }
        }
        return { items: [{ id: 7 }, { id: 6 }], pageNumber: 3, pageSize: 2, totalCount: 10, totalPages: 5 }
      }
    })
    assert.deepEqual(pagesRequested, [1, 2, 3])
    assert.deepEqual(res.items.map(r => r.id), [10, 9, 8, 7, 6])
    assert.equal(res.serverTotalCount, 10)
    assert.equal(res.scannedCount, 5)
    assert.equal(res.isTruncated, true)
  })

  it('aborts cleanly when signal is aborted mid-scan', async () => {
    const controller = new AbortController()
    let calls = 0
    const res = await fetchV2WindowForResidualFilters({
      path: '/v2/ServiceOrders',
      maxPages: 4,
      pageSize: 2,
      signal: controller.signal,
      listFn: async () => {
        calls++
        controller.abort()
        return { items: [{ id: 1 }, { id: 2 }], pageNumber: 1, pageSize: 2, totalCount: 20, totalPages: 10 }
      }
    })
    assert.equal(calls, 1)
    assert.deepEqual(res.items, [])
  })
})

describe('useLocationStore', () => {
  const original = {}

  beforeEach(() => {
    setActivePinia(createPinia())
    original.get = apiClient.get
  })

  afterEach(() => {
    apiClient.get = original.get
  })

  it('fetches /Barangays once, deduplicates concurrent calls, and populates tree and barangayById', async () => {
    let calls = 0
    apiClient.get = async (url) => {
      calls++
      assert.equal(url, '/Barangays')
      return [
        { id: 1, name: 'Bangad', city: 'Binangonan' },
        { id: 7, name: 'Calumpang', city: 'Binangonan' },
        { id: 42, name: 'Bagumbayan', city: 'Angono' }
      ]
    }

    const store = useLocationStore()
    await Promise.all([store.ensureLoaded(), store.ensureLoaded()])
    assert.equal(calls, 1)
    assert.equal(store.isLoaded, true)
    assert.equal(store.isUsingFallback, false)
    assert.deepEqual(store.cities.map(c => c.name), ['Angono', 'Binangonan'])
    assert.equal(store.barangayById.get('7')?.name, 'Calumpang')
    assert.deepEqual(store.getBarangays('Binangonan').map(b => b.name), ['Bangad', 'Calumpang'])
  })

  it('uses fallbackLoader cleanly when /Barangays fails', async () => {
    apiClient.get = async () => {
      throw new Error('Network unavailable')
    }

    const store = useLocationStore()
    await store.ensureLoaded({
      fallbackLoader: async () => [{ id: null, name: 'Batingan', city: 'Binangonan' }]
    })
    assert.equal(store.isLoaded, true)
    assert.equal(store.isUsingFallback, true)
    assert.deepEqual(store.cities.map(c => c.name), ['Binangonan'])
  })

  // Gene - Dec, 13, 2026: verify multi-panel docked tracking so route transitions do not flicker or drop sidebar collapse
  it('tracks open docked Areas panels safely across mounts, duplicates, and route transitions', () => {
    const store = useLocationStore()
    assert.equal(store.isAnyAreasPanelOpen, false)

    store.registerAreasPanelOpen('panel-a')
    assert.equal(store.isAnyAreasPanelOpen, true)

    // Duplicate registration and empty/unknown unregistration are no-ops
    store.registerAreasPanelOpen('panel-a')
    store.unregisterAreasPanelOpen('nonexistent')
    store.unregisterAreasPanelOpen('')
    assert.equal(store.activeDockedPanelIds.size, 1)
    assert.equal(store.isAnyAreasPanelOpen, true)

    // Overlap during route transition keeps sidebar collapsed until both unregister
    store.registerAreasPanelOpen('panel-b')
    assert.equal(store.activeDockedPanelIds.size, 2)
    store.unregisterAreasPanelOpen('panel-a')
    assert.equal(store.isAnyAreasPanelOpen, true)

    store.unregisterAreasPanelOpen('panel-b')
    assert.equal(store.isAnyAreasPanelOpen, false)
  })
})

describe('Source wiring checks across screens', () => {
  it('wires LocationFilterControls and LocationNavigatorPanel into ApplicationList, JobOrderList, ServiceOrderList, DynamicApiTable, LcpNapMap, and AccountingDashboard', () => {
    for (const rel of [
      'src/views/ApplicationList.vue',
      'src/views/JobOrderList.vue',
      'src/views/ServiceOrderList.vue',
      'src/components/DynamicApiTable.vue',
      'src/views/LcpNapMap.vue',
      'src/views/AccountingDashboard.vue'
    ]) {
      const raw = read(rel)
      const activeTpl = stripHtmlComments(raw.slice(0, raw.indexOf('<script setup>')))
      const activeScript = stripBlockComments(raw.slice(raw.indexOf('<script setup>')))
      assert.match(activeTpl, /<LocationFilterControls\b/, `${rel} must render LocationFilterControls`)
      assert.match(activeTpl, /<LocationNavigatorPanel\b/, `${rel} must render LocationNavigatorPanel`)
      assert.match(activeTpl, /\bflex-md-row\b/, `${rel} must use flex-md-row so inline docking starts at 768px`)
      assert.doesNotMatch(activeTpl, /:drawer-only="true"/, `${rel} must dock inline rather than forcing drawer-only overlay`)
      assert.match(activeScript, /useLocationFilter/, `${rel} must use useLocationFilter`)
    }

    const soSrc = read('src/views/ServiceOrderList.vue')
    assert.match(soSrc, /hasResidualLocationFilter/, 'ServiceOrderList must guard v2 status tab counts during residual location scan')
  })

  // Gene - Dec, 13, 2026: verify responsive inline panel & AppLayout auto-collapse wiring
  it('docks LocationNavigatorPanel inline from 768px and auto-collapses AppLayout sidebar without mutating user preference', () => {
    const stripLineComments = (src) =>
      src
        .split('\n')
        .filter(line => !line.trim().startsWith('//'))
        .join('\n')

    const panelSrc = read('src/components/LocationNavigatorPanel.vue')
    const panelActive = stripLineComments(stripBlockComments(stripHtmlComments(panelSrc)))
    assert.match(panelActive, /\(min-width:\s*768px\)/, 'LocationNavigatorPanel must switch inline at 768px')
    assert.match(panelActive, /width:\s*clamp\(/, 'LocationNavigatorPanel inline width must scale smoothly with clamp()')
    assert.match(panelActive, /registerAreasPanelOpen/, 'LocationNavigatorPanel must register docked open state')
    assert.match(panelActive, /unregisterAreasPanelOpen/, 'LocationNavigatorPanel must unregister on close/unmount')

    const layoutSrc = read('src/layouts/AppLayout.vue')
    const layoutActive = stripLineComments(stripBlockComments(stripHtmlComments(layoutSrc)))
    assert.match(layoutActive, /useLocationStore/, 'AppLayout must read docked Areas state from useLocationStore')
    assert.match(layoutActive, /isAnyAreasPanelOpen/, 'AppLayout must react to isAnyAreasPanelOpen')
    assert.match(layoutActive, /effectiveSidebarCollapsed/, 'AppLayout must compute effectiveSidebarCollapsed separately from stored preference')
    assert.match(layoutActive, /handleToggleCollapse/, 'AppLayout must allow manual toggle override while Areas is open')
    assert.match(
      layoutActive,
      /watch\(isSidebarCollapsed,\s*\(newVal\)\s*=>\s*\{\s*localStorage\.setItem\('sidebar_collapsed',\s*String\(newVal\)\)/s,
      'AppLayout must persist only user sidebar preference, not temporary Areas auto-collapse'
    )
  })

  // Gene - Dec, 13, 2026: guard global .min-w-0 and flex-basis 0 split rule so DataTables never overflow cards when Areas is open
  it('defines global .min-w-0 and .sfa-location-split-content flex shrink rules for table views', () => {
    const cssSrc = stripBlockComments(read('src/style.css'))
    assert.match(cssSrc, /\.min-w-0\s*\{\s*min-width:\s*0\s*!important;\s*\}/s, 'src/style.css must define global .min-w-0')
    assert.match(cssSrc, /\.sfa-location-split-content\s*\{[^}]*flex:\s*1\s+1\s+0%;/s, 'src/style.css must give .sfa-location-split-content flex: 1 1 0% at tablet/desktop widths')

    for (const rel of [
      'src/views/ApplicationList.vue',
      'src/views/JobOrderList.vue',
      'src/views/ServiceOrderList.vue',
      'src/components/DynamicApiTable.vue',
      'src/views/AccountingDashboard.vue'
    ]) {
      const raw = read(rel)
      const activeTpl = stripHtmlComments(raw.slice(0, raw.indexOf('<script setup>')))
      assert.match(activeTpl, /\bsfa-location-split-content\b/, `${rel} must use sfa-location-split-content on its table flex sibling`)
    }
  })
})
