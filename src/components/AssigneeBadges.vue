<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    class="sfa-assignee-badges d-inline-flex flex-wrap align-items-center gap-1"
    :class="{
      'btn btn-link p-0 border-0 text-decoration-none text-start sfa-assignee-trigger': clickable
    }"
    v-tooltip.top="clickable ? triggerTooltip : undefined"
    :aria-label="clickable ? triggerAriaLabel : undefined"
    @click="clickable ? emit('click', $event) : undefined"
  >
    <template v-if="chips.length > 0">
      <span
        v-for="chip in chips"
        :key="chip.key"
        class="badge rounded-pill sfa-status-badge border d-inline-flex align-items-center gap-1"
        :class="[chip.badgeClass, compact ? 'sfa-status-badge-sm' : '']"
        :style="chip.style || undefined"
        v-tooltip.top="!clickable && chip.tooltip ? chip.tooltip : undefined"
      >
        <i :class="['pi', chip.icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
        <span>{{ chip.label }}</span>
        <i v-if="chip.isPrimary && chips.length > 1" class="pi pi-star-fill" style="font-size: 0.6rem;" aria-hidden="true"></i>
      </span>
    </template>
    <span v-else-if="clickable" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25 sfa-status-badge sfa-status-badge-sm">
      <i class="pi pi-user-plus me-1" style="font-size: 0.66rem;" aria-hidden="true"></i>
      <span>Unassigned</span>
    </span>
    <span v-else class="text-muted small">Unassigned</span>
    <i v-if="clickable && chips.length > 0" class="pi pi-pencil text-secondary ms-0.5 sfa-assignee-edit-icon" style="font-size: 0.66rem;" aria-hidden="true"></i>
  </component>
</template>

<script setup>
// Gene - Dec, 13, 2026: display assigned Teams, Users, multi-assignees, or legacy email fallback on JO/SO
import { computed } from 'vue'
import { useTeamsStore } from '../stores/teams'
import { buildStatusBadgeStyle, hasCustomStatusBackground } from '../utils/statusColor'
import { formatTeamTypeLabel } from '../services/teams'

const props = defineProps({
  entityType: { type: String, default: 'JOB_ORDER' },
  row: { type: Object, default: null },
  assignees: { type: Array, default: null },
  clickable: { type: Boolean, default: false },
  compact: { type: Boolean, default: false }
})

const emit = defineEmits(['click'])

const teamsStore = useTeamsStore()

const teamBadgeClass = (color) =>
  hasCustomStatusBackground(color)
    ? 'sfa-status-badge-custom'
    : 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25'

const formatMemberTooltip = (name, members = [], fallbackEmail = '') => {
  const names = (Array.isArray(members) ? members : [])
    .map(m => m?.fullName || m?.email)
    .filter(Boolean)
  if (names.length > 0) {
    return `${name}: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ` +${names.length - 6} more` : ''}`
  }
  return fallbackEmail ? `${name} (${fallbackEmail})` : name
}

const buildChipFromAssignee = (a, idx) => {
  if (a.assigneeType === 'TEAM') {
    const color = a.color || teamsStore.teamsById.get(Number(a.teamId))?.color || null
    const members = a.teamMembers || teamsStore.teamsById.get(Number(a.teamId))?.members || []
    const label = a.displayName || a.teamCode || `Team #${a.teamId}`
    const typeLabel = a.teamType ? formatTeamTypeLabel(a.teamType) : ''
    return {
      key: `T-${a.teamId || idx}`,
      icon: 'pi-users',
      label,
      isPrimary: Boolean(a.isPrimary),
      badgeClass: teamBadgeClass(color),
      style: buildStatusBadgeStyle(color),
      tooltip: formatMemberTooltip(typeLabel ? `${label} (${typeLabel})` : label, members, a.email || '')
    }
  }
  return {
    key: `U-${a.userId || idx}`,
    icon: 'pi-user',
    label: a.displayName || a.email || `User #${a.userId}`,
    isPrimary: Boolean(a.isPrimary),
    badgeClass: 'bg-info bg-opacity-10 text-info border-info border-opacity-25',
    style: null,
    tooltip: a.email || ''
  }
}

const resolved = computed(() => {
  if (Array.isArray(props.assignees) && props.assignees.length > 0) {
    return { kind: 'ASSIGNMENTS', assignees: props.assignees }
  }
  return teamsStore.resolveRowAssignment(props.entityType, props.row)
})

const chips = computed(() => {
  const res = resolved.value
  if (!res) return []
  if (res.kind === 'ASSIGNMENTS') {
    return (res.assignees || []).map((a, idx) => buildChipFromAssignee(a, idx))
  }
  if (res.kind === 'TEAM') {
    return [{
      key: `PT-${res.team?.id || res.label}`,
      icon: 'pi-users',
      label: res.label,
      isPrimary: true,
      badgeClass: teamBadgeClass(res.color),
      style: buildStatusBadgeStyle(res.color),
      tooltip: formatMemberTooltip(res.label, res.team?.members, res.sublabel || '')
    }]
  }
  if (res.kind === 'USER') {
    const teamNames = (res.teams || []).map(t => t.name).filter(Boolean).join(', ')
    return [{
      key: `PU-${res.user?.id || res.email}`,
      icon: 'pi-user',
      label: res.label,
      isPrimary: true,
      badgeClass: 'bg-info bg-opacity-10 text-info border-info border-opacity-25',
      style: null,
      tooltip: teamNames ? `${res.email} (${teamNames})` : res.email
    }]
  }
  if (res.kind === 'LEGACY_EMAIL') {
    return [{
      key: `LE-${res.email}`,
      icon: 'pi-envelope',
      label: res.label,
      isPrimary: false,
      badgeClass: 'bg-secondary bg-opacity-10 text-body border-secondary border-opacity-25',
      style: null,
      tooltip: 'Legacy email assignment'
    }]
  }
  return []
})

const triggerTooltip = computed(() => {
  if (!chips.value.length) return 'Assign a team or user'
  const summary = chips.value.map(c => c.tooltip || c.label).filter(Boolean).join(' · ')
  return `Click to change assignment (${summary})`
})

const triggerAriaLabel = computed(() =>
  chips.value.length ? `Change assignment (${chips.value.map(c => c.label).join(', ')})` : 'Assign team or user'
)
</script>

<style scoped>
.sfa-assignee-trigger {
  max-width: 100%;
  cursor: pointer;
}

.sfa-assignee-trigger .sfa-assignee-edit-icon {
  opacity: 0.45;
  transition: opacity 0.15s ease;
}

.sfa-assignee-trigger:hover .sfa-assignee-edit-icon {
  opacity: 1;
}
</style>
