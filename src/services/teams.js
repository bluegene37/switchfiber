// Gene - Dec, 13, 2026: v2 Teams and Work Assignments API service, payload builders, and normalizers
import apiClient, { buildV2AuditHeaders } from './api.js'
import { getStatusSwatchColor } from '../utils/statusColor.js'

export const TEAMS_V2_PATH = '/v2/Teams'
export const ASSIGNMENTS_V2_PATH = '/v2/Assignments'

export const TEAM_TYPE_PRESETS = Object.freeze([
  { value: 'FIELD_TECH', label: 'Field Tech', icon: 'pi-wrench' },
  { value: 'DISPATCH', label: 'Dispatch', icon: 'pi-send' },
  { value: 'SUPPORT', label: 'Support', icon: 'pi-headphones' },
  { value: 'NOC', label: 'NOC', icon: 'pi-server' },
  { value: 'BILLING', label: 'Billing', icon: 'pi-wallet' },
  { value: 'SALES', label: 'Sales', icon: 'pi-briefcase' },
  { value: 'OPERATIONS', label: 'Operations', icon: 'pi-sitemap' }
])

export const TEAM_ROLES = Object.freeze(['LEAD', 'MEMBER', 'HELPER'])

export const TEAM_ROLE_META = Object.freeze({
  LEAD: {
    label: 'Lead',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  },
  MEMBER: {
    label: 'Member',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25'
  },
  HELPER: {
    label: 'Helper',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25'
  }
})

const TEAM_RESERVED_CODES = new Set(['paged', 'grouped', 'types'])
const TEAM_CODE_RE = /^[A-Za-z0-9_.-]+$/

const toNullableString = (value) => {
  if (value === null || value === undefined) return null
  const str = String(value).trim()
  return str ? str : null
}

const toNullableId = (value) => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : null
}

export function normalizeTeamType(type) {
  return String(type ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_')
}

export function formatTeamTypeLabel(type) {
  const code = normalizeTeamType(type)
  if (!code) return 'General'
  const preset = TEAM_TYPE_PRESETS.find(p => p.value === code)
  if (preset) return preset.label
  return code
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function validateTeamCode(code) {
  const str = String(code ?? '').trim()
  if (!str) return ''
  if (str.length > 50) return 'Code must be 50 characters or less.'
  if (!TEAM_CODE_RE.test(str)) return 'Code can only use letters, numbers, _, - and .'
  if (/^\d+$/.test(str)) return 'Code cannot be only numbers.'
  if (TEAM_RESERVED_CODES.has(str.toLowerCase())) return `"${str}" is reserved, pick another code.`
  return ''
}

export function normalizeTeamRole(role, fallback = 'MEMBER') {
  const clean = String(role ?? '').trim().toUpperCase()
  return clean || fallback
}

export function normalizeTeamMemberDto(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const userId = toNullableId(row.userId ?? row.id)
  return {
    userId: userId ?? 0,
    fullName: String(row.fullName ?? row.name ?? row.username ?? row.email ?? (userId ? `User #${userId}` : 'User')).trim(),
    username: toNullableString(row.username),
    email: toNullableString(row.email),
    accessLevelName: toNullableString(row.accessLevelName),
    roleInTeam: normalizeTeamRole(row.roleInTeam, 'MEMBER'),
    isActive: row.isActive !== false,
    joinedDate: toNullableString(row.joinedDate)
  }
}

export function normalizeTeamDto(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const id = toNullableId(row.id)
  const membersRaw = Array.isArray(row.members) ? row.members : null
  const members = membersRaw ? membersRaw.map(normalizeTeamMemberDto) : undefined
  const memberCountRaw = Number(row.memberCount)
  const memberCount = Number.isFinite(memberCountRaw)
    ? memberCountRaw
    : (Array.isArray(members) ? members.length : 0)

  return {
    id: id ?? row.id ?? null,
    code: String(row.code ?? '').trim(),
    name: String(row.name ?? '').trim(),
    teamType: normalizeTeamType(row.teamType) || 'FIELD_TECH',
    description: toNullableString(row.description),
    email: toNullableString(row.email),
    leaderUserId: toNullableId(row.leaderUserId),
    leaderName: toNullableString(row.leaderName),
    leaderEmail: toNullableString(row.leaderEmail),
    color: toNullableString(row.color),
    isActive: row.isActive !== false,
    memberCount,
    createdBy: toNullableString(row.createdBy),
    createdDate: toNullableString(row.createdDate),
    modifiedBy: toNullableString(row.modifiedBy),
    modifiedDate: toNullableString(row.modifiedDate),
    ...(members ? { members } : {})
  }
}

export function flattenTeamsResponse(response) {
  if (Array.isArray(response)) return response.map(normalizeTeamDto)
  if (!response || typeof response !== 'object') return []
  if (Array.isArray(response.groups)) {
    const out = []
    for (const group of response.groups) {
      if (Array.isArray(group?.items)) {
        group.items.forEach(item => out.push(normalizeTeamDto(item)))
      }
    }
    return out
  }
  if (Array.isArray(response.items)) return response.items.map(normalizeTeamDto)
  if (Array.isArray(response.teams)) return response.teams.map(normalizeTeamDto)
  const arrayKey = Object.keys(response).find(k => Array.isArray(response[k]))
  return arrayKey ? response[arrayKey].map(normalizeTeamDto) : []
}

export function summarizeTeamTypes(rows = []) {
  const map = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = normalizeTeamType(row?.teamType)
    if (!key) continue
    if (!map.has(key)) map.set(key, { key, count: 0, activeCount: 0, inactiveCount: 0 })
    const entry = map.get(key)
    entry.count += 1
    if (row?.isActive === false) entry.inactiveCount += 1
    else entry.activeCount += 1
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
}

export function buildTeamsQueryParams(params = {}) {
  const out = {}
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return
    if (key === 'teamTypes') {
      const list = (Array.isArray(value) ? value : String(value).split(','))
        .map(t => normalizeTeamType(t))
        .filter(Boolean)
      if (list.length) out.teamTypes = [...new Set(list)].join(',')
      return
    }
    if (key === 'teamType') {
      const norm = normalizeTeamType(value)
      if (norm) out.teamType = norm
      return
    }
    out[key] = typeof value === 'boolean' ? String(value) : value
  })
  return out
}

export function buildTeamMembersSyncPayload(members = []) {
  const list = Array.isArray(members) ? members : []
  const byUser = new Map()
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const userId = toNullableId(item.userId ?? item.id)
    if (!userId) continue
    byUser.set(userId, {
      userId,
      roleInTeam: normalizeTeamRole(item.roleInTeam, 'MEMBER')
    })
  }
  return { members: [...byUser.values()] }
}

export function buildTeamCreatePayload(input = {}) {
  const payload = {
    name: String(input.name ?? '').trim(),
    teamType: normalizeTeamType(input.teamType) || 'FIELD_TECH',
    isActive: input.isActive !== false
  }
  const code = toNullableString(input.code)
  if (code) payload.code = code
  const description = toNullableString(input.description)
  if (description) payload.description = description
  const email = toNullableString(input.email)
  if (email) payload.email = email
  const leaderUserId = toNullableId(input.leaderUserId)
  if (leaderUserId) payload.leaderUserId = leaderUserId
  const color = toNullableString(input.color)
  if (color) payload.color = color
  if (Array.isArray(input.members)) {
    const { members } = buildTeamMembersSyncPayload(input.members)
    if (members.length) payload.members = members
  }
  return payload
}

export function buildTeamUpdatePayload(input = {}) {
  const payload = {
    name: String(input.name ?? '').trim(),
    teamType: normalizeTeamType(input.teamType) || 'FIELD_TECH',
    description: toNullableString(input.description),
    email: toNullableString(input.email),
    leaderUserId: toNullableId(input.leaderUserId),
    color: toNullableString(input.color),
    isActive: input.isActive !== false
  }
  const code = toNullableString(input.code)
  if (code) payload.code = code
  return payload
}

export function buildTeamPatchPayload(patch = {}) {
  const out = {}
  if (!patch || typeof patch !== 'object') return out
  if (patch.name !== undefined) out.name = String(patch.name ?? '').trim()
  if (patch.code !== undefined) out.code = String(patch.code ?? '').trim()
  if (patch.teamType !== undefined) out.teamType = normalizeTeamType(patch.teamType)
  if (patch.description !== undefined) out.description = toNullableString(patch.description) ?? ''
  if (patch.email !== undefined) out.email = toNullableString(patch.email) ?? ''
  if (patch.color !== undefined) out.color = String(patch.color ?? '').trim()
  if (typeof patch.isActive === 'boolean') out.isActive = patch.isActive
  if (patch.clearLeader === true) {
    out.clearLeader = true
  } else if (patch.leaderUserId !== undefined) {
    const lid = toNullableId(patch.leaderUserId)
    if (lid) out.leaderUserId = lid
    else out.clearLeader = true
  }
  return out
}

export function buildEntityAssignmentsPayload(assignees = []) {
  const list = Array.isArray(assignees) ? assignees : []
  const seen = new Set()
  const out = []

  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const type = String(item.type ?? item.assigneeType ?? '').trim().toUpperCase()
    if (type !== 'TEAM' && type !== 'USER') continue
    const fallbackId = type === 'TEAM' ? (item.teamId ?? item.id) : (item.userId ?? item.id)
    const id = toNullableId(fallbackId)
    if (!id) continue
    const dedupeKey = `${type}:${id}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    out.push({
      type,
      id,
      isPrimary: Boolean(item.isPrimary)
    })
  }

  if (out.length > 0) {
    const firstPrimaryIdx = out.findIndex(a => a.isPrimary)
    const primaryIdx = firstPrimaryIdx >= 0 ? firstPrimaryIdx : 0
    out.forEach((a, idx) => {
      a.isPrimary = idx === primaryIdx
    })
  }

  return { assignees: out }
}

export function normalizeWorkAssigneeDto(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const assigneeType = String(row.assigneeType ?? row.type ?? 'USER').trim().toUpperCase() === 'TEAM' ? 'TEAM' : 'USER'
  const teamMembers = Array.isArray(row.teamMembers) ? row.teamMembers.map(normalizeTeamMemberDto) : undefined
  return {
    assignmentId: toNullableId(row.assignmentId ?? row.id) ?? 0,
    assigneeType,
    userId: toNullableId(row.userId),
    teamId: toNullableId(row.teamId),
    displayName: toNullableString(row.displayName),
    email: toNullableString(row.email),
    teamCode: toNullableString(row.teamCode),
    teamType: row.teamType ? normalizeTeamType(row.teamType) : null,
    color: toNullableString(row.color),
    isPrimary: Boolean(row.isPrimary),
    assignedBy: toNullableString(row.assignedBy),
    assignedAtUtc: toNullableString(row.assignedAtUtc),
    ...(teamMembers ? { teamMembers } : {})
  }
}

export function normalizeWorkAssignmentsResponse(raw = {}) {
  const data = raw && typeof raw === 'object' ? raw : {}
  return {
    entityType: String(data.entityType ?? '').trim().toUpperCase() === 'SERVICE_ORDER' ? 'SERVICE_ORDER' : 'JOB_ORDER',
    entityId: toNullableId(data.entityId) ?? 0,
    assignedEmail: toNullableString(data.assignedEmail),
    assignedTeamId: toNullableId(data.assignedTeamId),
    assignees: Array.isArray(data.assignees) ? data.assignees.map(normalizeWorkAssigneeDto) : []
  }
}

export function normalizeAssignableUserDto(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  const id = toNullableId(row.id) ?? 0
  const teams = Array.isArray(row.teams)
    ? row.teams.map(t => ({
        teamId: toNullableId(t.teamId ?? t.id) ?? 0,
        code: String(t.code ?? '').trim(),
        name: String(t.name ?? '').trim(),
        teamType: normalizeTeamType(t.teamType),
        color: toNullableString(t.color),
        roleInTeam: normalizeTeamRole(t.roleInTeam, 'MEMBER')
      }))
    : []
  return {
    id,
    fullName: String(row.fullName ?? row.name ?? row.username ?? row.email ?? `User #${id}`).trim(),
    username: toNullableString(row.username),
    email: toNullableString(row.email),
    accessLevelId: toNullableId(row.accessLevelId),
    accessLevelName: toNullableString(row.accessLevelName),
    teams
  }
}

export function normalizeAssignmentOptionsResponse(raw = {}) {
  const data = raw && typeof raw === 'object' ? raw : {}
  return {
    teams: Array.isArray(data.teams) ? data.teams.map(normalizeTeamDto) : [],
    users: Array.isArray(data.users) ? data.users.map(normalizeAssignableUserDto) : []
  }
}

const normalizeWorkloadRow = (raw = {}) => {
  const row = raw && typeof raw === 'object' ? raw : {}
  const activeJobOrders = Number(row.activeJobOrders) || 0
  const activeServiceOrders = Number(row.activeServiceOrders) || 0
  const totalActive = Number.isFinite(Number(row.totalActive))
    ? Number(row.totalActive)
    : activeJobOrders + activeServiceOrders
  return {
    id: toNullableId(row.id) ?? 0,
    code: toNullableString(row.code),
    name: String(row.name ?? row.email ?? `#${row.id ?? ''}`).trim(),
    email: toNullableString(row.email),
    color: toNullableString(row.color),
    activeJobOrders,
    activeServiceOrders,
    totalActive
  }
}

export function normalizeWorkloadResponse(raw = {}) {
  const data = raw && typeof raw === 'object' ? raw : {}
  return {
    byTeam: Array.isArray(data.byTeam) ? data.byTeam.map(normalizeWorkloadRow) : [],
    byUser: Array.isArray(data.byUser) ? data.byUser.map(normalizeWorkloadRow) : []
  }
}

export function normalizeMyWorkItemDto(raw = {}) {
  const row = raw && typeof raw === 'object' ? raw : {}
  return {
    entityType: String(row.entityType ?? '').trim().toUpperCase() === 'SERVICE_ORDER' ? 'SERVICE_ORDER' : 'JOB_ORDER',
    entityId: toNullableId(row.entityId ?? row.id) ?? 0,
    referenceKey: toNullableString(row.referenceKey),
    customerName: toNullableString(row.customerName),
    status: toNullableString(row.status),
    secondaryStatus: toNullableString(row.secondaryStatus),
    assignedEmail: toNullableString(row.assignedEmail),
    assignedTeamId: toNullableId(row.assignedTeamId),
    assignedTeamName: toNullableString(row.assignedTeamName),
    assignmentSource: String(row.assignmentSource ?? 'DIRECT').trim().toUpperCase(),
    createdDate: toNullableString(row.createdDate),
    modifiedDate: toNullableString(row.modifiedDate)
  }
}

export function parseTeamsApiError(err) {
  const status = Number(err?.status || err?.response?.status || 0)
  const problem = err?.problem || err?.response?.data || {}
  const fieldErrors = {}
  const rawErrors = problem?.errors && typeof problem.errors === 'object' ? problem.errors : null
  if (rawErrors) {
    Object.entries(rawErrors).forEach(([field, msgs]) => {
      const key = String(field).replace(/^\$\./, '').replace(/^request\./i, '')
      const lower = key.charAt(0).toLowerCase() + key.slice(1)
      fieldErrors[lower] = Array.isArray(msgs) ? msgs.join(' ') : String(msgs)
    })
  } else if (err?.fieldErrors && typeof err.fieldErrors === 'object') {
    Object.entries(err.fieldErrors).forEach(([field, msg]) => {
      const lower = String(field).charAt(0).toLowerCase() + String(field).slice(1)
      fieldErrors[lower] = String(msg)
    })
  }
  const detail = toNullableString(problem?.detail)
  let message = detail || toNullableString(problem?.title) || err?.message || 'Request failed.'
  if (status === 409) {
    message = detail || 'A team with this code already exists.'
    if (!fieldErrors.code) fieldErrors.code = message
  } else if (status === 404) {
    message = detail || 'That team or record no longer exists. Refresh and try again.'
  } else if (status === 400 && Object.keys(fieldErrors).length > 0 && !detail) {
    message = 'Please fix the highlighted fields.'
  }
  return { status, message, fieldErrors, isConflict: status === 409, isNotFound: status === 404 }
}

export function resolveEntityAssignmentPath(entityType, id) {
  const norm = String(entityType ?? '').trim().replace(/[\s_-]+/g, '').toLowerCase()
  const safeId = encodeURIComponent(String(id ?? '').trim())
  if (norm === 'joborder' || norm === 'joborders' || norm === 'jo') {
    return `/v2/JobOrders/${safeId}/assignments`
  }
  if (norm === 'serviceorder' || norm === 'serviceorders' || norm === 'so') {
    return `/v2/ServiceOrders/${safeId}/assignments`
  }
  throw new Error(`Unsupported assignment entity: ${entityType}`)
}

/**
 * Derive a display assignee summary from row fields (`assignedTeamId` and `assignedEmail`)
 * plus cached options maps, falling back cleanly to legacy email strings.
 */
export function resolveRowAssigneePreview(row, { teamsById = null, teamsByEmail = null, usersByEmail = null } = {}) {
  if (!row || typeof row !== 'object') return null

  const teamId = toNullableId(row.assignedTeamId ?? row.AssignedTeamId)
  const emailRaw = toNullableString(row.assignedEmail ?? row.AssignedEmail)
  if (teamId && teamsById instanceof Map && teamsById.has(teamId)) {
    const team = teamsById.get(teamId)
    // Gene - Dec, 13, 2026: show both user and team chips after reload when assignedEmail points to a distinct person
    if (emailRaw) {
      const emailKey = emailRaw.toLowerCase()
      const teamEmail = String(team.email || '').trim().toLowerCase()
      const teamLeaderEmail = String(team.leaderEmail || '').trim().toLowerCase()
      const emailTeam = teamsByEmail instanceof Map ? teamsByEmail.get(emailKey) : null
      const matchesSameTeam = (teamEmail && emailKey === teamEmail) ||
        (!teamEmail && teamLeaderEmail && emailKey === teamLeaderEmail) ||
        (emailTeam && Number(emailTeam.id) === Number(team.id))
      if (!matchesSameTeam && usersByEmail instanceof Map && usersByEmail.has(emailKey)) {
        const matchedUser = usersByEmail.get(emailKey)
        return {
          kind: 'ASSIGNMENTS',
          assignees: [
            {
              assignmentId: 0,
              assigneeType: 'USER',
              userId: matchedUser?.id ?? null,
              teamId: null,
              displayName: matchedUser?.fullName || emailRaw,
              email: emailRaw,
              isPrimary: true
            },
            {
              assignmentId: 0,
              assigneeType: 'TEAM',
              userId: null,
              teamId: team.id,
              displayName: team.name,
              email: team.email,
              teamCode: team.code,
              teamType: team.teamType,
              color: team.color,
              isPrimary: false
            }
          ]
        }
      }
    }
    return {
      kind: 'TEAM',
      team,
      label: team.name,
      color: team.color,
      swatch: getStatusSwatchColor(team.color),
      code: team.code,
      teamType: team.teamType,
      sublabel: emailRaw || team.email || ''
    }
  }

  if (emailRaw) {
    const emailKey = emailRaw.toLowerCase()
    if (teamsByEmail instanceof Map && teamsByEmail.has(emailKey)) {
      const team = teamsByEmail.get(emailKey)
      return {
        kind: 'TEAM',
        team,
        label: team.name,
        color: team.color,
        swatch: getStatusSwatchColor(team.color),
        code: team.code,
        teamType: team.teamType,
        sublabel: emailRaw,
        isLegacyMatch: true
      }
    }
    if (usersByEmail instanceof Map && usersByEmail.has(emailKey)) {
      const user = usersByEmail.get(emailKey)
      return {
        kind: 'USER',
        user,
        label: user.fullName || emailRaw,
        email: emailRaw,
        teams: user.teams || []
      }
    }
    return {
      kind: 'LEGACY_EMAIL',
      label: emailRaw,
      email: emailRaw
    }
  }

  if (teamId) {
    return {
      kind: 'TEAM',
      team: { id: teamId, name: `Team #${teamId}` },
      label: `Team #${teamId}`,
      color: null,
      swatch: '',
      code: '',
      teamType: ''
    }
  }

  return null
}

const withV2AuditHeaders = (config = {}) => ({
  ...config,
  headers: {
    ...buildV2AuditHeaders(),
    ...(config?.headers || {})
  }
})

const teamPathFor = (idOrCode) => `${TEAMS_V2_PATH}/${encodeURIComponent(String(idOrCode ?? '').trim())}`

export const TeamsV2Service = {
  getTeamsGrouped(params = {}, config = {}) {
    return apiClient.get(TEAMS_V2_PATH, {
      cancelOnNavigate: false,
      ...config,
      params: buildTeamsQueryParams({ groupBy: 'teamType', includeMembers: true, ...params })
    })
  },
  getTeamsPaged(params = {}, config = {}) {
    return apiClient.get(TEAMS_V2_PATH, {
      ...config,
      params: buildTeamsQueryParams({ pageSize: 50, ...params })
    })
  },
  getTeamTypes(params = {}, config = {}) {
    return apiClient.get(`${TEAMS_V2_PATH}/types`, {
      ...config,
      params: buildTeamsQueryParams(params)
    })
  },
  getTeamByIdOrCode(idOrCode, config = {}) {
    return apiClient.get(teamPathFor(idOrCode), config)
  },
  createTeam(data, config = {}) {
    return apiClient.post(TEAMS_V2_PATH, data, withV2AuditHeaders(config))
  },
  updateTeam(idOrCode, data, config = {}) {
    return apiClient.put(teamPathFor(idOrCode), data, withV2AuditHeaders(config))
  },
  patchTeam(idOrCode, patch, config = {}) {
    return apiClient.patch(teamPathFor(idOrCode), patch, withV2AuditHeaders(config))
  },
  syncTeamMembers(idOrCode, members, config = {}) {
    return apiClient.put(
      `${teamPathFor(idOrCode)}/members`,
      buildTeamMembersSyncPayload(members),
      withV2AuditHeaders(config)
    )
  },
  upsertTeamMember(idOrCode, member, config = {}) {
    return apiClient.post(
      `${teamPathFor(idOrCode)}/members`,
      {
        userId: Number(member?.userId),
        roleInTeam: normalizeTeamRole(member?.roleInTeam, 'MEMBER')
      },
      withV2AuditHeaders(config)
    )
  },
  removeTeamMember(idOrCode, userId, config = {}) {
    return apiClient.delete(
      `${teamPathFor(idOrCode)}/members/${encodeURIComponent(String(userId ?? '').trim())}`,
      withV2AuditHeaders(config)
    )
  }
}

export const AssignmentsV2Service = {
  getOptions(params = {}, config = {}) {
    return apiClient.get(`${ASSIGNMENTS_V2_PATH}/options`, {
      cancelOnNavigate: false,
      ...config,
      params: buildTeamsQueryParams({ includeInactive: false, ...params })
    })
  },
  getWorkload(config = {}) {
    return apiClient.get(`${ASSIGNMENTS_V2_PATH}/workload`, config)
  },
  getMyWork(params = {}, config = {}) {
    return apiClient.get(`${ASSIGNMENTS_V2_PATH}/my-work`, {
      ...config,
      params: buildTeamsQueryParams(params)
    })
  },
  getEntityAssignments(entityType, id, config = {}) {
    return apiClient.get(resolveEntityAssignmentPath(entityType, id), config)
  },
  updateEntityAssignments(entityType, id, assignees, config = {}) {
    return apiClient.put(
      resolveEntityAssignmentPath(entityType, id),
      buildEntityAssignmentsPayload(assignees),
      withV2AuditHeaders(config)
    )
  }
}
