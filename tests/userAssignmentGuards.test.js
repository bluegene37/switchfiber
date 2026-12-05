// Gene - Dec, 5, 2026: unit and wiring tests for Pack A user and assignment guards
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  isUserActive,
  findUserEmailAndUsernameConflicts,
  findUsersMissingEmail,
  resolveAssignedEmailStatus,
  isActiveDispatchStatus,
  getUnassignedDispatchWarning,
  shouldRouteDuplicateEmailToAllUsers,
  countOpenAssignmentsForEmail,
  buildUserFormWarnings
} from '../src/utils/userAssignmentGuards.js'
import { findDuplicateUserEmails } from '../src/utils/userEmailDuplicates.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(join(__dirname, '..', rel), 'utf8')

test('isUserActive treats explicit false, 0, and inactive strings as inactive while defaulting active to true', () => {
  assert.equal(isUserActive({ id: 1 }), true)
  assert.equal(isUserActive({ id: 2, active: true }), true)
  assert.equal(isUserActive({ id: 3, active: 1 }), true)
  assert.equal(isUserActive({ id: 4, active: false }), false)
  assert.equal(isUserActive({ id: 5, active: 'false' }), false)
  assert.equal(isUserActive({ id: 6, active: 0 }), false)
  assert.equal(isUserActive({ id: 7, active: '0' }), false)
  assert.equal(isUserActive({ id: 8, active: 'Inactive' }), false)
  assert.equal(isUserActive(null), false)
})

test('findUserEmailAndUsernameConflicts catches duplicate email and username while skipping excluded user ID', () => {
  const users = [
    { id: 1, fname: 'Gene', lname: 'Medel', username: 'bluegene37', email: 'gene@example.com', active: true },
    { id: 2, fname: 'Ana', lname: 'Cruz', username: 'anacruz', email: 'ana@example.com', active: true },
    { id: 2, fname: 'Ana', lname: 'Cruz', username: 'anacruz', email: 'ana@example.com', active: true }
  ]

  const createConflict = findUserEmailAndUsernameConflicts({
    email: ' GENE@example.com ',
    username: 'ANACRUZ',
    users
  })
  assert.equal(createConflict.emailConflict?.users.length, 1)
  assert.equal(createConflict.emailConflict?.users[0].id, 1)
  assert.equal(createConflict.usernameConflict?.users.length, 1)
  assert.equal(createConflict.usernameConflict?.users[0].id, 2)

  const selfEdit = findUserEmailAndUsernameConflicts({
    email: 'gene@example.com',
    username: 'bluegene37',
    users,
    excludeUserId: 1
  })
  assert.equal(selfEdit.emailConflict, null)
  assert.equal(selfEdit.usernameConflict, null)
})

test('findUsersMissingEmail returns only active users lacking an email address', () => {
  const missing = findUsersMissingEmail([
    { id: 1, fname: 'Tech', lname: 'One', username: 'tech1', email: '', active: true, accesslevel_id: 9 },
    { id: 2, fname: 'Tech', lname: 'Two', username: 'tech2', email: '   ', active: true, accesslevel_id: 9 },
    { id: 3, fname: 'Old', lname: 'Tech', username: 'oldtech', email: '', active: false, accesslevel_id: 9 },
    { id: 4, fname: 'Good', lname: 'Tech', username: 'goodtech', email: 'good@example.com', active: true, accesslevel_id: 9 }
  ])
  assert.deepEqual(missing.map(u => u.id), [1, 2])
  assert.equal(missing[0].name, 'Tech One')
})

test('resolveAssignedEmailStatus identifies inactive-only, unmatched, duplicate, and healthy emails', () => {
  const users = [
    { id: 1, fname: 'Active', lname: 'User', email: 'active@example.com', active: true },
    { id: 2, fname: 'Former', lname: 'Tech', email: 'inactive@example.com', active: false },
    { id: 3, fname: 'Dup', lname: 'One', email: 'dup@example.com', active: true },
    { id: 4, fname: 'Dup', lname: 'Two', email: 'dup@example.com', active: false }
  ]
  const duplicateGroups = findDuplicateUserEmails(users)

  assert.equal(resolveAssignedEmailStatus({ email: '', users, duplicateGroups }).isEmpty, true)

  const activeStatus = resolveAssignedEmailStatus({ email: 'ACTIVE@example.com', users, duplicateGroups })
  assert.equal(activeStatus.hasActiveUser, true)
  assert.equal(activeStatus.allInactive, false)
  assert.equal(activeStatus.isUnmatched, false)

  const inactiveStatus = resolveAssignedEmailStatus({ email: 'inactive@example.com', users, duplicateGroups })
  assert.equal(inactiveStatus.hasActiveUser, false)
  assert.equal(inactiveStatus.allInactive, true)
  assert.equal(inactiveStatus.inactiveUsers.length, 1)

  const unmatchedStatus = resolveAssignedEmailStatus({ email: 'missing@example.com', users, duplicateGroups })
  assert.equal(unmatchedStatus.isUnmatched, true)
  assert.equal(unmatchedStatus.allInactive, false)

  const dupStatus = resolveAssignedEmailStatus({ email: 'dup@example.com', users, duplicateGroups })
  assert.equal(dupStatus.duplicateGroup?.count, 2)
  assert.equal(dupStatus.hasActiveUser, true)
})

test('isActiveDispatchStatus and getUnassignedDispatchWarning detect unassigned active dispatches', () => {
  assert.equal(isActiveDispatchStatus('Inprogress', 'JobOrders'), true)
  assert.equal(isActiveDispatchStatus('Scheduled', 'JobOrders'), true)
  assert.equal(isActiveDispatchStatus('Activated', 'JobOrders'), false)
  assert.equal(isActiveDispatchStatus('Dispatched', 'ServiceOrders'), true)
  assert.equal(isActiveDispatchStatus('Done', 'ServiceOrders'), false)

  const joWarn = getUnassignedDispatchWarning({
    endpoint: 'JobOrders',
    status: 'Scheduled',
    assignedEmail: ''
  })
  assert.equal(joWarn.show, true)
  assert.match(joWarn.message, /Scheduled/)

  const joAssigned = getUnassignedDispatchWarning({
    endpoint: 'JobOrders',
    status: 'Scheduled',
    assignedEmail: 'tech@example.com'
  })
  assert.equal(joAssigned.show, false)

  const soWarn = getUnassignedDispatchWarning({
    endpoint: 'ServiceOrders',
    visitStatus: 'In Progress',
    assignedEmail: '   '
  })
  assert.equal(soWarn.show, true)
})

test('shouldRouteDuplicateEmailToAllUsers returns true when duplicate group spans users outside /tech scope', () => {
  const allUsers = [
    { id: 1, fname: 'Admin', lname: 'User', email: 'shared@example.com', accesslevel_id: 3 },
    { id: 2, fname: 'Tech', lname: 'User', email: 'shared@example.com', accesslevel_id: 9 }
  ]
  const groups = findDuplicateUserEmails(allUsers)
  const techScoped = [allUsers[1]]

  assert.equal(shouldRouteDuplicateEmailToAllUsers({ group: groups[0], scopedUsers: techScoped }), true)
  assert.equal(shouldRouteDuplicateEmailToAllUsers({ group: groups[0], scopedUsers: allUsers }), false)
})

test('countOpenAssignmentsForEmail and buildUserFormWarnings warn on conflicts, blank email, email edits, and leaving /tech scope', () => {
  const jobOrders = [
    { id: 10, assignedEmail: 'old@example.com', status: 'Inprogress' },
    { id: 11, assignedEmail: 'OLD@example.com', status: 'Activated' },
    { id: 12, assignedEmail: 'other@example.com', status: 'Scheduled' }
  ]
  const serviceOrders = [
    { id: 20, assignedEmail: 'old@example.com', visitStatus: 'Scheduled', supportStatus: 'Pending' },
    { id: 21, assignedEmail: 'old@example.com', visitStatus: 'Done', supportStatus: 'Resolved' }
  ]

  const counts = countOpenAssignmentsForEmail({ email: 'old@example.com', jobOrders, serviceOrders })
  assert.deepEqual(counts, { jobOrderCount: 1, serviceOrderCount: 1, total: 2 })

  const warnings = buildUserFormWarnings({
    scope: 'edit',
    form: {
      id: 5,
      email: 'dup@example.com',
      username: 'dupuser',
      active: true,
      accesslevel_id: 3
    },
    baseSnapshot: {
      id: 5,
      email: 'old@example.com',
      username: 'olduser',
      accesslevel_id: 9
    },
    users: [
      { id: 5, fname: 'Edited', lname: 'User', email: 'old@example.com', username: 'olduser', active: true },
      { id: 6, fname: 'Other', lname: 'User', email: 'dup@example.com', username: 'dupuser', active: true }
    ],
    hasAccessLevelNameScope: true,
    matchedScopedAccessLevelIds: new Set(['9']),
    jobOrders,
    serviceOrders
  })

  const codes = warnings.map(w => w.code)
  assert.ok(codes.includes('USER_DUPLICATE_EMAIL'))
  assert.ok(codes.includes('USER_DUPLICATE_USERNAME'))
  assert.ok(codes.includes('USER_EMAIL_CHANGED_OPEN_ASSIGNMENTS'))
  assert.ok(codes.includes('TECH_ROLE_MOVED_OUT'))
  const emailChanged = warnings.find(w => w.code === 'USER_EMAIL_CHANGED_OPEN_ASSIGNMENTS')
  assert.match(emailChanged.message, /2 open ticket/)
})

test('Pack A UI components and DynamicApiTable wire missing-email, inactive/unmatched, and FormGuardBanner checks', () => {
  const hintSrc = read('src/components/AssignedEmailFieldHint.vue')
  const noticeSrc = read('src/components/DuplicateEmailNotice.vue')
  const bannerSrc = read('src/components/FormGuardBanner.vue')
  const tableSrc = read('src/components/DynamicApiTable.vue')

  assert.match(hintSrc, /resolveAssignedEmailStatus/)
  assert.match(hintSrc, /getUnassignedDispatchWarning/)
  assert.match(hintSrc, /sfa-tracker-assigned-email-inactive-warning/)
  assert.match(hintSrc, /sfa-tracker-assigned-email-unmatched-warning/)
  assert.match(hintSrc, /sfa-tracker-unassigned-dispatch-warning/)

  assert.match(noticeSrc, /shouldRouteDuplicateEmailToAllUsers/)
  assert.match(noticeSrc, /sfa-tracker-missing-email-notice/)
  assert.match(noticeSrc, /missingEmailUsers/)

  assert.match(bannerSrc, /sfa-tracker-form-guard-banner/)
  assert.match(bannerSrc, /defineEmits\(\['action',\s*'update:acknowledged'\]\)/)

  assert.match(tableSrc, /import FormGuardBanner from '\.\/FormGuardBanner\.vue'/)
  assert.match(tableSrc, /<FormGuardBanner :warnings="createFormWarnings"/)
  assert.match(tableSrc, /<FormGuardBanner :warnings="editFormWarnings"/)
  assert.match(tableSrc, /:missing-email-users="activeUsersMissingEmail"/)
})
