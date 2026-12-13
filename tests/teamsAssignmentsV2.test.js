// Gene - Dec, 13, 2026: comprehensive unit, store, and wiring tests for v2 Teams & Work Assignments
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPinia, setActivePinia } from 'pinia'

import apiClient, { isV2WriteRequest } from '../src/services/api.js'
import {
  AssignmentsV2Service,
  TeamsV2Service,
  buildEntityAssignmentsPayload,
  buildTeamCreatePayload,
  buildTeamMembersSyncPayload,
  buildTeamPatchPayload,
  buildTeamUpdatePayload,
  buildTeamsQueryParams,
  flattenTeamsResponse,
  formatTeamTypeLabel,
  normalizeTeamType,
  parseTeamsApiError,
  resolveEntityAssignmentPath,
  resolveRowAssigneePreview,
  summarizeTeamTypes,
  validateTeamCode
} from '../src/services/teams.js'
import { useTeamsStore } from '../src/stores/teams.js'
import {
  buildV2ListParams,
  buildV2StatusCountRequests,
  isV2SupportedClientFilterField
} from '../src/utils/v2ReadApi.js'
import {
  AUDIT_ENTITIES,
  resolveAuditEntityFromEndpoint,
  resolveAuditTargetForRow
} from '../src/utils/auditTrail.js'
import {
  LEAF_MENU_CATALOG_ENTRIES,
  MENU_CATALOG,
  PARENT_TO_CHILD_CODES,
  menuCodeForPath
} from '../src/constants/menuCatalog.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const readRepo = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8')

const groupedTeamsFixture = {
  groupBy: 'teamType',
  totalCount: 2,
  groupCount: 2,
  groups: [
    {
      key: 'DISPATCH',
      count: 1,
      activeCount: 1,
      inactiveCount: 0,
      items: [
        {
          id: 9,
          code: 'TEAM_DISPATCH',
          name: 'Office Dispatch',
          teamType: 'DISPATCH',
          email: 'office@switchfiber.ph',
          color: '#64748B',
          isActive: true,
          memberCount: 1,
          members: [
            { userId: 10, fullName: 'Mia Cruz', email: 'mia@switchfiber.ph', roleInTeam: 'LEAD', isActive: true }
          ]
        }
      ]
    },
    {
      key: 'FIELD_TECH',
      count: 1,
      activeCount: 1,
      inactiveCount: 0,
      items: [
        {
          id: 1,
          code: 'TEAM_TECH1',
          name: 'Tech Team 1',
          teamType: 'FIELD_TECH',
          email: 'tech1@switchfiber.ph',
          color: '#3B82F6',
          isActive: true,
          memberCount: 2,
          members: [
            { userId: 55, fullName: 'Juan Dela Cruz', email: 'juan@switchfiber.ph', roleInTeam: 'LEAD', isActive: true },
            { userId: 56, fullName: 'Pedro Santos', email: 'pedro@switchfiber.ph', roleInTeam: 'MEMBER', isActive: true }
          ]
        }
      ]
    }
  ]
}

test('Teams pure helpers normalize types, validate codes, summarize groups, and flatten responses', () => {
  assert.equal(normalizeTeamType('field tech'), 'FIELD_TECH')
  assert.equal(formatTeamTypeLabel('FIELD_TECH'), 'Field Tech')
  assert.equal(formatTeamTypeLabel('CUSTOM_SECTOR'), 'Custom Sector')

  assert.equal(validateTeamCode(''), '')
  assert.equal(validateTeamCode('TEAM_NORTH.1-a'), '')
  assert.notEqual(validateTeamCode('123'), '')
  assert.notEqual(validateTeamCode('grouped'), '')
  assert.notEqual(validateTeamCode('bad space'), '')
  assert.notEqual(validateTeamCode('x'.repeat(51)), '')

  const rows = flattenTeamsResponse(groupedTeamsFixture)
  assert.equal(rows.length, 2)
  assert.equal(rows[1].members.length, 2)

  const summary = summarizeTeamTypes(rows)
  assert.deepEqual(summary, [
    { key: 'DISPATCH', count: 1, activeCount: 1, inactiveCount: 0 },
    { key: 'FIELD_TECH', count: 1, activeCount: 1, inactiveCount: 0 }
  ])

  assert.deepEqual(
    buildTeamsQueryParams({
      groupBy: 'teamType',
      teamTypes: ['field tech', 'dispatch'],
      includeMembers: true,
      search: ''
    }),
    { groupBy: 'teamType', teamTypes: 'FIELD_TECH,DISPATCH', includeMembers: 'true' }
  )
})

test('Team & Assignment payload builders format create, update, patch, members sync, and multi-assignees', () => {
  const createBody = buildTeamCreatePayload({
    name: 'Install North',
    teamType: 'field tech',
    color: '#3B82F6',
    leaderUserId: '55',
    members: [
      { userId: 55, roleInTeam: 'lead' },
      { userId: 55, roleInTeam: 'member' },
      { userId: 56, roleInTeam: 'helper' }
    ]
  })
  assert.deepEqual(createBody, {
    name: 'Install North',
    teamType: 'FIELD_TECH',
    isActive: true,
    leaderUserId: 55,
    color: '#3B82F6',
    members: [
      { userId: 55, roleInTeam: 'MEMBER' },
      { userId: 56, roleInTeam: 'HELPER' }
    ]
  })

  const updateBody = buildTeamUpdatePayload({ name: 'X', teamType: 'noc', color: '', leaderUserId: null })
  assert.equal(updateBody.color, null)
  assert.equal(updateBody.leaderUserId, null)
  assert.equal(updateBody.teamType, 'NOC')

  assert.deepEqual(buildTeamPatchPayload({ isActive: false, color: '' }), { isActive: false, color: '' })
  assert.deepEqual(buildTeamPatchPayload({ leaderUserId: '' }), { clearLeader: true })

  assert.deepEqual(
    buildTeamMembersSyncPayload([{ userId: '10', roleInTeam: 'lead' }, { userId: 'bad', roleInTeam: 'MEMBER' }]),
    { members: [{ userId: 10, roleInTeam: 'LEAD' }] }
  )

  // Promotes first item to primary when none marked, deduplicates, and preserves explicit primary
  assert.deepEqual(
    buildEntityAssignmentsPayload([
      { type: 'TEAM', id: 1 },
      { type: 'TEAM', id: 1 },
      { type: 'USER', id: 23, isPrimary: false }
    ]),
    {
      assignees: [
        { type: 'TEAM', id: 1, isPrimary: true },
        { type: 'USER', id: 23, isPrimary: false }
      ]
    }
  )

  assert.deepEqual(
    buildEntityAssignmentsPayload([
      { type: 'TEAM', id: 1, isPrimary: false },
      { type: 'USER', id: 23, isPrimary: true }
    ]),
    {
      assignees: [
        { type: 'TEAM', id: 1, isPrimary: false },
        { type: 'USER', id: 23, isPrimary: true }
      ]
    }
  )

  assert.deepEqual(buildEntityAssignmentsPayload([]), { assignees: [] })
  assert.equal(resolveEntityAssignmentPath('JOB_ORDER', 5263), '/v2/JobOrders/5263/assignments')
  assert.equal(resolveEntityAssignmentPath('ServiceOrders', 17309), '/v2/ServiceOrders/17309/assignments')
})

test('parseTeamsApiError and resolveRowAssigneePreview handle ProblemDetails and legacy email fallback', () => {
  const err409 = Object.assign(new Error('Conflict'), {
    status: 409,
    problem: { title: 'Conflict', detail: "Team code 'TEAM_X' already exists." }
  })
  const parsed = parseTeamsApiError(err409)
  assert.equal(parsed.isConflict, true)
  assert.match(parsed.fieldErrors.code, /already exists/)

  const teamsById = new Map([[1, { id: 1, code: 'TEAM_TECH1', name: 'Tech Team 1', color: '#3B82F6', email: 'tech1@switchfiber.ph' }]])
  const teamsByEmail = new Map([['office@switchfiber.ph', { id: 9, code: 'TEAM_DISPATCH', name: 'Office Dispatch', color: '#64748B', email: 'office@switchfiber.ph' }]])
  const usersByEmail = new Map([['juan@switchfiber.ph', { id: 55, fullName: 'Juan Dela Cruz', email: 'juan@switchfiber.ph', teams: [] }]])

  const byTeamId = resolveRowAssigneePreview(
    { id: 10, assignedTeamId: 1, assignedEmail: 'tech1@switchfiber.ph' },
    { teamsById, teamsByEmail, usersByEmail }
  )
  assert.equal(byTeamId.kind, 'TEAM')
  assert.equal(byTeamId.label, 'Tech Team 1')

  const byLegacyTeamEmail = resolveRowAssigneePreview(
    { id: 11, assignedTeamId: null, assignedEmail: 'office@switchfiber.ph' },
    { teamsById, teamsByEmail, usersByEmail }
  )
  assert.equal(byLegacyTeamEmail.kind, 'TEAM')
  assert.equal(byLegacyTeamEmail.isLegacyMatch, true)

  const byUser = resolveRowAssigneePreview(
    { id: 12, assignedTeamId: null, assignedEmail: 'juan@switchfiber.ph' },
    { teamsById, teamsByEmail, usersByEmail }
  )
  assert.equal(byUser.kind, 'USER')
  assert.equal(byUser.label, 'Juan Dela Cruz')

  const byLegacyRaw = resolveRowAssigneePreview(
    { id: 13, assignedTeamId: null, assignedEmail: 'unknown-tech@switchfiber.ph' },
    { teamsById, teamsByEmail, usersByEmail }
  )
  assert.equal(byLegacyRaw.kind, 'LEGACY_EMAIL')

  const comboPreview = resolveRowAssigneePreview(
    { id: 5261, assignedTeamId: 1, assignedEmail: 'juan@switchfiber.ph' },
    { teamsById, teamsByEmail, usersByEmail }
  )
  assert.equal(comboPreview.kind, 'ASSIGNMENTS')
  assert.equal(comboPreview.assignees.length, 2)
  assert.equal(comboPreview.assignees[0].assigneeType, 'USER')
  assert.equal(comboPreview.assignees[1].assigneeType, 'TEAM')

  assert.equal(resolveRowAssigneePreview({ id: 14 }, { teamsById, teamsByEmail, usersByEmail }), null)
})

test('TeamsV2Service and AssignmentsV2Service send X-App-Source on all writes and detect v2 paths', async () => {
  assert.equal(isV2WriteRequest({ method: 'POST', url: '/v2/Teams' }), true)
  assert.equal(isV2WriteRequest({ method: 'PUT', url: '/v2/JobOrders/5263/assignments' }), true)
  assert.equal(isV2WriteRequest({ method: 'PUT', url: '/v2/ServiceOrders/17309/assignments' }), true)
  assert.equal(isV2WriteRequest({ method: 'DELETE', url: '/v2/Teams/1/members/55' }), true)

  const calls = []
  const origPost = apiClient.post
  const origPut = apiClient.put
  const origPatch = apiClient.patch
  const origDelete = apiClient.delete

  apiClient.post = async (url, data, cfg) => { calls.push({ method: 'POST', url, headers: cfg?.headers }); return {} }
  apiClient.put = async (url, data, cfg) => { calls.push({ method: 'PUT', url, headers: cfg?.headers }); return {} }
  apiClient.patch = async (url, data, cfg) => { calls.push({ method: 'PATCH', url, headers: cfg?.headers }); return {} }
  apiClient.delete = async (url, cfg) => { calls.push({ method: 'DELETE', url, headers: cfg?.headers }); return {} }

  try {
    await TeamsV2Service.createTeam({ name: 'X', teamType: 'NOC' })
    await TeamsV2Service.patchTeam(1, { isActive: false })
    await TeamsV2Service.syncTeamMembers(1, [{ userId: 55, roleInTeam: 'LEAD' }])
    await TeamsV2Service.removeTeamMember(1, 55)
    await AssignmentsV2Service.updateEntityAssignments('JOB_ORDER', 5263, [{ type: 'TEAM', id: 1 }])

    assert.equal(calls.length, 5)
    for (const c of calls) {
      assert.equal(c.headers?.['X-App-Source'], 'ADMIN_PORTAL')
    }
  } finally {
    apiClient.post = origPost
    apiClient.put = origPut
    apiClient.patch = origPatch
    apiClient.delete = origDelete
  }
})

test('v2ReadApi supports assignedTeamId and assignedUserId filters for JobOrders and ServiceOrders', () => {
  assert.equal(isV2SupportedClientFilterField('JobOrders', 'assignedTeamId'), true)
  assert.equal(isV2SupportedClientFilterField('JobOrders', 'assignedUserId'), true)
  assert.equal(isV2SupportedClientFilterField('ServiceOrders', 'assignedTeamId'), true)
  assert.equal(isV2SupportedClientFilterField('ServiceOrders', 'assignedUserId'), true)

  const joReq = buildV2ListParams('JobOrders', {
    clientFilters: { assignedTeamId: '1', assignedUserId: '55' }
  })
  assert.equal(joReq.params.assignedTeamId, '1')
  assert.equal(joReq.params.assignedUserId, '55')

  const counts = buildV2StatusCountRequests('ServiceOrders', ['', 'Scheduled'], {
    clientFilters: { assignedTeamId: '9' }
  })
  assert.equal(counts[0].params.assignedTeamId, '9')
  assert.equal(counts[1].params.assignedTeamId, '9')
})

test('AuditTrail and MenuCatalog register Teams entity and users-management.teams (TM1)', () => {
  assert.ok(AUDIT_ENTITIES.includes('Teams'))
  assert.equal(resolveAuditEntityFromEndpoint('Teams'), 'Teams')
  assert.deepEqual(
    resolveAuditTargetForRow('Teams', { id: 1, code: 'TEAM_TECH1', name: 'Tech Team 1' }),
    { entity: 'Teams', recordId: '1', recordKey: 'TEAM_TECH1', title: 'Team: Tech Team 1' }
  )

  const um = MENU_CATALOG.find(item => item.code === 'users-management')
  const teamsEntry = um?.children?.find(c => c.code === 'users-management.teams')
  assert.ok(teamsEntry, 'users-management.teams must exist under Users Management')
  assert.equal(teamsEntry.shortCode, 'TM1')
  assert.equal(teamsEntry.path, '/teams')
  assert.ok(LEAF_MENU_CATALOG_ENTRIES.some(e => e.code === 'users-management.teams'))
  assert.ok(PARENT_TO_CHILD_CODES.get('users-management')?.includes('users-management.teams'))
  assert.equal(menuCodeForPath('/teams'), 'users-management.teams')
  assert.equal(menuCodeForPath('/team'), 'users-management.teams')
})

test('useTeamsStore loads grouped teams & options, toggles active state with rollback, and caches assignments', async () => {
  setActivePinia(createPinia())
  const store = useTeamsStore()

  const origGet = apiClient.get
  const origPatch = apiClient.patch
  const origPut = apiClient.put

  apiClient.get = async (url) => {
    if (String(url).includes('/v2/Teams')) return groupedTeamsFixture
    if (String(url).includes('/v2/Assignments/options')) {
      return {
        teams: [groupedTeamsFixture.groups[1].items[0]],
        users: [{ id: 55, fullName: 'Juan Dela Cruz', email: 'juan@switchfiber.ph', teams: [] }]
      }
    }
    return {}
  }

  try {
    await store.loadTeams({ force: true })
    await store.loadAssignmentOptions({ force: true })

    assert.equal(store.teams.length, 2)
    assert.equal(store.teamsById.get(1)?.name, 'Tech Team 1')
    assert.equal(store.usersById.get(55)?.fullName, 'Juan Dela Cruz')

    // Optimistic rollback check
    apiClient.patch = async () => { throw new Error('Patch failed') }
    await assert.rejects(() => store.toggleTeamActive(store.teams[0], false), /Patch failed/)
    assert.equal(store.teams[0].isActive, true)

    // Save assignment caches result for row badge lookup
    apiClient.put = async () => ({
      entityType: 'JOB_ORDER',
      entityId: 5263,
      assignedEmail: 'tech1@switchfiber.ph',
      assignedTeamId: 1,
      assignees: [
        {
          assignmentId: 100,
          assigneeType: 'TEAM',
          teamId: 1,
          displayName: 'Tech Team 1',
          color: '#3B82F6',
          isPrimary: true
        }
      ]
    })
    const saved = await store.saveEntityAssignments('JOB_ORDER', 5263, [{ type: 'TEAM', id: 1, isPrimary: true }])
    assert.equal(saved.assignees.length, 1)
    assert.equal(store.resolveRowAssignment('JOB_ORDER', { id: 5263 }).kind, 'ASSIGNMENTS')
  } finally {
    apiClient.get = origGet
    apiClient.patch = origPatch
    apiClient.put = origPut
  }
})

test('Teams and Assignment components and views are cleanly wired across the app', () => {
  assert.ok(readRepo('src/router/index.js').includes("path: '/teams'"))
  assert.ok(readRepo('src/composables/useSearch.js').includes("route: '/teams'"))

  const teamsView = readRepo('src/views/TeamsView.vue')
  assert.ok(teamsView.includes('<TeamEditorDialog'))
  assert.ok(teamsView.includes('<AuditHistoryDrawer'))
  assert.ok(teamsView.includes('<DispatchWorkloadDrawer'))

  const editorSrc = readRepo('src/components/TeamEditorDialog.vue')
  assert.ok(editorSrc.includes('TEAM_ROLES'))
  assert.ok(editorSrc.includes('<StatusColorField'))

  const pickerSrc = readRepo('src/components/WorkAssigneePicker.vue')
  assert.ok(pickerSrc.includes('Teams ('))
  assert.ok(pickerSrc.includes('Users ('))

  const tableSrc = readRepo('src/components/DynamicApiTable.vue')
  assert.ok(tableSrc.includes('<AssigneeBadges'))
  assert.ok(tableSrc.includes('<WorkAssignmentDialog'))
  assert.ok(tableSrc.includes('sfa-tracker-row-assign-btn'))
  assert.ok(
    tableSrc.indexOf('<AssigneeBadges') < tableSrc.indexOf('isUserRefField(col)'),
    'AssigneeBadges cell renderer must run before generic isUserRefField text rendering'
  )

  for (const rel of ['src/views/JobOrderList.vue', 'src/views/ServiceOrderList.vue']) {
    const src = readRepo(rel)
    assert.ok(src.includes('selectedAssignedTeamId'), `${rel} must filter by assignedTeamId`)
    assert.ok(src.includes('selectedAssignedUserId'), `${rel} must filter by assignedUserId`)
    assert.ok(src.includes('<DispatchWorkloadDrawer'), `${rel} must mount DispatchWorkloadDrawer`)
  }
})

// Gene - Dec, 13, 2026: verify hidden My Work, Workload, and duplicate Tech / User controls stay out of active templates
const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const activeTemplateOf = (rel) => {
  const src = readRepo(rel)
  const scriptIdx = src.indexOf('<script')
  const tpl = scriptIdx >= 0 ? src.slice(0, scriptIdx) : src
  return stripHtmlComments(tpl)
}

test('My Work, Workload buttons and duplicate Tech / User filter remain hidden in active templates', () => {
  for (const rel of ['src/views/JobOrderList.vue', 'src/views/ServiceOrderList.vue']) {
    const activeTpl = activeTemplateOf(rel)
    assert.ok(!activeTpl.includes('Tech / User:'), `${rel} must hide duplicate Tech / User filter`)
    assert.ok(!activeTpl.includes('label="My Work"'), `${rel} must hide My Work button`)
    assert.ok(!activeTpl.includes('label="Workload"'), `${rel} must hide Workload button`)
    assert.ok(activeTpl.includes('Assigned:'), `${rel} must keep Assigned filter visible`)
    assert.ok(activeTpl.includes('Team:'), `${rel} must keep Team filter visible`)
  }

  const serviceOrdersTpl = activeTemplateOf('src/views/ServiceOrderList.vue')
  assert.ok(serviceOrdersTpl.includes('Create Service Order'), 'ServiceOrderList.vue must keep Create Service Order button visible')

  const teamsTpl = activeTemplateOf('src/views/TeamsView.vue')
  assert.ok(!teamsTpl.includes('label="Workload & My Work"'), 'TeamsView.vue must hide Workload & My Work button')
  assert.ok(teamsTpl.includes('label="Create Team"'), 'TeamsView.vue must keep Create Team button visible')
  assert.ok(teamsTpl.includes('aria-label="Reload teams"'), 'TeamsView.vue must keep Reload teams button visible')
})
