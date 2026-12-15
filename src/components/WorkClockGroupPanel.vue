<template>
  <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3 sfa-tracker-work-clock-panel">
    <!-- Header Bar -->
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-2">
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill p-2">
          <i class="pi pi-stopwatch"></i>
        </span>
        <div>
          <h6 class="fw-bold text-body mb-0">{{ panelTitle }}</h6>
          <div class="small text-secondary" style="font-size: 0.74rem;">
            Grouped by technician / user &bull; Live elapsed &amp; stopped clock sessions
          </div>
        </div>
        <span class="badge rounded-pill" :class="totalRunningCount > 0 ? 'bg-success bg-opacity-15 text-success' : 'bg-secondary bg-opacity-15 text-secondary'">
          {{ totalRunningCount }} Running
        </span>
        <span class="badge bg-info bg-opacity-10 text-info-emphasis rounded-pill">
          {{ totalCompletedCount }} Stopped
        </span>
        <span class="badge bg-body-secondary text-secondary rounded-pill">
          {{ userGroups.length }} Users
        </span>
        <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill font-monospace">
          <!-- Total {{ formatClockDuration(grandTotalSeconds) }} -->
          <!-- Gene - Dec, 15, 2026: use formatClockTimer for HH:MM:SS panel total -->
          Total {{ formatClockTimer(grandTotalSeconds) }}
        </span>
      </div>

      <div class="d-flex align-items-center gap-2 flex-wrap">
        <div class="btn-group btn-group-sm" role="group" aria-label="Clock status filter">
          <button
            type="button"
            class="btn"
            :class="statusFilter === 'ALL' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="statusFilter = 'ALL'"
          >
            All
          </button>
          <button
            type="button"
            class="btn"
            :class="statusFilter === 'RUNNING' ? 'btn-success' : 'btn-outline-secondary'"
            @click="statusFilter = 'RUNNING'"
          >
            Running
          </button>
          <button
            type="button"
            class="btn"
            :class="statusFilter === 'COMPLETED' ? 'btn-info' : 'btn-outline-secondary'"
            @click="statusFilter = 'COMPLETED'"
          >
            Stopped
          </button>
        </div>

        <InputText
          v-model="searchQuery"
          placeholder="Search user or order..."
          class="p-inputtext-sm"
          style="width: 190px;"
        />

        <Button
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="isLoading"
          aria-label="Refresh work clocks"
          v-tooltip.top="'Refresh clocks'"
          @click="loadClocks"
        />

        <Button
          :icon="collapsed ? 'pi pi-chevron-down' : 'pi pi-chevron-up'"
          severity="secondary"
          text
          size="small"
          :aria-label="collapsed ? 'Expand work clocks' : 'Collapse work clocks'"
          @click="collapsed = !collapsed"
        />
      </div>
    </div>

    <!-- Collapsible Content -->
    <template v-if="!collapsed">
      <div
        v-if="endpointUnavailable"
        class="alert alert-light border small text-secondary mb-0 py-2 px-3 rounded-3 d-flex align-items-center gap-2"
      >
        <i class="pi pi-info-circle"></i>
        <span>Work clock v2 endpoint is not available on this backend environment.</span>
      </div>

      <div v-else-if="isLoading && sessions.length === 0" class="py-3 text-center small text-secondary">
        <i class="pi pi-spin pi-spinner me-1"></i> Loading work clock sessions...
      </div>

      <div v-else-if="userGroups.length === 0" class="py-3 text-center small text-secondary bg-body-tertiary rounded-3">
        No work clock sessions found for {{ entityLabel }}.
      </div>

      <div v-else class="d-flex flex-column gap-2">
        <div
          v-for="group in userGroups"
          :key="group.userKey"
          class="border rounded-3 overflow-hidden bg-body-tertiary sfa-tracker-work-clock-user-group"
        >
          <!-- Group Header -->
          <div
            class="px-3 py-2 d-flex align-items-center justify-content-between flex-wrap gap-2 bg-body cursor-pointer"
            role="button"
            tabindex="0"
            @click="toggleGroup(group.userKey)"
            @keydown.enter.prevent="toggleGroup(group.userKey)"
          >
            <div class="d-flex align-items-center gap-2.5 min-w-0">
              <div
                class="rounded-circle bg-primary bg-opacity-10 text-primary fw-bold d-flex align-items-center justify-content-center flex-shrink-0"
                style="width: 30px; height: 30px; font-size: 0.78rem;"
              >
                {{ getUserInitials(group.userFullName) }}
              </div>
              <div class="min-w-0">
                <div class="small fw-bold text-body text-truncate">{{ group.userFullName }}</div>
                <div v-if="group.userEmail" class="text-secondary text-truncate" style="font-size: 0.72rem;">
                  {{ group.userEmail }}
                </div>
              </div>
              <span
                v-if="group.runningCount > 0"
                class="badge bg-success bg-opacity-15 text-success rounded-pill"
              >
                {{ group.runningCount }} Running
              </span>
              <span class="badge bg-secondary bg-opacity-15 text-secondary rounded-pill">
                {{ group.completedCount }} Stopped
              </span>
            </div>

            <div class="d-flex align-items-center gap-2 ms-auto" @click.stop>
              <span class="small fw-bold font-monospace text-primary">
                <!-- {{ formatClockDuration(group.totalSeconds) }} -->
                <!-- Gene - Dec, 15, 2026: use formatClockTimer for HH:MM:SS user total -->
                {{ formatClockTimer(group.totalSeconds) }}
              </span>
              <Button
                :label="isGroupFiltered(group) ? 'Clear Filter' : 'Filter Table'"
                :severity="isGroupFiltered(group) ? 'primary' : 'secondary'"
                :outlined="!isGroupFiltered(group)"
                size="small"
                class="py-1 px-2"
                style="font-size: 0.72rem;"
                @click="emitSelectUser(group)"
              />
              <i
                class="pi text-secondary small cursor-pointer"
                :class="isGroupExpanded(group) ? 'pi-chevron-up' : 'pi-chevron-down'"
                @click="toggleGroup(group.userKey)"
              ></i>
            </div>
          </div>

          <!-- Group Sessions Table -->
          <div v-if="isGroupExpanded(group)" class="table-responsive border-top bg-body">
            <table class="table table-sm align-middle mb-0 small">
              <thead class="table-light">
                <tr>
                  <th>Order</th>
                  <th>Customer / Status</th>
                  <th>Clock</th>
                  <th>Started</th>
                  <th>Stopped</th>
                  <th>Elapsed</th>
                  <th>Notes / Reason</th>
                  <th v-if="canStopClock" class="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="session in group.sessions" :key="session.sessionUid || session.id">
                  <td>
                    <span class="fw-semibold text-body">#{{ session.entityId }}</span>
                    <div v-if="session.orderReference" class="text-secondary font-monospace" style="font-size: 0.7rem;">
                      {{ session.orderReference }}
                    </div>
                  </td>
                  <td>
                    <div class="text-body">{{ session.customerName || '—' }}</div>
                    <div v-if="session.orderStatus" class="text-secondary" style="font-size: 0.7rem;">
                      {{ session.orderStatus }}
                    </div>
                  </td>
                  <td>
                    <span class="badge rounded-pill" :class="clockStatusBadgeClass(session.status)">
                      {{ session.status === 'COMPLETED' ? 'STOPPED' : session.status }}
                    </span>
                  </td>
                  <td class="text-nowrap">{{ formatClockTimestamp(session.startedAtUtc) }}</td>
                  <td class="text-nowrap">
                    {{ session.status === 'RUNNING' ? 'Running...' : formatClockTimestamp(session.stoppedAtUtc) }}
                  </td>
                  <td class="font-monospace fw-semibold text-nowrap">
                    <!-- {{ formatClockDuration(computeLiveElapsedSeconds(session, nowMs)) }} -->
                    <!-- Gene - Dec, 15, 2026: use formatClockTimer for HH:MM:SS session elapsed -->
                    {{ formatClockTimer(computeLiveElapsedSeconds(session, nowMs)) }}
                  </td>
                  <td>
                    <span class="text-secondary">
                      {{ session.stopNotes || session.pauseReason || session.startNotes || '—' }}
                    </span>
                  </td>
                  <td v-if="canStopClock" class="text-end text-nowrap">
                    <Button
                      v-if="session.status === 'RUNNING'"
                      label="Stop Clock"
                      icon="pi pi-stop-circle"
                      severity="danger"
                      size="small"
                      outlined
                      :loading="stoppingSessionId === session.id"
                      @click="handleStopClock(session)"
                    />
                    <span v-else class="text-secondary">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import { WorkClockService } from '../services/workClocks'
// Gene - Dec, 15, 2026: use formatClockTimer for HH:MM:SS display while keeping formatClockDuration imported
import {
  computeLiveElapsedSeconds,
  formatClockTimer,
  formatClockDuration,
  formatClockTimestamp,
  groupWorkClocksByUser,
  mergeWorkClockSessions,
  normalizeWorkClockEntityType
} from '../utils/workClocks'

const props = defineProps({
  entityType: {
    type: String,
    required: true
  },
  canStopClock: {
    type: Boolean,
    default: true
  },
  activeUserEmail: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['select-user', 'clock-stopped'])

const toast = useToast()
const normalizedEntity = computed(() => normalizeWorkClockEntityType(props.entityType))
const entityLabel = computed(() => (normalizedEntity.value === 'JOB_ORDER' ? 'Job Orders' : 'Service Orders'))
const panelTitle = computed(() =>
  normalizedEntity.value === 'JOB_ORDER' ? 'Job Order Stop Clocks' : 'Service Order Stop Clocks'
)

const sessions = ref([])
const isLoading = ref(false)
const endpointUnavailable = ref(false)
const stoppingSessionId = ref(null)
const statusFilter = ref('ALL')
const searchQuery = ref('')
const collapsed = ref(false)
const expandedGroups = ref({})
const nowMs = ref(Date.now())

let tickTimer = null

const hasRunningSessions = computed(() =>
  sessions.value.some((s) => String(s?.status || '').toUpperCase() === 'RUNNING')
)

const syncTicker = () => {
  if (hasRunningSessions.value && !tickTimer) {
    nowMs.value = Date.now()
    tickTimer = setInterval(() => {
      nowMs.value = Date.now()
    }, 1000)
  } else if (!hasRunningSessions.value && tickTimer) {
    clearInterval(tickTimer)
    tickTimer = null
  }
}

watch(hasRunningSessions, syncTicker, { immediate: true })

const userGroups = computed(() =>
  groupWorkClocksByUser(sessions.value, {
    nowMs: nowMs.value,
    statusFilter: statusFilter.value,
    search: searchQuery.value
  })
)

const totalRunningCount = computed(() =>
  sessions.value.filter((s) => String(s?.status || '').toUpperCase() === 'RUNNING').length
)

const totalCompletedCount = computed(() =>
  sessions.value.filter((s) => String(s?.status || '').toUpperCase() === 'COMPLETED').length
)

const grandTotalSeconds = computed(() =>
  userGroups.value.reduce((acc, g) => acc + Number(g.totalSeconds || 0), 0)
)

const isGroupExpanded = (group) => {
  if (Object.prototype.hasOwnProperty.call(expandedGroups.value, group.userKey)) {
    return Boolean(expandedGroups.value[group.userKey])
  }
  return group.runningCount > 0 || userGroups.value.length <= 2
}

const toggleGroup = (userKey) => {
  const currentGroup = userGroups.value.find((g) => g.userKey === userKey)
  const current = Object.prototype.hasOwnProperty.call(expandedGroups.value, userKey)
    ? Boolean(expandedGroups.value[userKey])
    : Boolean(currentGroup && (currentGroup.runningCount > 0 || userGroups.value.length <= 2))
  expandedGroups.value = {
    ...expandedGroups.value,
    [userKey]: !current
  }
}

const isGroupFiltered = (group) => {
  const active = String(props.activeUserEmail || '').trim().toLowerCase()
  const email = String(group.userEmail || '').trim().toLowerCase()
  return Boolean(active && email && active === email)
}

const emitSelectUser = (group) => {
  emit('select-user', {
    userId: group.userId,
    userEmail: group.userEmail,
    userFullName: group.userFullName
  })
}

const getUserInitials = (name) => {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'U'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const clockStatusBadgeClass = (status) => {
  const st = String(status || '').toUpperCase()
  if (st === 'RUNNING') return 'bg-success bg-opacity-15 text-success'
  if (st === 'CANCELLED') return 'bg-danger bg-opacity-15 text-danger'
  return 'bg-info bg-opacity-15 text-info-emphasis'
}

const unwrapItems = (res) => {
  if (Array.isArray(res)) return res
  if (res && Array.isArray(res.items)) return res.items
  return []
}

const loadClocks = async () => {
  isLoading.value = true
  endpointUnavailable.value = false
  try {
    const [activeRes, historyRes] = await Promise.allSettled([
      WorkClockService.getActive({ entityType: normalizedEntity.value }),
      WorkClockService.getHistory({ entityType: normalizedEntity.value, pageSize: 200, fresh: true })
    ])

    const both404 =
      activeRes.status === 'rejected' &&
      historyRes.status === 'rejected' &&
      activeRes.reason?.response?.status === 404 &&
      historyRes.reason?.response?.status === 404

    if (both404) {
      endpointUnavailable.value = true
      sessions.value = []
      return
    }

    const activeItems = activeRes.status === 'fulfilled' ? unwrapItems(activeRes.value) : []
    const historyItems = historyRes.status === 'fulfilled' ? unwrapItems(historyRes.value) : []
    sessions.value = mergeWorkClockSessions(activeItems, historyItems)
    nowMs.value = Date.now()
    syncTicker()
  } finally {
    isLoading.value = false
  }
}

const handleStopClock = async (session) => {
  if (!session?.id || !props.canStopClock) return
  stoppingSessionId.value = session.id
  try {
    const updated = await WorkClockService.stopClockById(session.id, {
      stopNotes: 'Stopped from admin portal'
    })
    toast.add({
      severity: 'success',
      summary: 'Clock Stopped',
      detail: `Stopped clock for #${session.entityId} (${session.userFullName || session.userEmail || 'User'}).`,
      life: 3000
    })
    await loadClocks()
    emit('clock-stopped', updated || session)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('work-clock-updated', { detail: { entityType: normalizedEntity.value } }))
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Stop Clock Failed',
      detail: err?.response?.data?.error || err?.message || 'Unable to stop work clock session.',
      life: 4000
    })
  } finally {
    stoppingSessionId.value = null
  }
}

const onExternalClockEvent = () => {
  loadClocks()
}

onMounted(() => {
  loadClocks()
  if (typeof window !== 'undefined') {
    window.addEventListener('work-clock-updated', onExternalClockEvent)
  }
})

onUnmounted(() => {
  if (tickTimer) {
    clearInterval(tickTimer)
    tickTimer = null
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('work-clock-updated', onExternalClockEvent)
  }
})

defineExpose({
  loadClocks
})
</script>
