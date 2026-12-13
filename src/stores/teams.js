// Gene - Dec, 13, 2026: Pinia store for v2 Teams, roster members, assignment options, workload, and JO/SO assignments
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import {
  AssignmentsV2Service,
  TeamsV2Service,
  buildTeamCreatePayload,
  buildTeamPatchPayload,
  buildTeamUpdatePayload,
  flattenTeamsResponse,
  normalizeAssignmentOptionsResponse,
  normalizeTeamDto,
  normalizeWorkAssignmentsResponse,
  normalizeWorkloadResponse,
  resolveRowAssigneePreview,
  summarizeTeamTypes
} from '../services/teams.js'

const canonicalWorkEntity = (entityType) => {
  const norm = String(entityType ?? '').trim().replace(/[\s_-]+/g, '').toLowerCase()
  if (norm === 'serviceorder' || norm === 'serviceorders' || norm === 'so') return 'SERVICE_ORDER'
  return 'JOB_ORDER'
}

const assignmentCacheKey = (entityType, entityId) => {
  const id = String(entityId ?? '').trim()
  return id ? `${canonicalWorkEntity(entityType)}:${id}` : ''
}

export const useTeamsStore = defineStore('teams', () => {
  const teams = ref([])
  const isLoadingTeams = ref(false)
  const isLoadedTeams = ref(false)
  const teamsError = ref(null)

  const assignmentTeams = ref([])
  const assignmentUsers = ref([])
  const isLoadingOptions = ref(false)
  const isLoadedOptions = ref(false)
  const optionsError = ref(null)

  const workload = ref({ byTeam: [], byUser: [] })
  const isLoadingWorkload = ref(false)
  const isLoadedWorkload = ref(false)
  const workloadError = ref(null)

  const entityAssignmentsCache = shallowRef(new Map())

  let pendingTeamsPromise = null
  let pendingOptionsPromise = null
  let pendingWorkloadPromise = null

  const typeGroups = computed(() => summarizeTeamTypes(teams.value))

  const teamsById = computed(() => {
    const map = new Map()
    for (const t of assignmentTeams.value) {
      if (t?.id) map.set(Number(t.id), t)
    }
    for (const t of teams.value) {
      if (t?.id) map.set(Number(t.id), t)
    }
    return map
  })

  const teamsByEmail = computed(() => {
    const map = new Map()
    for (const t of [...assignmentTeams.value, ...teams.value]) {
      const email = String(t?.email ?? '').trim().toLowerCase()
      if (email && !map.has(email)) map.set(email, t)
    }
    return map
  })

  const usersById = computed(() => {
    const map = new Map()
    for (const u of assignmentUsers.value) {
      if (u?.id) map.set(Number(u.id), u)
    }
    return map
  })

  const usersByEmail = computed(() => {
    const map = new Map()
    for (const u of assignmentUsers.value) {
      const email = String(u?.email ?? '').trim().toLowerCase()
      if (email && !map.has(email)) map.set(email, u)
    }
    return map
  })

  const idOrCodeOf = (team) => (team?.id !== null && team?.id !== undefined ? team.id : team?.code)

  const findLocalIndex = (team) => teams.value.findIndex(t =>
    (team?.id !== null && team?.id !== undefined && t.id === team.id) ||
    (team?.code && t.code === team.code)
  )

  const replaceLocal = (team, patch) => {
    const idx = findLocalIndex(team)
    if (idx === -1) return null
    const prev = teams.value[idx]
    const next = [...teams.value]
    next[idx] = { ...prev, ...patch }
    teams.value = next
    return prev
  }

  const invalidateOptions = () => {
    isLoadedOptions.value = false
    isLoadedWorkload.value = false
  }

  const loadTeams = async ({ force = false } = {}) => {
    if (pendingTeamsPromise && !force) return pendingTeamsPromise
    if (isLoadedTeams.value && !force) return teams.value

    isLoadingTeams.value = true
    teamsError.value = null

    const run = async () => {
      try {
        const res = await TeamsV2Service.getTeamsGrouped({
          groupBy: 'teamType',
          includeMembers: true,
          ...(force ? { fresh: true } : {})
        })
        teams.value = flattenTeamsResponse(res)
        isLoadedTeams.value = true
        return teams.value
      } catch (err) {
        teamsError.value = err?.message || 'Unable to load teams.'
        return teams.value
      } finally {
        isLoadingTeams.value = false
        pendingTeamsPromise = null
      }
    }

    pendingTeamsPromise = run()
    return pendingTeamsPromise
  }

  const loadAssignmentOptions = async ({ force = false, includeInactive = false } = {}) => {
    if (pendingOptionsPromise && !force) return pendingOptionsPromise
    if (isLoadedOptions.value && !force && !includeInactive) {
      return { teams: assignmentTeams.value, users: assignmentUsers.value }
    }

    isLoadingOptions.value = true
    optionsError.value = null

    const run = async () => {
      try {
        const res = await AssignmentsV2Service.getOptions({ includeInactive })
        const normalized = normalizeAssignmentOptionsResponse(res)
        assignmentTeams.value = normalized.teams
        assignmentUsers.value = normalized.users
        isLoadedOptions.value = !includeInactive
        return normalized
      } catch (err) {
        optionsError.value = err?.message || 'Unable to load assignment options.'
        return { teams: assignmentTeams.value, users: assignmentUsers.value }
      } finally {
        isLoadingOptions.value = false
        pendingOptionsPromise = null
      }
    }

    pendingOptionsPromise = run()
    return pendingOptionsPromise
  }

  const loadWorkload = async ({ force = false } = {}) => {
    if (pendingWorkloadPromise && !force) return pendingWorkloadPromise
    if (isLoadedWorkload.value && !force) return workload.value

    isLoadingWorkload.value = true
    workloadError.value = null

    const run = async () => {
      try {
        const res = await AssignmentsV2Service.getWorkload()
        workload.value = normalizeWorkloadResponse(res)
        isLoadedWorkload.value = true
        return workload.value
      } catch (err) {
        workloadError.value = err?.message || 'Unable to load workload summary.'
        return workload.value
      } finally {
        isLoadingWorkload.value = false
        pendingWorkloadPromise = null
      }
    }

    pendingWorkloadPromise = run()
    return pendingWorkloadPromise
  }

  const toggleTeamActive = async (team, nextActive = !team?.isActive) => {
    const desired = Boolean(nextActive)
    const prev = replaceLocal(team, { isActive: desired })
    try {
      const res = await TeamsV2Service.patchTeam(idOrCodeOf(team), buildTeamPatchPayload({ isActive: desired }))
      if (res && typeof res === 'object' && res.id !== undefined) {
        replaceLocal(team, normalizeTeamDto(res))
      }
      invalidateOptions()
      return res
    } catch (err) {
      if (prev) replaceLocal(team, { isActive: prev.isActive })
      throw err
    }
  }

  const setTeamColor = async (team, color) => {
    const clean = String(color ?? '').trim()
    const prev = replaceLocal(team, { color: clean || null })
    try {
      const res = await TeamsV2Service.patchTeam(idOrCodeOf(team), buildTeamPatchPayload({ color: clean }))
      if (res && typeof res === 'object' && res.id !== undefined) {
        replaceLocal(team, normalizeTeamDto(res))
      }
      invalidateOptions()
      return res
    } catch (err) {
      if (prev) replaceLocal(team, { color: prev.color })
      throw err
    }
  }

  const createTeam = async (input) => {
    const res = await TeamsV2Service.createTeam(buildTeamCreatePayload(input))
    invalidateOptions()
    await Promise.all([loadTeams({ force: true }), loadAssignmentOptions({ force: true })])
    return res
  }

  const updateTeam = async (team, input, membersList = null) => {
    const idOrCode = idOrCodeOf(team)
    const res = await TeamsV2Service.updateTeam(idOrCode, buildTeamUpdatePayload(input))
    if (Array.isArray(membersList)) {
      await TeamsV2Service.syncTeamMembers(idOrCode, membersList)
    }
    invalidateOptions()
    await Promise.all([loadTeams({ force: true }), loadAssignmentOptions({ force: true })])
    return res
  }

  const addOrUpdateMember = async (team, member) => {
    const res = await TeamsV2Service.upsertTeamMember(idOrCodeOf(team), member)
    invalidateOptions()
    await Promise.all([loadTeams({ force: true }), loadAssignmentOptions({ force: true })])
    return res
  }

  const removeMember = async (team, userId) => {
    const res = await TeamsV2Service.removeTeamMember(idOrCodeOf(team), userId)
    invalidateOptions()
    await Promise.all([loadTeams({ force: true }), loadAssignmentOptions({ force: true })])
    return res
  }

  const setCachedEntityAssignments = (entityType, entityId, response) => {
    const key = assignmentCacheKey(entityType, entityId)
    if (!key) return null
    const normalized = normalizeWorkAssignmentsResponse(response)
    const next = new Map(entityAssignmentsCache.value)
    next.set(key, normalized)
    entityAssignmentsCache.value = next
    return normalized
  }

  const getCachedEntityAssignments = (entityType, entityId) => {
    const key = assignmentCacheKey(entityType, entityId)
    if (!key) return null
    return entityAssignmentsCache.value.get(key) || null
  }

  const fetchEntityAssignments = async (entityType, entityId) => {
    const res = await AssignmentsV2Service.getEntityAssignments(entityType, entityId)
    return setCachedEntityAssignments(entityType, entityId, res)
  }

  const saveEntityAssignments = async (entityType, entityId, assignees) => {
    const res = await AssignmentsV2Service.updateEntityAssignments(entityType, entityId, assignees)
    const normalized = setCachedEntityAssignments(entityType, entityId, res)
    isLoadedWorkload.value = false
    return normalized
  }

  const resolveRowAssignment = (entityType, row) => {
    if (!row || typeof row !== 'object') return null
    const rowId = row.id ?? row.Id ?? row.ID
    const cached = rowId ? getCachedEntityAssignments(entityType, rowId) : null
    if (cached && cached.assignees.length > 0) {
      return { kind: 'ASSIGNMENTS', cached, assignees: cached.assignees }
    }
    return resolveRowAssigneePreview(row, {
      teamsById: teamsById.value,
      teamsByEmail: teamsByEmail.value,
      usersByEmail: usersByEmail.value
    })
  }

  return {
    teams,
    isLoadingTeams,
    isLoadedTeams,
    teamsError,
    assignmentTeams,
    assignmentUsers,
    isLoadingOptions,
    isLoadedOptions,
    optionsError,
    workload,
    isLoadingWorkload,
    isLoadedWorkload,
    workloadError,
    entityAssignmentsCache,
    typeGroups,
    teamsById,
    teamsByEmail,
    usersById,
    usersByEmail,
    loadTeams,
    loadAssignmentOptions,
    loadWorkload,
    invalidateOptions,
    toggleTeamActive,
    setTeamColor,
    createTeam,
    updateTeam,
    addOrUpdateMember,
    removeMember,
    getCachedEntityAssignments,
    fetchEntityAssignments,
    saveEntityAssignments,
    resolveRowAssignment
  }
})
