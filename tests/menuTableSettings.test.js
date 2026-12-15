import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// import {
//   MENU_CRUD_CONFIG_PREFIX,
//   MENU_FIELD_GLOBAL_PREFIX,
//   MENU_FIELD_OVERRIDE_PREFIX,
//   MENU_FIELD_USER_PREFIX,
//   MENU_TABLE_CATALOG,
//   buildCrudRuleKey,
//   buildScopedFieldKey,
//   decodeCrudDisabledFlags,
//   encodeCrudDisabledFlags,
//   getDefaultColumnsForTable,
//   getMenuTableEntry,
//   packChunkedConfigMap,
//   parseChunkedConfigMap,
//   resolveEffectiveFieldVisibility,
//   resolveMenuTableKey,
//   resolveTableCrudPermissions
// } from '../src/utils/menuTableSettings.js'
// Gene - Dec, 15, 2026: import form field configuration helpers and storage prefixes
// Gene - Dec, 15, 2026: import regression helpers for lockDefaults, column pools, and custom/read-only keys
import {
  CUSTOM_LAYOUT_TABLE_KEYS,
  MENU_CRUD_CONFIG_PREFIX,
  MENU_FIELD_GLOBAL_PREFIX,
  MENU_FIELD_OVERRIDE_PREFIX,
  MENU_FIELD_USER_PREFIX,
  MENU_FORM_GLOBAL_PREFIX,
  MENU_FORM_OVERRIDE_PREFIX,
  MENU_FORM_USER_PREFIX,
  MENU_TABLE_CATALOG,
  MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY,
  READ_ONLY_TABLE_KEYS,
  buildCrudRuleKey,
  buildFormFieldRuleDiff,
  buildScopedFieldKey,
  decodeCrudDisabledFlags,
  encodeCrudDisabledFlags,
  getAvailableTableColumnsForMenu,
  getConfigurableFormFields,
  getDefaultColumnsForTable,
  getMenuTableEntry,
  hasFieldRuleEntries,
  normalizeFieldVisibilityRule,
  normalizeFormFieldRule,
  packChunkedConfigMap,
  parseChunkedConfigMap,
  resolveEffectiveFieldVisibility,
  resolveEffectiveFormFieldConfig,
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
    // Gene - Dec, 15, 2026: verify Menus mounted on /access_level resolves to menus, not access_level
    assert.equal(resolveMenuTableKey({ endpoint: 'Menus', routePath: '/access_level' }), 'menus')
    assert.equal(resolveMenuTableKey({ endpoint: 'AccessLevel', routePath: '/access_level' }), 'access_level')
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

    // Gene - Dec, 15, 2026: verify Menus and AccessLevel resolve independently on /access_level
    const splitCrudMap = {
      '5:menus': 'ed'
    }
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 5, endpoint: 'Menus', routePath: '/access_level', crudMap: splitCrudMap }),
      { canAdd: true, canEdit: false, canDelete: false, isSuperAdminExempt: false, tableKey: 'menus' }
    )
    assert.deepEqual(
      resolveTableCrudPermissions({ accessLevelId: 5, endpoint: 'AccessLevel', routePath: '/access_level', crudMap: splitCrudMap }),
      { canAdd: true, canEdit: true, canDelete: true, isSuperAdminExempt: false, tableKey: 'access_level' }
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

// Gene - Dec, 15, 2026: test form field chunking, configurable field filtering, diffing, and 3-tier precedence
describe('menuTableSettings utility — form field states (Active / Archive / Hide)', () => {
  it('filters system and password fields out of configurable form fields', () => {
    const userCols = ['id', 'username', 'password', 'firstName', 'lastName', 'createdBy', 'modifiedDate']
    assert.deepEqual(getConfigurableFormFields('Users', userCols), ['username', 'firstName', 'lastName'])

    const appCols = ['id', 'applicationId', 'applicationIdValue', 'firstName', 'proofOfBilling', 'modifiedBy']
    assert.deepEqual(getConfigurableFormFields('Applications', appCols), ['firstName', 'proofOfBilling'])
  })

  it('round-trips large form field rules (a/u/h/l) across <=220 char ApplicationConfiguration chunks', () => {
    const manyArchived = Array.from({ length: 18 }, (_, i) => `customArchivedField_${i + 1}`)
    const manyHidden = Array.from({ length: 16 }, (_, i) => `customHiddenField_${i + 1}`)
    const formInput = {
      job_orders: { a: manyArchived, u: ['billingDay', 'preferredDay'], h: manyHidden, l: false },
      [buildScopedFieldKey(12, 'billing')]: { a: ['billingStatus'], u: [], h: ['splynxId'], l: true }
    }

    const chunks = packChunkedConfigMap(formInput, MENU_FORM_GLOBAL_PREFIX, 220)
    assert.ok(chunks.length >= 3, 'Large form field map must split across multiple chunks')
    for (const chunk of chunks) {
      assert.match(chunk.name, /^MENU_FRM_GLOB\d+$/)
      assert.ok(chunk.value.length <= 220, `Form chunk ${chunk.name} exceeded 220 chars (${chunk.value.length})`)
    }

    const decoded = parseChunkedConfigMap(chunks, MENU_FORM_GLOBAL_PREFIX)
    assert.deepEqual(decoded.job_orders, normalizeFormFieldRule({ a: manyArchived, u: ['billingDay', 'preferredDay'], h: manyHidden }))
    assert.deepEqual(decoded['12:billing'], { a: ['billingStatus'], u: [], h: ['splynxId'], l: true })
    assert.ok(MENU_FORM_USER_PREFIX && MENU_FORM_OVERRIDE_PREFIX)
  })

  it('resolves Always Override > Per User > Global > Built-in Defaults and allows unarchiving or archiving on any table', () => {
    const joFields = ['firstName', 'lastName', 'planId', 'billingDay', 'preferredDay', 'remarksField']
    const globalMap = {
      job_orders: { a: ['remarksField'], u: ['billingDay'], h: ['preferredDay'] },
      plans: { a: ['description'], h: [] }
    }
    const userMap = {
      '12:job_orders': { a: [], u: [], h: [], l: true },
      '15:plans': { a: [], u: [], h: ['amount'] }
    }
    const overrideMap = {
      '99:job_orders': { a: ['planId'], u: ['billingDay'], h: ['lastName'] }
    }

    // 1. Default built-in archived behavior for JobOrders when nothing configured
    const defJo = resolveEffectiveFormFieldConfig({
      endpoint: 'JobOrders',
      userId: 7,
      allFields: joFields
    })
    assert.equal(defJo.source, 'default')
    assert.equal(defJo.isLockedByAdmin, false)
    assert.equal(defJo.stateByField.billingDay, 'archived')
    assert.equal(defJo.stateByField.preferredDay, 'archived')
    assert.equal(defJo.stateByField.planId, 'active')

    // 2. Global rule unarchives billingDay, archives remarksField, hides preferredDay
    const globJo = resolveEffectiveFormFieldConfig({
      endpoint: 'JobOrders',
      userId: 7,
      allFields: joFields,
      globalMap,
      userMap,
      overrideMap
    })
    assert.equal(globJo.source, 'global')
    assert.equal(globJo.stateByField.billingDay, 'active')
    assert.equal(globJo.stateByField.remarksField, 'archived')
    assert.equal(globJo.stateByField.preferredDay, 'hidden')

    // 3. Per-user lockDefaults (l: true) resets user 12 back to built-in defaults over Global
    const usrJo = resolveEffectiveFormFieldConfig({
      endpoint: 'JobOrders',
      userId: 12,
      allFields: joFields,
      globalMap,
      userMap,
      overrideMap
    })
    assert.equal(usrJo.source, 'user')
    assert.equal(usrJo.stateByField.billingDay, 'archived')
    assert.equal(usrJo.stateByField.preferredDay, 'archived')
    assert.equal(usrJo.stateByField.remarksField, 'active')

    // 4. Always Override locks editing and wins over everything
    const ovrJo = resolveEffectiveFormFieldConfig({
      endpoint: 'JobOrders',
      userId: 99,
      allFields: joFields,
      globalMap,
      userMap,
      overrideMap
    })
    assert.equal(ovrJo.source, 'override')
    assert.equal(ovrJo.isLockedByAdmin, true)
    assert.equal(ovrJo.stateByField.planId, 'archived')
    assert.equal(ovrJo.stateByField.billingDay, 'active')
    assert.equal(ovrJo.stateByField.lastName, 'hidden')

    // 5. Archiving works on non-AppSheet tables like Plans and never leaves 0 active fields
    const plansRes = resolveEffectiveFormFieldConfig({
      endpoint: 'Plans',
      userId: 15,
      allFields: ['name', 'description', 'amount'],
      globalMap,
      userMap
    })
    assert.equal(plansRes.source, 'user')
    assert.equal(plansRes.stateByField.amount, 'hidden')
    assert.equal(plansRes.stateByField.name, 'active')

    const nonEmptyGuard = resolveEffectiveFormFieldConfig({
      endpoint: 'Plans',
      userId: 1,
      allFields: ['name', 'amount'],
      globalMap: { plans: { a: ['name'], h: ['amount'] } }
    })
    assert.equal(nonEmptyGuard.activeFields.length, 1)
    assert.equal(nonEmptyGuard.activeFields[0], 'name')

    // 6. Diff builder records only deltas from built-in defaults plus lockDefaults when requested
    const diff = buildFormFieldRuleDiff(
      { firstName: 'active', billingDay: 'active', preferredDay: 'archived', remarksField: 'hidden' },
      defJo.defaultArchivedSet
    )
    assert.deepEqual(diff, { a: [], u: ['billingDay'], h: ['remarksField'], l: false })

    const lockDiff = buildFormFieldRuleDiff(
      defJo.stateByField,
      defJo.defaultArchivedSet,
      { preserveDefaultOverride: true }
    )
    assert.deepEqual(lockDiff, { a: [], u: [], h: [], l: true })
  })
})

describe('Menu Settings & CRUD/Field Visibility UI wiring', () => {
  it('mounts MenuSettingsPanel inside Settings.vue under Menu Settings navigation', () => {
    const panelSrc = read('src/components/MenuSettingsPanel.vue')
    const settingsSrc = read('src/views/Settings.vue')

    // assert.ok(panelSrc.includes('Table Permissions (A/E/D)'))
    // Gene - Dec, 15, 2026: check active template for A/U/D tab and Update column header
    const panelTpl = activeTemplateFromVue(panelSrc)
    assert.ok(panelTpl.includes('Table Permissions (A/U/D)'))
    assert.ok(panelTpl.includes('>Update<'))
    // assert.ok(panelSrc.includes('Field Visibility (Hide / Show)'))
    // Gene - Dec, 15, 2026: verify separate Table Columns and Form Fields tabs and persistence actions
    assert.ok(panelTpl.includes('Table Columns (Hide / Show)'))
    assert.ok(panelTpl.includes('Form Fields (Active / Archive / Hide)'))
    assert.ok(panelSrc.includes('Always Override (Specific User)'))
    assert.ok(panelSrc.includes('saveCrudPermissionsBatch'))
    assert.ok(panelSrc.includes('saveFieldVisibility'))
    assert.ok(panelSrc.includes('saveFormFieldConfig'))
    assert.ok(panelSrc.includes('clearFormFieldConfig'))

    assert.ok(settingsSrc.includes("activeSection = 'menu-settings'"))
    assert.ok(settingsSrc.includes('<MenuSettingsPanel'))
  })

  it('wires per-menu CRUD gating, inline A/U/D pills, and field visibility in DynamicApiTable and views', () => {
    const tableSrc = read('src/components/DynamicApiTable.vue')
    const tableTpl = activeTemplateFromVue(tableSrc)
    const popoverSrc = read('src/components/FormFieldsPopover.vue')
    const appListTpl = activeTemplateFromVue(read('src/views/ApplicationList.vue'))
    const soListTpl = activeTemplateFromVue(read('src/views/ServiceOrderList.vue'))
    const accMgmtTpl = activeTemplateFromVue(read('src/views/AccessLevelManagement.vue'))
    const statusMgrTpl = activeTemplateFromVue(read('src/components/StatusManager.vue'))
    const teamsTpl = activeTemplateFromVue(read('src/views/TeamsView.vue'))

    assert.ok(tableSrc.includes('effectiveCanAdd'))
    assert.ok(tableSrc.includes('effectiveCanEdit'))
    assert.ok(tableSrc.includes('effectiveCanDelete'))
    assert.ok(tableSrc.includes('sfa-tracker-menu-crud-pills'))
    // Gene - Dec, 15, 2026: verify inline pills label Edit as U / Update
    assert.ok(tableTpl.includes('Add Update Delete'))
    assert.ok(tableSrc.includes("short: 'U', label: 'Update'"))
    assert.ok(tableSrc.includes('rawFieldVisibility'))
    // Gene - Dec, 15, 2026: verify FormFieldsPopover and decoupled form field controls in DynamicApiTable
    assert.ok(tableSrc.includes('effectiveFormFields'))
    assert.ok(tableSrc.includes('effectiveArchivedFieldSet'))
    assert.ok(tableTpl.includes('<FormFieldsPopover'))
    assert.ok(popoverSrc.includes('saveFormFieldConfig'))
    assert.ok(popoverSrc.includes('clearFormFieldConfig'))
    assert.ok(popoverSrc.includes('buildFormFieldRuleDiff'))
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

// Gene - Dec, 15, 2026: regression checks for lockDefaults, required form locks, column pools, handler guards, and dark contrast
describe('Critical & High fixes — lockDefaults, required form locks, pools, guards, dark CSS', () => {
  it('omits d when false, round-trips d: 1 column lockDefaults, and overrides global hidden rules', () => {
    const plain = normalizeFieldVisibilityRule({ h: ['city'], s: ['remarks'] })
    assert.deepEqual(plain, { h: ['city'], s: ['remarks'] })
    assert.equal(Object.prototype.hasOwnProperty.call(plain, 'd'), false)

    const userLockRule = { '19:applications': { h: [], s: [], d: true } }
    assert.equal(hasFieldRuleEntries(userLockRule['19:applications']), true)

    const chunks = packChunkedConfigMap(userLockRule, MENU_FIELD_USER_PREFIX, 220)
    const parsed = parseChunkedConfigMap(chunks, MENU_FIELD_USER_PREFIX)
    assert.deepEqual(parsed['19:applications'], { h: [], s: [], d: true })

    const resolved = resolveEffectiveFieldVisibility({
      tableKey: 'applications',
      userId: 19,
      allColumns: ['id', 'status', 'kycRisk', 'city'],
      defaultColumns: ['id', 'status', 'kycRisk'],
      globalMap: { applications: { h: ['kycRisk'], s: [] } },
      userMap: parsed,
      overrideMap: {}
    })
    assert.equal(resolved.source, 'user')
    assert.deepEqual(resolved.visibleColumns, ['id', 'status', 'kycRisk'])
  })

  it('locks active requiredFields against Archive/Hide while leaving default baseArchived fields archivable', () => {
    const resolved = resolveEffectiveFormFieldConfig({
      tableKey: 'plans',
      userId: 5,
      allFields: ['name', 'amount', 'description'],
      requiredFields: ['name', 'amount'],
      globalMap: { plans: { a: ['description'], u: [], h: ['name', 'amount'] } },
      userMap: {},
      overrideMap: {}
    })
    assert.equal(resolved.lockedRequiredSet.has('name'), true)
    assert.equal(resolved.lockedRequiredSet.has('amount'), true)
    assert.equal(resolved.hiddenSet.has('name'), false)
    assert.equal(resolved.hiddenSet.has('amount'), false)
    assert.equal(resolved.stateByField.name, 'active')
    assert.equal(resolved.stateByField.amount, 'active')
    assert.equal(resolved.stateByField.description, 'archived')

    const joResolved = resolveEffectiveFormFieldConfig({
      tableKey: 'job_orders',
      userId: 5,
      allFields: ['firstName', 'billingDay', 'address'],
      requiredFields: ['firstName', 'billingDay'],
      globalMap: {},
      userMap: {},
      overrideMap: {}
    })
    assert.equal(joResolved.lockedRequiredSet.has('firstname'), true)
    assert.equal(joResolved.lockedRequiredSet.has('billingday'), false)
    assert.equal(joResolved.stateByField.billingDay, 'archived')
  })

  it('normalizes Settings Tab 2 column pools and filters unpreset table audit defaults', () => {
    assert.deepEqual([...CUSTOM_LAYOUT_TABLE_KEYS], ['status', 'teams'])
    assert.deepEqual([...READ_ONLY_TABLE_KEYS], ['subscribers'])
    assert.equal(typeof MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY, 'string')

    const userCols = getAvailableTableColumnsForMenu('users', ['id', 'fname', 'address', 'password', 'active'])
    assert.deepEqual(userCols, ['id', 'fname', 'active'])

    const appCols = getAvailableTableColumnsForMenu('applications', ['id', 'timestamp', 'status', 'firstName'])
    assert.deepEqual(appCols, ['id', 'timestamp', 'dateTime', 'status', 'kycRisk', 'firstName'])

    const accessDefaults = getDefaultColumnsForTable('access_level', ['id', 'name', 'createdDate', 'modifiedDate', 'rowVersion'])
    assert.deepEqual(accessDefaults, ['id', 'name'])

    const joDefaults = getDefaultColumnsForTable('job_orders', ['id', 'status', 'modifiedBy', 'modifiedDate'])
    assert.deepEqual(joDefaults, ['id', 'status', 'modifiedBy', 'modifiedDate'])
  })

  it('enforces JS permission guards, local fallback persistence, full-form lifecycle, SpeedtestImageFile create upload, and dark CSS contrast', () => {
    const storeSrc = read('src/stores/menuTableSettings.js')
    assert.ok(storeSrc.includes('MENU_TABLE_LOCAL_FALLBACK_STORAGE_KEY'))
    assert.ok(storeSrc.includes('lastSaveWasLocalOnly'))

    const statusSrc = read('src/components/StatusManager.vue')
    assert.ok(statusSrc.includes('!effectiveCanEdit.value'))
    assert.ok(statusSrc.includes('!effectiveCanAdd.value'))

    const teamsSrc = read('src/views/TeamsView.vue')
    assert.ok(teamsSrc.includes('!canAddTeam.value'))
    assert.ok(teamsSrc.includes('!canEditTeam.value'))

    const dynSrc = read('src/components/DynamicApiTable.vue')
    assert.ok(dynSrc.includes('unfilteredFormColumns'))
    assert.ok(dynSrc.includes("createJoForm.append('SpeedtestImageFile'"))

    const cssSrc = read('src/style.css')
    assert.ok(cssSrc.includes('html[data-bs-theme="dark"] .btn-light'))
    assert.ok(cssSrc.includes('--bs-danger-bg-subtle: rgba(239, 68, 68, 0.18)'))
  })
})
