<template>
  <div class="d-flex flex-column gap-3 sfa-work-assignee-picker">
    <!-- Selected Assignees Summary -->
    <div class="p-2.5 rounded-3 border bg-body-tertiary">
      <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
        <span class="small fw-semibold text-body">
          Selected Assignees ({{ selectedEntries.length }})
        </span>
        <button
          v-if="selectedEntries.length > 0 && !disabled"
          type="button"
          class="btn btn-sm btn-link text-danger text-decoration-none p-0 small"
          @click="clearAll"
        >
          <i class="pi pi-times me-1" style="font-size: 0.7rem;" aria-hidden="true"></i>Unassign All
        </button>
      </div>

      <div v-if="selectedEntries.length === 0" class="small text-secondary fst-italic">
        No team or user selected. Saving clears all assignees.
      </div>

      <div v-else class="d-flex flex-wrap gap-1.5">
        <div
          v-for="entry in selectedEntries"
          :key="entry.key"
          class="d-inline-flex align-items-center gap-1.5 px-2 py-1 rounded-pill border bg-body small"
        >
          <span
            v-if="entry.swatch"
            class="rounded-circle border flex-shrink-0"
            :style="{ width: '8px', height: '8px', backgroundColor: entry.swatch }"
            aria-hidden="true"
          ></span>
          <i v-else :class="['pi', entry.type === 'TEAM' ? 'pi-users text-primary' : 'pi-user text-info']" style="font-size: 0.72rem;" aria-hidden="true"></i>
          <span class="fw-medium text-body">{{ entry.label }}</span>
          <span class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.65rem;">
            {{ entry.type === 'TEAM' ? 'Team' : 'User' }}
          </span>
          <button
            v-if="selectedEntries.length > 1 && !disabled"
            type="button"
            class="btn btn-sm btn-link p-0 border-0 ms-0.5"
            v-tooltip.top="entry.isPrimary ? 'Primary assignee' : 'Mark as primary'"
            :aria-label="entry.isPrimary ? `${entry.label} is primary` : `Set ${entry.label} as primary`"
            @click="setPrimary(entry.type, entry.id)"
          >
            <i :class="['pi', entry.isPrimary ? 'pi-star-fill text-warning' : 'pi-star text-secondary']" style="font-size: 0.76rem;" aria-hidden="true"></i>
          </button>
          <span v-else-if="entry.isPrimary" class="badge bg-warning bg-opacity-15 text-warning-emphasis" style="font-size: 0.64rem;">
            Primary
          </span>
          <button
            v-if="!disabled"
            type="button"
            class="btn btn-sm btn-link text-secondary p-0 border-0 ms-0.5"
            :aria-label="`Remove ${entry.label}`"
            @click="toggleSelection(entry.type, entry.id)"
          >
            <i class="pi pi-times" style="font-size: 0.72rem;" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>

    <!-- Search + Mode Tabs -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center gap-2">
      <div class="input-group input-group-sm flex-grow-1">
        <span class="input-group-text bg-body border-end-0 text-secondary">
          <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
        </span>
        <input
          v-model="search"
          type="text"
          class="form-control border-start-0 shadow-none"
          :disabled="disabled"
          placeholder="Search teams, members, users, email..."
          aria-label="Search assignees"
        />
        <button v-if="search" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="search = ''">
          <i class="pi pi-times" style="font-size: 0.75rem;"></i>
        </button>
      </div>

      <div class="btn-group btn-group-sm flex-shrink-0" role="group" aria-label="Assignee type">
        <button
          type="button"
          class="btn"
          :class="activeTab === 'teams' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="activeTab = 'teams'"
        >
          <i class="pi pi-users me-1" style="font-size: 0.75rem;" aria-hidden="true"></i>
          Teams ({{ filteredTeams.length }})
        </button>
        <button
          type="button"
          class="btn"
          :class="activeTab === 'users' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="activeTab = 'users'"
        >
          <i class="pi pi-user me-1" style="font-size: 0.75rem;" aria-hidden="true"></i>
          Users ({{ filteredUsers.length }})
        </button>
      </div>
    </div>

    <!-- Department Sub-filter (Teams tab) -->
    <div v-if="activeTab === 'teams' && teamTypeChoices.length > 1" class="d-flex flex-wrap gap-1.5">
      <button
        type="button"
        class="btn btn-sm rounded-pill px-2.5 py-0.5"
        :class="selectedTeamType === '' ? 'btn-primary' : 'btn-outline-secondary'"
        style="font-size: 0.74rem;"
        @click="selectedTeamType = ''"
      >
        All Departments
      </button>
      <button
        v-for="t in teamTypeChoices"
        :key="t.value"
        type="button"
        class="btn btn-sm rounded-pill px-2.5 py-0.5"
        :class="selectedTeamType === t.value ? 'btn-primary' : 'btn-outline-secondary'"
        style="font-size: 0.74rem;"
        @click="selectedTeamType = t.value"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- Options List -->
    <div v-if="teamsStore.isLoadingOptions && !teamsStore.isLoadedOptions" class="py-4 text-center small text-secondary">
      <i class="pi pi-spin pi-spinner me-2"></i>Loading teams and users...
    </div>

    <div v-else-if="activeTab === 'teams'" class="sfa-picker-scroll border rounded-3 divide-y bg-body">
      <div v-if="filteredTeams.length === 0" class="p-3 text-center small text-secondary">
        No matching active teams.
      </div>
      <button
        v-for="team in filteredTeams"
        :key="team.id"
        type="button"
        class="w-100 text-start btn btn-link text-decoration-none p-2.5 border-0 border-bottom rounded-0 d-flex align-items-start gap-2.5 sfa-picker-row"
        :class="{ 'bg-primary bg-opacity-10': isSelected('TEAM', team.id) }"
        :disabled="disabled"
        @click="toggleSelection('TEAM', team.id)"
      >
        <i
          :class="['pi mt-1 flex-shrink-0', isSelected('TEAM', team.id) ? 'pi-check-square text-primary' : 'pi-stop text-secondary']"
          aria-hidden="true"
        ></i>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex flex-wrap align-items-center gap-1.5">
            <span
              class="rounded-circle border flex-shrink-0"
              :style="dotStyle(team.color)"
              aria-hidden="true"
            ></span>
            <span class="fw-semibold small text-body">{{ team.name }}</span>
            <span class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.66rem;">
              {{ formatTeamTypeLabel(team.teamType) }}
            </span>
            <span class="badge bg-body-secondary text-secondary" style="font-size: 0.66rem;">
              {{ team.memberCount }} {{ team.memberCount === 1 ? 'member' : 'members' }}
            </span>
          </div>
          <div v-if="team.email || (team.members && team.members.length)" class="small text-secondary text-truncate mt-0.5" style="font-size: 0.74rem;">
            <span v-if="team.members && team.members.length">
              {{ memberSummary(team.members) }}
            </span>
            <span v-if="team.email && team.members && team.members.length"> · </span>
            <span v-if="team.email" class="font-monospace">{{ team.email }}</span>
          </div>
        </div>
      </button>
    </div>

    <div v-else class="sfa-picker-scroll border rounded-3 bg-body">
      <div v-if="filteredUsers.length === 0" class="p-3 text-center small text-secondary">
        No matching active users.
      </div>
      <button
        v-for="user in filteredUsers"
        :key="user.id"
        type="button"
        class="w-100 text-start btn btn-link text-decoration-none p-2.5 border-0 border-bottom rounded-0 d-flex align-items-start gap-2.5 sfa-picker-row"
        :class="{ 'bg-primary bg-opacity-10': isSelected('USER', user.id) }"
        :disabled="disabled"
        @click="toggleSelection('USER', user.id)"
      >
        <i
          :class="['pi mt-1 flex-shrink-0', isSelected('USER', user.id) ? 'pi-check-square text-primary' : 'pi-stop text-secondary']"
          aria-hidden="true"
        ></i>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex flex-wrap align-items-center gap-1.5">
            <span class="fw-semibold small text-body">{{ user.fullName }}</span>
            <span v-if="user.accessLevelName" class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.66rem;">
              {{ user.accessLevelName }}
            </span>
            <span
              v-for="t in user.teams || []"
              :key="`${user.id}-${t.teamId}`"
              class="badge rounded-pill border"
              :class="hasCustomStatusBackground(t.color) ? 'sfa-status-badge-custom' : 'bg-primary bg-opacity-10 text-primary'"
              :style="buildStatusBadgeStyle(t.color) || undefined"
              style="font-size: 0.65rem;"
            >
              {{ t.name }}
            </span>
          </div>
          <div v-if="user.email || user.username" class="small text-secondary font-monospace text-truncate mt-0.5" style="font-size: 0.74rem;">
            {{ user.email || user.username }}
          </div>
        </div>
      </button>
    </div>
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: grouped picker for 1 Team, 1 User, or multiple assignees with primary star toggle
import { computed, onMounted, ref } from 'vue'
import { useTeamsStore } from '../stores/teams'
import {
  buildEntityAssignmentsPayload,
  formatTeamTypeLabel,
  normalizeTeamType
} from '../services/teams'
import {
  buildStatusBadgeStyle,
  getStatusSwatchColor,
  hasCustomStatusBackground
} from '../utils/statusColor'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
  defaultTab: { type: String, default: 'teams' }
})

const emit = defineEmits(['update:modelValue'])

const teamsStore = useTeamsStore()
const search = ref('')
const activeTab = ref(props.defaultTab === 'users' ? 'users' : 'teams')
const selectedTeamType = ref('')

onMounted(() => {
  if (!teamsStore.isLoadedOptions && !teamsStore.isLoadingOptions) {
    teamsStore.loadAssignmentOptions()
  }
})

const normalizedList = computed(() => buildEntityAssignmentsPayload(props.modelValue).assignees)

const selectedSet = computed(() => new Set(normalizedList.value.map(a => `${a.type}:${a.id}`)))
const primaryItem = computed(() => normalizedList.value.find(a => a.isPrimary) || normalizedList.value[0] || null)

const isSelected = (type, id) => selectedSet.value.has(`${type}:${Number(id)}`)

const emitNormalized = (list) => {
  emit('update:modelValue', buildEntityAssignmentsPayload(list).assignees)
}

const toggleSelection = (type, rawId) => {
  if (props.disabled) return
  const id = Number(rawId)
  if (!id) return
  const key = `${type}:${id}`
  if (selectedSet.value.has(key)) {
    emitNormalized(normalizedList.value.filter(a => `${a.type}:${a.id}` !== key))
  } else {
    emitNormalized([...normalizedList.value, { type, id, isPrimary: normalizedList.value.length === 0 }])
  }
}

const setPrimary = (type, rawId) => {
  if (props.disabled) return
  const id = Number(rawId)
  emitNormalized(
    normalizedList.value.map(a => ({
      ...a,
      isPrimary: a.type === type && a.id === id
    }))
  )
}

const clearAll = () => {
  if (props.disabled) return
  emit('update:modelValue', [])
}

const selectedEntries = computed(() =>
  normalizedList.value.map(item => {
    if (item.type === 'TEAM') {
      const team = teamsStore.teamsById.get(item.id)
      return {
        key: `TEAM:${item.id}`,
        type: 'TEAM',
        id: item.id,
        isPrimary: Boolean(primaryItem.value && primaryItem.value.type === 'TEAM' && primaryItem.value.id === item.id),
        label: team?.name || `Team #${item.id}`,
        swatch: getStatusSwatchColor(team?.color)
      }
    }
    const user = teamsStore.usersById.get(item.id)
    return {
      key: `USER:${item.id}`,
      type: 'USER',
      id: item.id,
      isPrimary: Boolean(primaryItem.value && primaryItem.value.type === 'USER' && primaryItem.value.id === item.id),
      label: user?.fullName || user?.email || `User #${item.id}`,
      swatch: ''
    }
  })
)

const teamTypeChoices = computed(() => {
  const seen = new Set()
  const out = []
  for (const t of teamsStore.assignmentTeams) {
    const code = normalizeTeamType(t?.teamType)
    if (!code || seen.has(code)) continue
    seen.add(code)
    out.push({ value: code, label: formatTeamTypeLabel(code) })
  }
  return out.sort((a, b) => a.label.localeCompare(b.label))
})

const filteredTeams = computed(() => {
  const q = search.value.trim().toLowerCase()
  return teamsStore.assignmentTeams.filter(t => {
    if (selectedTeamType.value && normalizeTeamType(t.teamType) !== selectedTeamType.value) return false
    if (!q) return true
    const membersText = (t.members || []).map(m => `${m.fullName} ${m.email || ''}`).join(' ')
    return [t.name, t.code, t.teamType, t.email, t.leaderName, membersText]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const filteredUsers = computed(() => {
  const q = search.value.trim().toLowerCase()
  return teamsStore.assignmentUsers.filter(u => {
    if (!q) return true
    const teamsText = (u.teams || []).map(t => `${t.name} ${t.code}`).join(' ')
    return [u.fullName, u.username, u.email, u.accessLevelName, teamsText]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const dotStyle = (color) => ({
  width: '10px',
  height: '10px',
  backgroundColor: getStatusSwatchColor(color) || 'var(--bs-secondary-bg)'
})

const memberSummary = (members = []) =>
  members
    .slice(0, 4)
    .map(m => (m.roleInTeam === 'LEAD' ? `${m.fullName} (Lead)` : m.fullName))
    .join(', ') + (members.length > 4 ? ` +${members.length - 4}` : '')
</script>

<style scoped>
.sfa-picker-scroll {
  max-height: 280px;
  overflow-y: auto;
}

.sfa-picker-row:hover:not(:disabled) {
  background-color: var(--bs-tertiary-bg);
}

.sfa-picker-row:last-child {
  border-bottom: 0 !important;
}
</style>
