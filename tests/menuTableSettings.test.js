import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  MENU_CRUD_CONFIG_PREFIX,
  MENU_FIELD_GLOBAL_PREFIX,
  MENU_FIELD_OVERRIDE_PREFIX,
  MENU_FIELD_USER_PREFIX,
  MENU_TABLE_CATALOG,
  buildCrudRuleKey,
  buildScopedFieldKey,
  decodeCrudDisabledFlags,
  encodeCrudDisabledFlags,
  getDefaultColumnsForTable,
  getMenuTableEntry,
  packChunkedConfigMap,
  parseChunkedConfigMap,
  resolveEffectiveFieldVisibility,
  resolveMenuTableKey,
  resolveTableCrudPermissions
} from '../src/utils/menuTableSettings.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8')
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const activeTemplateFromVue = (src) => {
  const idx = src.indexOf('<script')
  const tpl = idx >= 0 ? src.slice(0, idx) : src
  return stripHtmlComments(tpl)
}

describe('menuTableSettings utility — catalog, resolution, and chunked storage', () => {
  it('defines canonical catalog entries across operational, billing, and file-maintenance menus', () => {
    const keys = MENU_TABLE_CATALOG.map((e) => e.key)
    for (const expected of [
      'applications',
      'job_orders',
      'service_orders',
      'subscribers',
      'billing',
      'invoices',
      'payments',
      'users',
      'tech',
      'access_level',
      'menus',
      'status',
      'teams'
    ]) {
      assert.ok(keys.includes(expected), `MENU_TABLE_CATALOG must include ${expected}`)
    }
    assert.equal(getMenuTableEntry('job_orders')?.endpoint, 'JobOrders')
    assert.equal(getMenuTableEntry('service_orders')?.endpoint, 'ServiceOrders')
  })

  it('resolves table keys accurately by route, endpoint, menuCode, and menuName (prioritizing /tech over Users)', () => {
    assert.equal(resolveMenuTableKey({ endpoint: 'Users', routePath: '/tech' }), 'tech')
    assert.equal(resolveMenuTableKey({ endpoint: 'Users', routePath: '/user' }), 'users')
    assert.equal(resolveMenuTableKey({ endpoint: 'JobOrders', routePath: '/job-orders/inprogress' }), 'job_orders')
    assert.equal(resolveMenuTableKey({ endpoint: 'ServiceOrders', routePath: '/service-orders/scheduled' }), 'service_orders')
    assert.equal(resolveMenuTableKey({ endpoint: 'Applications', routePath: '/application/approved' }), 'applications')
    assert.equal(resolveMenuTableKey({ endpoint: 'RadiusUser', routePath: '/disconnection' }), 'subscribers')
    assert.equal(resolveMenuTableKey({ menuName: '(ASO1) All Service Orders' }), 'service_orders')
    assert.equal(resolveMenuTableKey({ menuName: '(AJO1) All Job Orders' }), 'job_orders')
    assert.equal(resolveMenuTableKey({ menuName: '(AA1) All Application' }), 'applications')
    assert.equal(resolveMenuTableKey({ menuName: 'File Maintenance - Status' }), 'status')
  })

  it('round-trips CRUD maps and large field lists across <=220 char ApplicationConfiguration chunks', () => {
    const crudInput = {
      [buildCrudRuleKey(5, 'applications')]: 'aed',
      [buildCrudRuleKey(5, 'job_orders')]: 'ed',
      [buildCrudRuleKey(6, 'service_orders')]: 'd',
      [buildCrudRuleKey(7, 'payments')]: 'ae',
      [buildCrudRuleKey(8, 'subscribers')]: 'aed',
      [buildCrudRuleKey(9, 'users')]: 'ed',
      [buildCrudRuleKey(10, 'teams')]: 'd'
    }
    const crudChunks = packChunkedConfigMap(crudInput, MENU_CRUD_CONFIG_PREFIX, 220)
    assert.ok(crudChunks.length >= 1)
    for (const chunk of crudChunks) {
      assert.match(chunk.name, /^MENU_CRUD_PERM\d+$/)
      assert.ok(chunk.value.length <= 220, `Chunk ${chunk.name} exceeded 220 chars (${chunk.value.length})`)
    }
    const decodedCrud = parseChunkedConfigMap(crudChunks, MENU_CRUD_CONFIG_PREFIX)
    assert.deepEqual(decodedCrud, crudInput)

    const manyHiddenCols = Array.from({ length: 28 }, (_, i) => `veryLongColumnName_${i + 1}`)
    const fieldInput = {
      applications: { h: manyHiddenCols, s: ['landmark', 'referredBy', 'documentPicture'] },
      [buildScopedFieldKey(12, 'job_orders')]: { h: ['modifiedBy', 'modifiedDate'], s: ['remarks', 'preferredDay'] }
    }
    const fieldChunks = packChunkedConfigMap(fieldInput, MENU_FIELD_GLOBAL_PREFIX, 220)
    assert.ok(fieldChunks.length >= 3, 'Large field list must split into multiple compact chunks')
    for (const chunk of fieldChunks) {
      assert.match(chunk.name, /^MENU_FLD_GLOB\d+$/)
      assert.ok(chunk.value.length <= 220, `Field chunk ${chunk.name} exceeded 220 chars (${chunk.value.length})`)
    }
    const disabledMock = [...fieldChunks, { name: `${MENU_FIELD_GLOBAL_PREFIX}99`, value: '{"applications":{"h":["shouldIgnore"]}}', isEnable: false }]
    const decodedFields = parseChunkedConfigMap(disabledMock, MENU_FIELD_GLOBAL_PREFIX)
    assert.deepEqual(decodedFields.applications.h, manyHiddenCols)
    assert.deepEqual(decodedFields.applications.s, ['landmark', 'referredBy', 'documentPicture'])
    assert.deepEqual(decodedFields['12:job_orders'], { h: ['modifiedBy', 'modifiedDate'], s: ['remarks', 'preferredDay'] })
  })
})

describe('menuTableSettings utility — per-access-level CRUD permissions', () => {
  it('encodes and decodes individual and combined disabled flags', () => {
    assert.equal(encodeCrudDisabledFlags({ add: true, edit: true, delete: true }), '')
    assert.equal(encodeCrudDisabledFlags({ add: false, edit: true, delete: true }), 'a')
    assert.equal(encodeCrudDisabledFlags({ add: true, edit: false, delete: false }), 'ed')
    assert.equal(encodeCrudDisabledFlags({ add: false, edit: false, delete: false }), 'aed')

    assert.deepEqual(decodeCrudDisabledFlags(''), { add: true, edit: true, delete: true })
    assert.deepEqual(decodeCrudDisabledFlags('ed'), { add: true, edit: false, delete: false })
    assert.deepEqual(decodeCrudDisabledFlags('AED'), { add: false, edit: false, delete: false })
  })

  it('enforces per-menu Add/Edit/Delete for normal access levels while exempting Super Admin', () => {
    const crudMap = {
      '5:service_orders': 'd',
      '5:applications': 'ae',
      '6:payments': 'aed'
    }

    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 5, endpoint: 'ServiceOrders', crudMap }),
      { canAdd: true, canEdit: true, canDelete: false, isSuperAdminExempt: false, tableKey: 'service_orders' }
    )
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 5, endpoint: 'Applications', crudMap }),
      { canAdd: false, canEdit: false, canDelete: true, isSuperAdminExempt: false, tableKey: 'applications' }
    )
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 6, endpoint: 'Payments', crudMap }),
      { canAdd: false, canEdit: false, canDelete: false, isSuperAdminExempt: false, tableKey: 'payments' }
    )
    // Unconfigured tables allow all by default
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 5, endpoint: 'Plans', crudMap }),
      { canAdd: true, canEdit: true, canDelete: true, isSuperAdminExempt: false, tableKey: 'plans' }
    )
    // Super Admin always has full A/E/D access even if crudMap contains restrictions
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 6, isSuperAdmin: true, endpoint: 'Payments', crudMap }),
      { canAdd: true, canEdit: true, canDelete: true, isSuperAdminExempt: true, tableKey: 'payments' }
    )
  })
})

describe('menuTableSettings utility — 3-tier field visibility (Always Override > Per User > Global > Default)', () => {
  const allCols = ['id', 'status', 'accountNo', 'firstName', 'lastName', 'assignedEmail', 'remarks', 'lcpId']
  const defaultCols = ['id', 'status', 'accountNo', 'firstName', 'lastName', 'assignedEmail']

  const globalMap = {
    job_orders: { h: ['accountNo'], s: ['remarks'] }
  }
  const userMap = {
    '12:job_orders': { h: ['assignedEmail'], s: ['lcpId'] }
  }
  const overrideMap = {
    '12:job_orders': { h: ['lastName'], s: [] }
  }

  it('applies Always Override > Per User > Global > Default precedence and isLockedByAdmin', () => {
    // 1. Default when nothing configured
    const def = resolveEffectiveFieldVisibility({
      endpoint: 'JobOrders',
      userId: 99,
      allColumns: allCols,
      defaultColumns: defaultCols
    })
    assert.equal(def.source, 'default')
    assert.equal(def.isLockedByAdmin, false)
    assert.deepEqual(def.visibleColumns, defaultCols)

    // 2. Global applies for user 99 (no user/override entry)
    const glob = resolveEffectiveFieldVisibility({
      endpoint: 'JobOrders',
      userId: 99,
      allColumns: allCols,
      defaultColumns: defaultCols,
      globalMap,
      userMap,
      overrideMap
    })
    assert.equal(glob.source, 'global')
    assert.equal(glob.isLockedByAdmin, false)
    assert.deepEqual(glob.visibleColumns, ['id', 'status', 'firstName', 'lastName', 'assignedEmail', 'remarks'])

    // 3. Per-user beats Global when no Always Override exists
    const usr = resolveEffectiveFieldVisibility({
      endpoint: 'JobOrders',
      userId: 12,
      allColumns: allCols,
      defaultColumns: defaultCols,
      globalMap,
      userMap,
      overrideMap: {}
    })
    assert.equal(usr.source, 'user')
    assert.equal(usr.isLockedByAdmin, false)
    assert.deepEqual(usr.visibleColumns, ['id', 'status', 'accountNo', 'firstName', 'lastName', 'lcpId'])

    // 4. Always Override beats BOTH Per User and Global and locks user editing
    const ovr = resolveEffectiveFieldVisibility({
      endpoint: 'JobOrders',
      userId: 12,
      allColumns: allCols,
      defaultColumns: defaultCols,
      globalMap,
      userMap,
      overrideMap
    })
    assert.equal(ovr.source, 'override')
    assert.equal(ovr.isLockedByAdmin, true)
    assert.deepEqual(ovr.visibleColumns, ['id', 'status', 'accountNo', 'firstName', 'assignedEmail'])
  })

  it('never leaves a table with 0 visible columns and resolves default table presets cleanly', () => {
    const res = resolveEffectiveFieldVisibility({
      tableKey: 'job_orders',
      userId: 1,
      allColumns: ['id', 'status'],
      defaultColumns: ['id', 'status'],
      globalMap: { job_orders: { h: ['id', 'status'], s: [] } }
    })
    assert.equal(res.visibleColumns.length, 1)
    assert.equal(res.visibleColumns[0], 'id')

    const appDefaults = getDefaultColumnsForTable('applications', ['id', 'status', 'firstName', 'landmark', 'emailAddress'])
    assert.deepEqual(appDefaults, ['id', 'status', 'firstName', 'emailAddress'])
    assert.ok(MENU_FIELD_OVERRIDE_PREFIX && MENU_FIELD_USER_PREFIX)
  })
})

describe('Menu Settings & CRUD/Field Visibility UI wiring', () => {
  it('mounts MenuSettingsPanel inside Settings.vue under Menu Settings navigation', () => {
    const panelSrc = read('src/components/MenuSettingsPanel.vue')
    const settingsSrc = read('src/views/Settings.vue')

    assert.ok(panelSrc.includes('Table Permissions (A/E/D)'))
    assert.ok(panelSrc.includes('Field Visibility (Hide / Show)'))
    assert.ok(panelSrc.includes('Always Override (Specific User)'))
    assert.ok(panelSrc.includes('saveCrudPermissionsBatch'))
    assert.ok(panelSrc.includes('saveFieldVisibility'))

    assert.ok(settingsSrc.includes("activeSection = 'menu-settings'"))
    assert.ok(settingsSrc.includes('<MenuSettingsPanel'))
  })

  it('wires per-menu CRUD gating, inline A/E/D pills, and field visibility in DynamicApiTable and views', () => {
    const tableSrc = read('src/components/DynamicApiTable.vue')
    const appListTpl = activeTemplateFromVue(read('src/views/ApplicationList.vue'))
    const soListTpl = activeTemplateFromVue(read('src/views/ServiceOrderList.vue'))
    const accMgmtTpl = activeTemplateFromVue(read('src/views/AccessLevelManagement.vue'))
    const statusMgrTpl = activeTemplateFromVue(read('src/components/StatusManager.vue'))
    const teamsTpl = activeTemplateFromVue(read('src/views/TeamsView.vue'))

    assert.ok(tableSrc.includes('effectiveCanAdd'))
    assert.ok(tableSrc.includes('effectiveCanEdit'))
    assert.ok(tableSrc.includes('effectiveCanDelete'))
    assert.ok(tableSrc.includes('sfa-tracker-menu-crud-pills'))
    assert.ok(tableSrc.includes('rawFieldVisibility'))
    assert.ok(tableSrc.includes('Locked by Admin'))
    assert.ok(tableSrc.includes('!readOnly && !slotProps.data?.isClientMenu'))

    assert.ok(appListTpl.includes('v-if="canAddApplication"'))
    assert.ok(soListTpl.includes('v-if="canAddServiceOrder"'))
    assert.ok(accMgmtTpl.includes('v-if="canAddAccessLevel"'))
    assert.ok(accMgmtTpl.includes('v-if="canAddMenu"'))
    assert.ok(statusMgrTpl.includes('v-if="effectiveCanAdd"'))
    assert.ok(teamsTpl.includes('v-if="canAddTeam"'))
  })
})
