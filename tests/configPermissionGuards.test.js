// Gene - Dec, 5, 2026: unit and wiring tests for Pack C status scoping, access levels, menus, and delete-impact guards
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  findDuplicateRecordByScopedName,
  getCanonicalStatusEditWarning,
  findUsersWithOrphanedAccessLevel,
  countUsersInAccessLevel,
  getProtectedAccessLevelWarning,
  analyzeDeleteImpact
} from '../src/utils/configPermissionGuards.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8')

test('findDuplicateRecordByScopedName allows identical Status names across distinct types and blocks same type + name', () => {
  const statusRows = [
    { id: 1, type: 'PAYMENT', name: 'Pending', description: 'Pending' },
    { id: 2, type: 'BILLING', name: 'Pending', description: 'Pending' },
    { id: 3, type: 'APPLICATION', name: 'Cancelled', description: 'Cancelled' }
  ]

  // Same name under a NEW type (DISCOUNT) is allowed!
  assert.equal(
    findDuplicateRecordByScopedName({
      rows: statusRows,
      endpoint: 'Status',
      form: { type: 'DISCOUNT', name: 'Pending' }
    }),
    null
  )

  // Same name under SAME type (case-insensitive) is blocked!
  const dupStatus = findDuplicateRecordByScopedName({
    rows: statusRows,
    endpoint: 'Status',
    form: { type: 'payment', name: ' pending ' }
  })
  assert.deepEqual(dupStatus, { id: 1, name: 'Pending', type: 'PAYMENT' })

  // Editing row #1 itself is allowed
  assert.equal(
    findDuplicateRecordByScopedName({
      rows: statusRows,
      endpoint: 'Status',
      form: { type: 'PAYMENT', name: 'Pending' },
      excludeId: 1
    }),
    null
  )

  // Non-Status endpoints still enforce unique name globally
  const planDup = findDuplicateRecordByScopedName({
    rows: [{ id: 10, name: 'Fiber 100' }],
    endpoint: 'Plans',
    form: { name: 'fiber 100' }
  })
  assert.deepEqual(planDup, { id: 10, name: 'Fiber 100' })
})

test('getCanonicalStatusEditWarning warns when renaming or deleting built-in status codes', () => {
  const deleteWarn = getCanonicalStatusEditWarning({
    record: { id: 5, type: 'JOB_ORDER', name: 'Activated' },
    action: 'delete'
  })
  assert.equal(deleteWarn?.code, 'CANONICAL_STATUS_DELETE')

  const renameWarn = getCanonicalStatusEditWarning({
    record: { id: 6, type: 'APPLICATION', name: 'Inprogress' },
    nextName: 'Working',
    action: 'edit'
  })
  assert.equal(renameWarn?.code, 'CANONICAL_STATUS_RENAME')

  // Editing description or casing with same token does not warn
  assert.equal(
    getCanonicalStatusEditWarning({
      record: { id: 6, type: 'APPLICATION', name: 'Inprogress' },
      nextName: 'In Progress',
      action: 'edit'
    }),
    null
  )

  // Custom non-canonical status does not warn
  assert.equal(
    getCanonicalStatusEditWarning({
      record: { id: 9, type: 'SO_VISIT', name: 'VIP Escalation' },
      nextName: 'Priority Escalation',
      action: 'edit'
    }),
    null
  )
})

test('findUsersWithOrphanedAccessLevel flags missing or deleted accesslevel_id and stays silent while accessLevels is empty', () => {
  const users = [
    { id: 1, fname: 'Admin', lname: 'One', username: 'admin1', accesslevel_id: 3 },
    { id: 2, fname: 'Orphan', lname: 'Two', username: 'orphan2', accesslevel_id: 999 },
    { id: 3, fname: 'Blank', lname: 'Three', username: 'blank3', accesslevel_id: '' }
  ]

  assert.deepEqual(findUsersWithOrphanedAccessLevel({ users, accessLevels: [] }), [])

  const orphaned = findUsersWithOrphanedAccessLevel({
    users,
    accessLevels: [{ id: 3, value: '3', name: 'Super Admin (SA1)' }]
  })
  assert.deepEqual(orphaned.map(u => u.id), [2, 3])
  assert.equal(countUsersInAccessLevel({ accessLevelId: 3, users }), 1)
})

test('getProtectedAccessLevelWarning protects Super Admin and FIT1 from accidental deletion or renaming', () => {
  const saDelete = getProtectedAccessLevelWarning({
    record: { id: 3, name: 'Super Admin (SA1)' },
    action: 'delete'
  })
  assert.equal(saDelete?.severity, 'danger')

  const fitRename = getProtectedAccessLevelWarning({
    record: { id: 9, name: 'Field Installation Team (FIT1)' },
    nextName: 'Contractors',
    action: 'edit'
  })
  assert.equal(fitRename?.code, 'PROTECTED_ACCESS_LEVEL_RENAME')

  assert.equal(
    getProtectedAccessLevelWarning({
      record: { id: 11, name: 'Guest (GST1)' },
      nextName: 'Visitor',
      action: 'edit'
    }),
    null
  )
})

test('analyzeDeleteImpact detects self-delete, open tickets, assigned users, and downstream references', () => {
  const userImpact = analyzeDeleteImpact({
    endpoint: 'Users',
    record: { id: 7, email: 'tech@example.com' },
    currentUserId: 7,
    lookups: {
      jobOrders: [{ id: 50, assignedEmail: 'tech@example.com', status: 'Inprogress' }],
      serviceOrders: [{ id: 60, assignedEmail: 'tech@example.com', visitStatus: 'Scheduled' }]
    }
  })
  assert.ok(userImpact.some(w => w.code === 'DELETE_SELF_USER'))
  assert.ok(userImpact.some(w => w.code === 'DELETE_USER_OPEN_ASSIGNMENTS'))

  const accessImpact = analyzeDeleteImpact({
    endpoint: 'AccessLevel',
    record: { id: 9, name: 'Field Installation Team (FIT1)' },
    lookups: {
      users: [{ id: 1, accesslevel_id: 9 }, { id: 2, accesslevel_id: 9 }]
    }
  })
  assert.ok(accessImpact.some(w => w.code === 'PROTECTED_ACCESS_LEVEL_DELETE'))
  assert.ok(accessImpact.some(w => w.code === 'DELETE_ACCESS_LEVEL_HAS_USERS'))

  const lcpImpact = analyzeDeleteImpact({
    endpoint: 'Lcps',
    record: { id: 3, name: 'LCP 001' },
    lookups: {
      lcpNapLocations: [{ id: 11, lcp: 'lcp 001', nap: 'NAP 1' }]
    }
  })
  assert.ok(lcpImpact.some(w => w.code === 'DELETE_PLANT_NODE_IN_USE'))
})

test('Pack C views and DynamicApiTable wire Status fallback banner, AccessLevel diagnostics, local menu badge, and delete impact', () => {
  const fmSrc = read('src/views/FileMaintenance.vue')
  const alSrc = read('src/views/AccessLevelManagement.vue')
  const tableSrc = read('src/components/DynamicApiTable.vue')

  assert.match(fmSrc, /sfa-tracker-status-fallback-notice/)
  assert.match(fmSrc, /statusStore\.isUsingFallback/)

  assert.match(alSrc, /sfa-tracker-access-level-diagnostics/)
  assert.match(alSrc, /unmatchedServerMenus/)
  assert.match(alSrc, /unresolvedMenuCodes/)

  assert.match(tableSrc, /findDuplicateRecordByScopedName/)
  assert.match(tableSrc, /sfa-tracker-orphaned-access-level-notice/)
  assert.match(tableSrc, /sfa-tracker-client-menu-local-badge/)
  assert.match(tableSrc, /saved in this browser only/)
  assert.match(tableSrc, /deleteImpactWarnings/)
})
