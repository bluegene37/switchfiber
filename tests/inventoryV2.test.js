import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ALL_MENU_ENTRIES,
  LEAF_MENU_CATALOG_ENTRIES,
  getChildCodesForParent,
  menuCodeForPath
} from '../src/constants/menuCatalog.js'
import {
  TRACKING_MODE_OPTIONS,
  FIELD_SCOPE_OPTIONS,
  formatBaseAndStockQty
} from '../src/services/inventory.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const routerSrc = fs.readFileSync(path.resolve(__dirname, '../src/router/index.js'), 'utf8')
const dynamicTableSrc = fs.readFileSync(path.resolve(__dirname, '../src/components/DynamicApiTable.vue'), 'utf8')

describe('Inventory v2 Admin Integration', () => {
  test('menuCatalog defines Inventory parent group and all 8 child screens with unique shortCodes', () => {
    const invGroup = ALL_MENU_ENTRIES.find(m => m.code === 'inventory')
    assert.ok(invGroup, 'inventory group must exist')
    assert.equal(invGroup.shortCode, 'INVMG1')
    assert.equal(menuCodeForPath('/inventory'), 'inventory')

    const children = getChildCodesForParent('inventory')
    assert.deepEqual(children, [
      'inventory.dashboard',
      'inventory.items',
      'inventory.operations',
      'inventory.serialized',
      'inventory.borrowed',
      'inventory.defective',
      'inventory.monitoring',
      'inventory.setup'
    ])

    const allShortCodes = ALL_MENU_ENTRIES.map(m => m.shortCode).filter(Boolean)
    assert.equal(new Set(allShortCodes).size, allShortCodes.length, 'All shortCodes must stay unique')

    // Legacy File Maintenance inventory items remain intact for backwards compatibility
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.find(m => m.code === 'file-maintenance.inventory-item' && m.shortCode === 'II1'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.find(m => m.code === 'file-maintenance.inventory-logs' && m.shortCode === 'IL1'))
    assert.ok(LEAF_MENU_CATALOG_ENTRIES.find(m => m.code === 'file-maintenance.inventory-category' && m.shortCode === 'IC1'))
  })

  test('router registers all 8 /inventory/* routes and DynamicApiTable embeds OrderInventoryPanel', () => {
    const routes = [
      '/inventory/dashboard',
      '/inventory/items',
      '/inventory/operations',
      '/inventory/serialized',
      '/inventory/borrowed',
      '/inventory/defective',
      '/inventory/monitoring',
      '/inventory/setup'
    ]
    for (const r of routes) {
      assert.ok(routerSrc.includes(`path: '${r}'`), `Router must register ${r}`)
    }
    assert.ok(dynamicTableSrc.includes('OrderInventoryPanel'))
  })

  test('inventory service helpers format dual-unit quantities cleanly', () => {
    assert.equal(TRACKING_MODE_OPTIONS.length, 4)
    assert.equal(FIELD_SCOPE_OPTIONS.length, 4)
    assert.equal(
      formatBaseAndStockQty({ totalAvailableBase: 24000, consumeUnit: 'METER', stockUnit: 'DRUM', conversionFactor: 1000 }),
      '24,000 METER (24 DRUM)'
    )
    assert.equal(
      formatBaseAndStockQty({ totalAvailableBase: 43, consumeUnit: 'PCS', stockUnit: 'PCS', conversionFactor: 1 }),
      '43 PCS'
    )
  })
})
