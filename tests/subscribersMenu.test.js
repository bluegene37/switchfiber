// Gene - Nov, 23, 2026: Unit & integration tests for Subscribers parent & child menu, WIP view, and Access Level rights
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  MENU_CATALOG,
  LEAF_MENU_CATALOG_ENTRIES,
  PARENT_TO_CHILD_CODES,
  isParentMenu,
  getMenuDisplayName,
  menuCodeForPath,
  extractExplicitMenuCode,
  findPrimaryMenuCodeForName,
  resolveMenuCodesFromName
} from '../src/constants/menuCatalog.js'
// Gene - Nov, 24, 2026: Import EndpointColumns to verify RadiusUser fallback schema fields
import { EndpointColumns } from '../src/models/columns.js'
// Gene - Nov, 25, 2026: Import RadiusUser flattening normalizer, concise columns, and View layout
import {
  normalizeRadiusUserRow,
  RADIUS_USER_CONCISE_COLUMNS,
  RADIUS_USER_VIEW_LAYOUT
} from '../src/utils/radiusUserNormalizer.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepoFile = (relPath) => fs.readFileSync(path.resolve(__dirname, '..', relPath), 'utf8')

const routerSrc = readRepoFile('src/router/index.js')
const useSearchSrc = readRepoFile('src/composables/useSearch.js')
const subscribersViewSrc = readRepoFile('src/views/Subscribers.vue')
const dynamicTableSrc = readRepoFile('src/components/DynamicApiTable.vue')

describe('Subscribers Menu Catalog & Access Level Rights Integration', () => {
  /*
  test('registers Subscribers parent group (SUB1) and Subscribers child leaf (SUBS1, /subscribers)', () => {
    const parentGroup = MENU_CATALOG.find(item => item.code === 'subscribers')
    assert.ok(parentGroup && Array.isArray(parentGroup.children), 'Subscribers parent group must exist')
    assert.equal(parentGroup.name, 'Subscribers')
    assert.equal(parentGroup.shortCode, 'SUB1')

    const childEntry = parentGroup.children.find(c => c.code === 'subscribers.list')
    assert.ok(childEntry, 'subscribers.list child entry must exist under Subscribers')
    assert.equal(childEntry.name, 'Subscribers')
    assert.equal(childEntry.shortCode, 'SUBS1')
    assert.equal(childEntry.path, '/subscribers')

    const leafEntry = LEAF_MENU_CATALOG_ENTRIES.find(e => e.code === 'subscribers.list')
    assert.ok(leafEntry, 'LEAF_MENU_CATALOG_ENTRIES must include subscribers.list for Access Level Management')
    assert.equal(getMenuDisplayName(leafEntry), 'Subscribers (SUBS1)')
    assert.ok(PARENT_TO_CHILD_CODES.get('subscribers')?.includes('subscribers.list'))
  })

  test('isParentMenu identifies parent group as parent while keeping child leaf visible in Access Level Menu List', () => {
    const parentGroup = MENU_CATALOG.find(item => item.code === 'subscribers')
    const childEntry = parentGroup.children.find(c => c.code === 'subscribers.list')

    assert.equal(isParentMenu(parentGroup), true)
    assert.equal(isParentMenu('subscribers'), true)
    assert.equal(isParentMenu('Subscribers (SUB1)'), true)

    assert.equal(isParentMenu(childEntry), false)
    assert.equal(isParentMenu('subscribers.list'), false)
    assert.equal(isParentMenu('Subscribers (SUBS1)'), false)
  })

  test('resolves /subscribers paths, aliases, explicit codes, and names', () => {
    assert.equal(menuCodeForPath('/subscribers'), 'subscribers.list')
    assert.equal(menuCodeForPath('/subscriber'), 'subscribers.list')
    assert.equal(menuCodeForPath('/subscribers/list'), 'subscribers.list')

    assert.equal(extractExplicitMenuCode('Subscribers (SUBS1)'), 'subscribers.list')
    assert.equal(extractExplicitMenuCode('Subscribers (SUB1)'), 'subscribers')
    assert.ok(resolveMenuCodesFromName('Subscribers').includes('subscribers.list'))
  })
  */
  // Gene - Nov, 23, 2026: Verify subscribers-group parent (SUB1) and subscribers.list leaf (SUBS1) resolve cleanly without parent/child name collision
  test('registers Subscribers parent group (subscribers-group / SUB1) and Subscribers child leaf (subscribers.list / SUBS1, /subscribers)', () => {
    const parentGroup = MENU_CATALOG.find(item => item.code === 'subscribers-group')
    assert.ok(parentGroup && Array.isArray(parentGroup.children), 'Subscribers parent group must exist')
    assert.equal(parentGroup.name, 'Subscribers')
    assert.equal(parentGroup.shortCode, 'SUB1')

    const childEntry = parentGroup.children.find(c => c.code === 'subscribers.list')
    assert.ok(childEntry, 'subscribers.list child entry must exist under Subscribers')
    assert.equal(childEntry.name, 'Subscribers')
    assert.equal(childEntry.shortCode, 'SUBS1')
    assert.equal(childEntry.path, '/subscribers')

    const leafEntry = LEAF_MENU_CATALOG_ENTRIES.find(e => e.code === 'subscribers.list')
    assert.ok(leafEntry, 'LEAF_MENU_CATALOG_ENTRIES must include subscribers.list for Access Level Management')
    assert.equal(getMenuDisplayName(leafEntry), 'Subscribers (SUBS1)')
    assert.ok(PARENT_TO_CHILD_CODES.get('subscribers-group')?.includes('subscribers.list'))
  })

  test('isParentMenu identifies parent group as parent while keeping child leaf and bare Subscribers visible in Access Level Menu List', () => {
    const parentGroup = MENU_CATALOG.find(item => item.code === 'subscribers-group')
    const childEntry = parentGroup.children.find(c => c.code === 'subscribers.list')

    assert.equal(isParentMenu(parentGroup), true)
    assert.equal(isParentMenu('subscribers-group'), true)
    assert.equal(isParentMenu('Subscribers (SUB1)'), true)

    assert.equal(isParentMenu(childEntry), false)
    assert.equal(isParentMenu('subscribers.list'), false)
    assert.equal(isParentMenu('Subscribers (SUBS1)'), false)
    assert.equal(isParentMenu('Subscribers'), false)
  })

  test('resolves /subscribers paths, aliases, explicit codes, primary code, and display name', () => {
    assert.equal(menuCodeForPath('/subscribers'), 'subscribers.list')
    assert.equal(menuCodeForPath('/subscriber'), 'subscribers.list')
    assert.equal(menuCodeForPath('/subscribers/list'), 'subscribers.list')

    assert.equal(extractExplicitMenuCode('Subscribers (SUBS1)'), 'subscribers.list')
    assert.equal(extractExplicitMenuCode('Subscribers (SUB1)'), 'subscribers-group')
    assert.equal(findPrimaryMenuCodeForName('Subscribers'), 'subscribers.list')
    assert.equal(getMenuDisplayName('Subscribers'), 'Subscribers (SUBS1)')
    assert.ok(resolveMenuCodesFromName('Subscribers').includes('subscribers.list'))
  })
})

describe('Subscribers Route, Global Search & Empty/In-Progress View Wiring', () => {
  test('router registers /subscribers with requiresAuth and ROUTE_TITLES.subscribers', () => {
    assert.match(routerSrc, /subscribers:\s*'Subscribers'/)
    assert.match(
      routerSrc,
      /path:\s*'\/subscribers'[\s\S]{0,140}name:\s*'subscribers'[\s\S]{0,140}Subscribers\.vue[\s\S]{0,140}requiresAuth:\s*true/
    )
  })

  test('useSearch indexes /subscribers navigation entry', () => {
    assert.match(useSearchSrc, /route:\s*'\/subscribers'/)
  })

  /*
  test('Subscribers.vue renders empty In Progress placeholder with Subscribers (SUBS1) badge', () => {
    assert.match(subscribersViewSrc, /Subscribers \(SUBS1\)/)
    assert.match(subscribersViewSrc, /In Progress/)
    assert.match(subscribersViewSrc, /Subscribers Module In Progress/)
  })
  */
  // // Gene - Nov, 24, 2026: Verify Subscribers.vue is wired to GET /api/RadiusUser via DynamicApiTable and EndpointColumns includes live RadiusUser fields
  // test('Subscribers.vue renders DynamicApiTable backed by GET /api/RadiusUser (read-only) with Subscribers (SUBS1) badge', () => {
  //   const activeHtml = subscribersViewSrc.replace(/<!--[\s\S]*?-->/g, '')
  //   assert.match(activeHtml, /Subscribers \(SUBS1\)/)
  //   assert.match(subscribersViewSrc, /import DynamicApiTable from '\.\.\/components\/DynamicApiTable\.vue'/)
  //   assert.match(activeHtml, /<DynamicApiTable[\s\S]*endpoint="RadiusUser"[\s\S]*:read-only="true"[\s\S]*:hide-create-button="true"/)
  //   assert.equal(activeHtml.includes('Subscribers Module In Progress'), false, 'Active template must no longer render In Progress placeholder')
  // })
  // Gene - Dec, 13, 2026: verify Subscribers header omits SUBS1 badge and Back to Home link while keeping RadiusUser table
  test('Subscribers.vue renders DynamicApiTable backed by GET /api/RadiusUser (read-only) without SUBS1 badge or Back to Home link', () => {
    const activeHtml = subscribersViewSrc.replace(/<!--[\s\S]*?-->/g, '')
    assert.equal(activeHtml.includes('Subscribers (SUBS1)'), false, 'Active template must not render Subscribers (SUBS1) badge')
    assert.equal(activeHtml.includes('Back to Home'), false, 'Active template must not render Back to Home button')
    assert.equal(activeHtml.includes('to="/landing"'), false, 'Active template must not render /landing link in header')
    assert.match(subscribersViewSrc, /import DynamicApiTable from '\.\.\/components\/DynamicApiTable\.vue'/)
    assert.match(activeHtml, /<DynamicApiTable[\s\S]*endpoint="RadiusUser"[\s\S]*:read-only="true"[\s\S]*:hide-create-button="true"/)
    assert.equal(activeHtml.includes('Subscribers Module In Progress'), false, 'Active template must no longer render In Progress placeholder')
  })

  test('EndpointColumns.RadiusUser includes live GET /api/RadiusUser columns and audit fields', () => {
    const cols = EndpointColumns.RadiusUser || []
    for (const expected of ['name', 'group', 'disabled', 'DateCreated', 'DateModified', 'ModifiedBy']) {
      assert.ok(cols.includes(expected), `EndpointColumns.RadiusUser must include ${expected}`)
    }
  })
})

// Gene - Nov, 25, 2026: Verify composite RadiusUser flattening, concise table columns, full View layout, and disabled connect/disconnect toggle
describe('Subscribers Composite RadiusUser Profile, View-Only Mode & Disabled Toggle', () => {
  test('normalizeRadiusUserRow flattens { radiusUser, billingDetails } without losing colliding fields', () => {
    const composite = {
      radiusUser: {
        id: '',
        attributes: 'Framed-Pool=main',
        disabled: false,
        group: 'SwitchLite-Disconnected',
        name: 'sub_user_001',
        otp_secret: '',
        password: 'example_password',
        shared_users: 1,
        dateCreated: '2026-11-08T22:52:22.75',
        dateModified: '2026-11-09T10:15:00.00',
        modifiedBy: 'System GetUserConnectionStatus'
      },
      billingDetails: {
        id: 861,
        accountNo: '202309171',
        fullName: 'Subscriber One',
        contactNumber: '09170000001',
        emailAddress: 'subscriber1@example.com',
        address: '123 Example St',
        city: 'Sample City',
        region: 'Sample Province',
        plan: 'SwitchLite - P699',
        accountBalance: 0,
        billingStatus: 'Done',
        username: 'sub_user_001',
        group: null,
        routerModel: 'Model-X',
        routerModemSn: 'SN123456',
        lcp: 'LCP-01',
        nap: 'NAP-01',
        port: 'PORT-01',
        vlan: '1000',
        modifiedBy: 'operator@example.com',
        modifiedDate: '2026-11-10T08:00:00.00'
      }
    }

    const flat = normalizeRadiusUserRow(composite)
    assert.equal(flat.id, 861, 'billingDetails.id must win over empty radiusUser.id')
    assert.equal(flat.group, 'SwitchLite-Disconnected', 'radiusUser.group must win over null billingDetails.group')
    assert.equal(flat.name, 'sub_user_001')
    assert.equal(flat.username, 'sub_user_001')
    assert.equal(flat.fullName, 'Subscriber One')
    assert.equal(flat.accountNo, '202309171')
    assert.equal(flat.routerModemSn, 'SN123456')
    assert.equal(flat.modifiedBy, 'operator@example.com')
    assert.equal(flat.radiusModifiedBy, 'System GetUserConnectionStatus')
    assert.equal(flat.dateCreated, '2026-11-08T22:52:22.75')
    assert.equal(flat.dateModified, '2026-11-09T10:15:00.00')
    assert.equal('radiusUser' in flat, false, 'Nested radiusUser object must be removed')
    assert.equal('billingDetails' in flat, false, 'Nested billingDetails object must be removed')
  })

  test('normalizeRadiusUserRow preserves legacy flat RadiusUser records cleanly', () => {
    const legacy = { id: '', name: 'legacy_sub', group: 'SwitchMax', disabled: false }
    assert.deepEqual(normalizeRadiusUserRow(legacy), legacy)
  })

  test('RADIUS_USER_CONCISE_COLUMNS keeps only important DataTable fields while View layout covers the rest', () => {
    assert.deepEqual(RADIUS_USER_CONCISE_COLUMNS, [
      'accountNo',
      'fullName',
      'name',
      'contactNumber',
      'plan',
      'group',
      'accountBalance',
      'billingStatus',
      'city',
      'dateInstalled'
    ])

    for (const detailOnly of ['password', 'addressCoordinates', 'routerModemSn', 'attachment1', 'lcpNapPort', 'otp_secret']) {
      assert.equal(RADIUS_USER_CONCISE_COLUMNS.includes(detailOnly), false, `${detailOnly} should stay out of DataTable`)
    }

    const layoutCols = new Set(RADIUS_USER_VIEW_LAYOUT.flatMap(sec => sec.columns))
    for (const expectedDetail of ['emailAddress', 'secondContactNumber', 'addressCoordinates', 'routerModel', 'routerModemSn', 'lcp', 'nap', 'port', 'vlan', 'lcpNap', 'lcpNapPort', 'attachment1', 'password', 'attributes']) {
      assert.ok(layoutCols.has(expectedDetail), `RADIUS_USER_VIEW_LAYOUT must include ${expectedDetail}`)
    }
  })

  test('Subscribers.vue enforces view-only mode and disables connect/disconnect toggle', () => {
    const activeHtml = subscribersViewSrc.replace(/<!--[\s\S]*?-->/g, '')
    assert.match(activeHtml, /:read-only="true"/)
    assert.match(activeHtml, /:hide-create-button="true"/)
    assert.match(activeHtml, /:disable-connection-toggle="true"/)
  })

  test('DynamicApiTable wires disableConnectionToggle, normalizer, wide view modal, and section builder', () => {
    assert.ok(dynamicTableSrc.includes('disableConnectionToggle:'))
    assert.ok(dynamicTableSrc.includes('disableConnectionToggle || isConnectionPending(slotProps.data)'))
    assert.ok(dynamicTableSrc.includes('if (props.disableConnectionToggle) return'))
    assert.ok(dynamicTableSrc.includes('normalizeRadiusUserRow'))
    assert.ok(dynamicTableSrc.includes('buildRadiusUserSections'))
    assert.ok(dynamicTableSrc.includes('if (isRadiusUserEndpoint.value) {\n    return buildRadiusUserSections(viewFormColumns.value, { includeAudit: true })\n  }'))
  })
})
