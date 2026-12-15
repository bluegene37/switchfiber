<template>
  <div class="d-flex flex-column gap-4 sfa-teams-view">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Teams</h1>
        <p class="small text-secondary mt-1 mb-0">
          Manage department teams, rosters, colors, and dispatch assignments across Job Orders and Service Orders.
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <!-- Gene - Dec, 13, 2026: hide Workload & My Work button for now -->
        <!--
        <Button
          type="button"
          icon="pi pi-chart-bar"
          label="Workload & My Work"
          severity="secondary"
          outlined
          size="small"
          @click="openWorkloadDrawer"
        />
        -->
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="teamsStore.isLoadingTeams"
          v-tooltip.top="'Reload teams'"
          aria-label="Reload teams"
          @click="reloadAll"
        />
        <Button
          v-if="canAddTeam"
          type="button"
          icon="pi pi-plus"
          label="Create Team"
          size="small"
          @click="openCreate"
        />
      </div>
    </div>

    <!-- Filters Card -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="input-group input-group-sm flex-grow-1" style="max-width: 340px;">
          <span class="input-group-text bg-body border-end-0 text-secondary">
            <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
          </span>
          <input
            v-model="search"
            type="text"
            class="form-control border-start-0 shadow-none"
            placeholder="Search team, code, leader, member..."
            aria-label="Search teams"
          />
          <button v-if="search" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="search = ''">
            <i class="pi pi-times" style="font-size: 0.75rem;"></i>
          </button>
        </div>

        <div class="btn-group btn-group-sm" role="group" aria-label="Filter active status">
          <button
            v-for="opt in activeFilterOptions"
            :key="opt.value"
            type="button"
            class="btn"
            :class="activeFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
            @click="activeFilter = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Department Filter Pills -->
      <div class="d-flex flex-wrap align-items-center gap-1.5">
        <button
          v-for="tab in departmentTabs"
          :key="tab.value || 'ALL'"
          type="button"
          class="btn btn-sm rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1.5"
          :class="selectedType === tab.value ? 'btn-primary text-white shadow-xs' : 'btn-light border text-secondary bg-body-tertiary'"
          @click="selectedType = tab.value"
        >
          <i v-if="tab.icon" :class="['pi', tab.icon]" style="font-size: 0.78rem;" aria-hidden="true"></i>
          <span>{{ tab.label }}</span>
          <span
            class="badge rounded-pill"
            :class="selectedType === tab.value ? 'bg-white bg-opacity-25 text-white' : 'bg-secondary bg-opacity-10 text-secondary'"
            style="font-size: 0.68rem;"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>
    </div>

    <div v-if="teamsStore.teamsError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
      {{ teamsStore.teamsError }}
    </div>

    <div v-if="teamsStore.isLoadingTeams && !teamsStore.isLoadedTeams" class="card shadow-sm border-0 rounded-4 bg-body p-5 text-center small text-secondary">
      <i class="pi pi-spin pi-spinner me-2"></i>Loading teams...
    </div>

    <div v-else-if="groupedTeams.length === 0" class="card shadow-sm border-0 rounded-4 bg-body p-5 text-center small text-secondary">
      No teams match your current filters.
    </div>

    <!-- Grouped Team Cards -->
    <div v-else class="d-flex flex-column gap-4">
      <div v-for="group in groupedTeams" :key="group.type" class="d-flex flex-column gap-2.5">
        <div class="d-flex flex-wrap align-items-center gap-2 px-1">
          <i :class="['pi text-primary', iconForType(group.type)]" aria-hidden="true"></i>
          <h2 class="fs-6 fw-bold text-body mb-0">{{ formatTeamTypeLabel(group.type) }}</h2>
          <span class="font-monospace small text-secondary">{{ group.type }}</span>
          <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">{{ group.items.length }}</span>
          <span class="badge rounded-pill bg-success bg-opacity-10 text-success border border-success border-opacity-25">
            {{ group.activeCount }} active
          </span>
          <span
            v-if="group.inactiveCount > 0"
            class="badge rounded-pill bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25"
          >
            {{ group.inactiveCount }} inactive
          </span>
        </div>

        <div class="row g-3">
          <div v-for="team in group.items" :key="team.id" class="col-12 col-md-6 col-xl-4">
            <div
              class="card h-100 shadow-sm border rounded-4 bg-body sfa-team-card"
              :class="{ 'opacity-75': team.isActive === false }"
            >
              <div class="card-body d-flex flex-column gap-2.5 p-3">
                <!-- Card Top Bar -->
                <div class="d-flex align-items-start justify-content-between gap-2">
                  <div class="min-w-0">
                    <div class="d-flex flex-wrap align-items-center gap-1.5">
                      <span
                        class="badge rounded-pill sfa-status-badge border d-inline-flex align-items-center gap-1"
                        :class="hasCustomStatusBackground(team.color) ? 'sfa-status-badge-custom' : 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25'"
                        :style="teamBadgeStyle(team.color) || undefined"
                      >
                        <i class="pi pi-users" style="font-size: 0.7rem;" aria-hidden="true"></i>
                        <span>{{ team.name }}</span>
                      </span>
                      <span class="font-monospace small text-secondary">{{ team.code }}</span>
                    </div>
                  </div>

                  <div class="d-flex align-items-center gap-1 flex-shrink-0">
                    <ToggleSwitch
                      :model-value="team.isActive"
                      :disabled="!canEditTeam || isPending(team)"
                      :aria-label="`${team.isActive ? 'Deactivate' : 'Activate'} ${team.name}`"
                      @update:model-value="onToggleActive(team, $event)"
                    />
                    <Button
                      type="button"
                      icon="pi pi-history"
                      severity="secondary"
                      text
                      rounded
                      size="small"
                      v-tooltip.top="'Team Audit History'"
                      :aria-label="`History for ${team.name}`"
                      @click="openAuditHistory(team)"
                    />
                    <Button
                      v-if="canEditTeam"
                      type="button"
                      icon="pi pi-pencil"
                      severity="secondary"
                      text
                      rounded
                      size="small"
                      v-tooltip.top="'Edit Team & Roster'"
                      :aria-label="`Edit ${team.name}`"
                      @click="openEdit(team)"
                    />
                  </div>
                </div>

                <p v-if="team.description" class="small text-secondary mb-0">
                  {{ team.description }}
                </p>

                <!-- Meta Details -->
                <div class="d-flex flex-wrap align-items-center gap-3 small text-secondary">
                  <button
                    type="button"
                    class="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-1.5 text-body"
                    :disabled="!canEditTeam || isPending(team)"
                    v-tooltip.top="!canEditTeam ? '' : 'Change team color'"
                    @click="openColorPopover($event, team)"
                  >
                    <span
                      class="sfa-status-dot border"
                      :class="{ 'sfa-status-dot-empty': !swatch(team.color) }"
                      :style="swatch(team.color) ? { backgroundColor: swatch(team.color) } : undefined"
                    ></span>
                    <span class="font-monospace small">{{ team.color || 'No color' }}</span>
                  </button>

                  <span v-if="team.leaderName" class="d-inline-flex align-items-center gap-1">
                    <i class="pi pi-star-fill text-warning" style="font-size: 0.72rem;" aria-hidden="true"></i>
                    <span class="text-body fw-medium">{{ team.leaderName }}</span>
                  </span>

                  <span v-if="team.email" class="font-monospace text-truncate" style="font-size: 0.74rem; max-width: 190px;">
                    <i class="pi pi-envelope me-1" style="font-size: 0.7rem;" aria-hidden="true"></i>{{ team.email }}
                  </span>
                </div>

                <!-- Members Roster Chips -->
                <div class="mt-auto pt-2 border-top d-flex flex-column gap-1.5">
                  <div class="d-flex align-items-center justify-content-between small">
                    <span class="fw-semibold text-secondary">
                      Members ({{ team.members ? team.members.length : team.memberCount }})
                    </span>
                    <button
                      v-if="canEditTeam"
                      type="button"
                      class="btn btn-sm btn-link p-0 text-decoration-none small"
                      @click="openEdit(team)"
                    >
                      Manage Roster
                    </button>
                  </div>

                  <div v-if="!team.members || team.members.length === 0" class="small text-secondary fst-italic">
                    No members assigned yet
                  </div>

                  <div v-else class="d-flex flex-wrap gap-1">
                    <span
                      v-for="m in team.members.slice(0, 6)"
                      :key="`${team.id}-${m.userId}`"
                      class="badge rounded-pill bg-body-tertiary text-body border d-inline-flex align-items-center gap-1 fw-normal"
                      style="font-size: 0.7rem;"
                      v-tooltip.top="memberTooltip(m)"
                    >
                      <span>{{ m.fullName }}</span>
                      <span
                        v-if="m.roleInTeam && m.roleInTeam !== 'MEMBER'"
                        class="badge rounded-pill border"
                        :class="roleBadgeClass(m.roleInTeam)"
                        style="font-size: 0.6rem;"
                      >
                        {{ m.roleInTeam }}
                      </span>
                    </span>
                    <span
                      v-if="team.members.length > 6"
                      class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary"
                      style="font-size: 0.7rem;"
                    >
                      +{{ team.members.length - 6 }} more
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Inline Color Popover -->
    <Popover ref="colorPopover" @hide="colorTarget = null">
      <div v-if="colorTarget" class="d-flex flex-column gap-2" style="width: 310px;">
        <div class="fw-semibold small">Color for {{ colorTarget.name }}</div>
        <StatusColorField
          v-model="colorDraft"
          :show-typography="false"
          input-id="team-inline-color"
          :preview-label="colorTarget.name"
        />
        <div class="d-flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" text size="small" @click="colorPopover?.hide()" />
          <Button
            type="button"
            label="Save"
            size="small"
            :disabled="Boolean(validateStatusColor(colorDraft)) || colorDraft === (colorTarget.color || '')"
            @click="saveInlineColor"
          />
        </div>
      </div>
    </Popover>

    <!-- Create / Edit Team Dialog -->
    <TeamEditorDialog
      v-model:visible="editorVisible"
      :team="editingTeam"
      :default-type="selectedType || 'FIELD_TECH'"
    />

    <!-- Workload & My Work Drawer -->
    <DispatchWorkloadDrawer v-model:open="workloadOpen" />

    <!-- Audit History Drawer for Teams -->
    <AuditHistoryDrawer
      v-model:open="auditDrawer.open"
      entity="Teams"
      :record-id="auditDrawer.recordId"
      :record-key="auditDrawer.recordKey"
      :title="auditDrawer.title"
      @close="auditDrawer.open = false"
    />
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: Teams Management screen grouped by department with roster editor and audit history
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Popover from 'primevue/popover'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import TeamEditorDialog from '../components/TeamEditorDialog.vue'
import StatusColorField from '../components/StatusColorField.vue'
import AuditHistoryDrawer from '../components/AuditHistoryDrawer.vue'
import DispatchWorkloadDrawer from '../components/DispatchWorkloadDrawer.vue'
import { useTeamsStore } from '../stores/teams'
import { usePermissions } from '../composables/usePermissions'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'
import {
  TEAM_ROLE_META,
  TEAM_TYPE_PRESETS,
  formatTeamTypeLabel,
  normalizeTeamType,
  parseTeamsApiError
} from '../services/teams'
import {
  buildStatusBadgeStyle,
  getStatusSwatchColor,
  hasCustomStatusBackground,
  validateStatusColor
} from '../utils/statusColor'

const toast = useToast()
const teamsStore = useTeamsStore()
const menuTableSettingsStore = useMenuTableSettingsStore()
const { isApiDown } = usePermissions()
const readOnly = computed(() => Boolean(isApiDown.value))
const teamsCrudPerms = computed(() =>
  menuTableSettingsStore.getCrudPermissions({ endpoint: 'Teams', routePath: '/teams' })
)
const canAddTeam = computed(() => !readOnly.value && teamsCrudPerms.value.canAdd)
const canEditTeam = computed(() => !readOnly.value && teamsCrudPerms.value.canEdit)

const search = ref('')
const selectedType = ref('')
const activeFilter = ref('all')
const activeFilterOptions = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Inactive', value: 'inactive' }
]

const editorVisible = ref(false)
const editingTeam = ref(null)
const workloadOpen = ref(false)

const auditDrawer = ref({
  open: false,
  recordId: '',
  recordKey: '',
  title: ''
})

const pendingIds = ref(new Set())
const keyOf = (t) => String(t?.id ?? t?.code ?? '')
const isPending = (t) => pendingIds.value.has(keyOf(t))
const setPending = (t, on) => {
  const next = new Set(pendingIds.value)
  if (on) next.add(keyOf(t))
  else next.delete(keyOf(t))
  pendingIds.value = next
}

const departmentTabs = computed(() => {
  const counts = new Map()
  for (const t of teamsStore.teams) {
    const type = normalizeTeamType(t.teamType)
    if (type) counts.set(type, (counts.get(type) || 0) + 1)
  }

  const tabs = [{ value: '', label: 'All', icon: 'pi-list', count: teamsStore.teams.length }]
  const seen = new Set()

  for (const p of TEAM_TYPE_PRESETS) {
    const count = counts.get(p.value) || 0
    seen.add(p.value)
    if (count > 0 || p.value === 'FIELD_TECH' || p.value === 'DISPATCH' || p.value === 'SUPPORT' || p.value === 'NOC' || p.value === 'BILLING') {
      tabs.push({ value: p.value, label: p.label, icon: p.icon, count })
    }
  }

  for (const [type, count] of counts.entries()) {
    if (!seen.has(type)) {
      tabs.push({ value: type, label: formatTeamTypeLabel(type), icon: 'pi-users', count })
    }
  }
  return tabs
})

const filteredTeams = computed(() => {
  const q = search.value.trim().toLowerCase()
  return teamsStore.teams.filter(t => {
    if (selectedType.value && normalizeTeamType(t.teamType) !== selectedType.value) return false
    if (activeFilter.value === 'active' && t.isActive === false) return false
    if (activeFilter.value === 'inactive' && t.isActive !== false) return false
    if (!q) return true
    const membersText = (t.members || []).map(m => `${m.fullName} ${m.email || ''}`).join(' ')
    return [t.name, t.code, t.teamType, t.description, t.email, t.leaderName, membersText]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const groupedTeams = computed(() => {
  const groups = new Map()
  for (const t of filteredTeams.value) {
    const type = normalizeTeamType(t.teamType) || 'GENERAL'
    if (!groups.has(type)) groups.set(type, { type, items: [], activeCount: 0, inactiveCount: 0 })
    const g = groups.get(type)
    g.items.push(t)
    if (t.isActive === false) g.inactiveCount += 1
    else g.activeCount += 1
  }
  return [...groups.values()]
    .map(g => ({ ...g, items: g.items.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => a.type.localeCompare(b.type))
})

const iconForType = (type) => TEAM_TYPE_PRESETS.find(p => p.value === normalizeTeamType(type))?.icon || 'pi-users'
const swatch = (color) => getStatusSwatchColor(color)
const teamBadgeStyle = (color) => buildStatusBadgeStyle(color)
const roleBadgeClass = (role) => TEAM_ROLE_META[role]?.badgeClass || 'bg-secondary bg-opacity-10 text-secondary'
const memberTooltip = (m) => [m.fullName, m.email, m.accessLevelName, m.roleInTeam].filter(Boolean).join(' · ')

const reloadAll = async () => {
  await Promise.all([teamsStore.loadTeams({ force: true }), teamsStore.loadAssignmentOptions({ force: true })])
}

const openCreate = () => {
  // Gene - Dec, 15, 2026: enforce add/edit permissions inside team modal and quick-action handlers
  if (readOnly.value || !canAddTeam.value) return
  editingTeam.value = null
  editorVisible.value = true
}

const openEdit = (team) => {
  if (readOnly.value || !canEditTeam.value) return
  editingTeam.value = team
  editorVisible.value = true
}

const openAuditHistory = (team) => {
  auditDrawer.value = {
    open: true,
    recordId: String(team.id ?? team.code),
    recordKey: String(team.code || ''),
    title: `Team: ${team.name}`
  }
}

const openWorkloadDrawer = () => {
  workloadOpen.value = true
}

const onToggleActive = async (team, nextValue) => {
  // if (readOnly.value || isPending(team)) return
  // Gene - Dec, 15, 2026: require canEditTeam before toggling team active state
  if (readOnly.value || !canEditTeam.value || isPending(team)) return
  setPending(team, true)
  try {
    await teamsStore.toggleTeamActive(team, Boolean(nextValue))
    toast.add({
      severity: 'success',
      summary: nextValue ? 'Team activated' : 'Team deactivated',
      detail: team.name,
      life: 2500
    })
  } catch (err) {
    toast.add({ severity: 'error', summary: `Couldn't update ${team.name}`, detail: parseTeamsApiError(err).message, life: 5000 })
  } finally {
    setPending(team, false)
  }
}

const colorPopover = ref(null)
const colorTarget = ref(null)
const colorDraft = ref('')

const openColorPopover = (event, team) => {
  // if (readOnly.value) return
  // Gene - Dec, 15, 2026: require canEditTeam before opening or saving team color
  if (readOnly.value || !canEditTeam.value) return
  colorTarget.value = team
  colorDraft.value = team.color || ''
  colorPopover.value?.show(event)
}

const saveInlineColor = async () => {
  if (readOnly.value || !canEditTeam.value) return
  const team = colorTarget.value
  if (!team) return
  const draft = String(colorDraft.value || '').trim()
  colorPopover.value?.hide()
  setPending(team, true)
  try {
    await teamsStore.setTeamColor(team, draft)
    toast.add({ severity: 'success', summary: draft ? 'Team color saved' : 'Team color cleared', detail: team.name, life: 2500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: `Couldn't save color for ${team.name}`, detail: parseTeamsApiError(err).message, life: 5000 })
  } finally {
    setPending(team, false)
  }
}

onMounted(() => {
  if (!teamsStore.isLoadedTeams && !teamsStore.isLoadingTeams) teamsStore.loadTeams()
  if (!teamsStore.isLoadedOptions && !teamsStore.isLoadingOptions) teamsStore.loadAssignmentOptions()
})
</script>

<style scoped>
.sfa-status-dot {
  display: inline-block;
  width: 0.9rem;
  height: 0.9rem;
  border-radius: 50%;
  flex-shrink: 0;
}

.sfa-status-dot-empty {
  background: repeating-linear-gradient(45deg, var(--bs-tertiary-bg), var(--bs-tertiary-bg) 3px, var(--bs-border-color) 3px, var(--bs-border-color) 5px);
}
</style>
