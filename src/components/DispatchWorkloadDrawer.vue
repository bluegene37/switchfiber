<template>
  <Drawer
    :visible="open"
    position="right"
    header="Dispatch Workload & My Work"
    :style="{ width: '96vw', maxWidth: '680px' }"
    @update:visible="emit('update:open', $event)"
  >
    <div class="d-flex flex-column gap-3">
      <!-- Tabs + Refresh -->
      <div class="d-flex align-items-center justify-content-between gap-2 pb-2 border-bottom">
        <div class="btn-group btn-group-sm" role="group" aria-label="Workload view mode">
          <button
            type="button"
            class="btn"
            :class="activeTab === 'workload' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="activeTab = 'workload'"
          >
            <i class="pi pi-chart-bar me-1" aria-hidden="true"></i>
            Workload Summary
          </button>
          <button
            type="button"
            class="btn"
            :class="activeTab === 'my-work' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="activeTab = 'my-work'"
          >
            <i class="pi pi-briefcase me-1" aria-hidden="true"></i>
            Assigned Work Queue
          </button>
        </div>

        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="activeTab === 'workload' ? teamsStore.isLoadingWorkload : loadingMyWork"
          v-tooltip.top="'Refresh'"
          aria-label="Refresh workload"
          @click="refreshCurrentTab"
        />
      </div>

      <!-- Tab 1: Dispatch Workload -->
      <template v-if="activeTab === 'workload'">
        <div v-if="teamsStore.workloadError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ teamsStore.workloadError }}
        </div>

        <div v-if="teamsStore.isLoadingWorkload && !teamsStore.isLoadedWorkload" class="py-4 text-center small text-secondary">
          <i class="pi pi-spin pi-spinner me-2"></i>Loading workload counts...
        </div>

        <template v-else>
          <div>
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="small fw-bold text-uppercase text-secondary">Active Work by Team</span>
              <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">{{ teamsStore.workload.byTeam.length }}</span>
            </div>
            <div class="border rounded-3 overflow-hidden bg-body">
              <div v-if="teamsStore.workload.byTeam.length === 0" class="p-3 text-center small text-secondary">
                No team workload data yet.
              </div>
              <button
                v-for="row in teamsStore.workload.byTeam"
                :key="`wt-${row.id}`"
                type="button"
                class="w-100 text-start btn btn-link text-decoration-none px-3 py-2 border-0 border-bottom rounded-0 d-flex align-items-center justify-content-between gap-2 sfa-workload-row"
                @click="onPickTeam(row)"
              >
                <div class="d-flex align-items-center gap-2 min-w-0">
                  <span class="rounded-circle border flex-shrink-0" :style="swatchStyle(row.color)" aria-hidden="true"></span>
                  <div class="min-w-0">
                    <div class="small fw-semibold text-body text-truncate">{{ row.name }}</div>
                    <div v-if="row.email" class="font-monospace text-secondary text-truncate" style="font-size: 0.72rem;">{{ row.email }}</div>
                  </div>
                </div>
                <div class="d-flex align-items-center gap-1.5 flex-shrink-0">
                  <span class="badge bg-info bg-opacity-10 text-info" style="font-size: 0.7rem;">JO {{ row.activeJobOrders }}</span>
                  <span class="badge bg-warning bg-opacity-15 text-warning-emphasis" style="font-size: 0.7rem;">SO {{ row.activeServiceOrders }}</span>
                  <span class="badge bg-primary bg-opacity-10 text-primary fw-bold" style="font-size: 0.72rem;">{{ row.totalActive }}</span>
                </div>
              </button>
            </div>
          </div>

          <div>
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span class="small fw-bold text-uppercase text-secondary">Active Work by User</span>
              <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">{{ teamsStore.workload.byUser.length }}</span>
            </div>
            <div class="border rounded-3 overflow-hidden bg-body">
              <div v-if="teamsStore.workload.byUser.length === 0" class="p-3 text-center small text-secondary">
                No individual user workload data yet.
              </div>
              <button
                v-for="row in teamsStore.workload.byUser"
                :key="`wu-${row.id}-${row.email}`"
                type="button"
                class="w-100 text-start btn btn-link text-decoration-none px-3 py-2 border-0 border-bottom rounded-0 d-flex align-items-center justify-content-between gap-2 sfa-workload-row"
                @click="onPickUser(row)"
              >
                <div class="d-flex align-items-center gap-2 min-w-0">
                  <i class="pi pi-user text-info flex-shrink-0" aria-hidden="true"></i>
                  <div class="min-w-0">
                    <div class="small fw-semibold text-body text-truncate">{{ row.name }}</div>
                    <div v-if="row.email" class="font-monospace text-secondary text-truncate" style="font-size: 0.72rem;">{{ row.email }}</div>
                  </div>
                </div>
                <div class="d-flex align-items-center gap-1.5 flex-shrink-0">
                  <span class="badge bg-info bg-opacity-10 text-info" style="font-size: 0.7rem;">JO {{ row.activeJobOrders }}</span>
                  <span class="badge bg-warning bg-opacity-15 text-warning-emphasis" style="font-size: 0.7rem;">SO {{ row.activeServiceOrders }}</span>
                  <span class="badge bg-primary bg-opacity-10 text-primary fw-bold" style="font-size: 0.72rem;">{{ row.totalActive }}</span>
                </div>
              </button>
            </div>
          </div>
        </template>
      </template>

      <!-- Tab 2: My Assigned Work -->
      <template v-else>
        <div class="d-flex flex-wrap align-items-center gap-2 p-2.5 rounded-3 border bg-body-tertiary">
          <Select
            v-model="myWorkUserId"
            :options="userPickerOptions"
            option-label="label"
            option-value="value"
            filter
            placeholder="Select user"
            class="flex-grow-1 p-inputtext-sm"
            style="min-width: 190px;"
            @update:model-value="loadMyWork"
          />

          <div class="btn-group btn-group-sm" role="group" aria-label="Filter by work order type">
            <button
              v-for="opt in entityFilterOptions"
              :key="opt.value"
              type="button"
              class="btn"
              :class="myWorkEntityType === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
              @click="setMyWorkEntity(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>

          <div class="d-flex align-items-center gap-1.5">
            <ToggleSwitch v-model="onlyOpen" input-id="my-work-open-only" @update:model-value="loadMyWork" />
            <label for="my-work-open-only" class="small mb-0">Open only</label>
          </div>
        </div>

        <div v-if="myWorkError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ myWorkError }}
        </div>

        <div v-if="loadingMyWork" class="py-4 text-center small text-secondary">
          <i class="pi pi-spin pi-spinner me-2"></i>Loading assigned work...
        </div>

        <div v-else-if="myWorkItems.length === 0" class="p-4 text-center small text-secondary border rounded-3 bg-body">
          No assigned work items found for this filter.
        </div>

        <div v-else class="d-flex flex-column gap-2">
          <button
            v-for="item in myWorkItems"
            :key="`${item.entityType}-${item.entityId}`"
            type="button"
            class="w-100 text-start btn btn-link text-decoration-none p-2.5 border rounded-3 bg-body d-flex flex-column gap-1 sfa-workload-card"
            @click="openWorkItem(item)"
          >
            <div class="d-flex align-items-center justify-content-between gap-2">
              <div class="d-flex align-items-center gap-1.5 min-w-0">
                <span
                  class="badge rounded-pill"
                  :class="item.entityType === 'JOB_ORDER' ? 'bg-info bg-opacity-10 text-info' : 'bg-warning bg-opacity-15 text-warning-emphasis'"
                  style="font-size: 0.68rem;"
                >
                  {{ item.entityType === 'JOB_ORDER' ? 'JO' : 'SO' }} #{{ item.entityId }}
                </span>
                <span class="fw-semibold small text-body text-truncate">{{ item.customerName || item.referenceKey || 'Subscriber' }}</span>
              </div>
              <StatusBadge
                v-if="item.status"
                :type="item.entityType === 'JOB_ORDER' ? 'JOB_ORDER' : 'SO_VISIT'"
                :value="item.status"
                size="sm"
              />
            </div>

            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small text-secondary" style="font-size: 0.74rem;">
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span v-if="item.referenceKey" class="font-monospace">{{ item.referenceKey }}</span>
                <span class="badge bg-secondary bg-opacity-10 text-secondary">{{ formatSourceLabel(item.assignmentSource) }}</span>
                <span v-if="item.assignedTeamName" class="badge bg-primary bg-opacity-10 text-primary">
                  {{ item.assignedTeamName }}
                </span>
              </div>
              <span v-if="item.modifiedDate || item.createdDate">
                {{ formatRelativeTime(item.modifiedDate || item.createdDate, { assumeUtc: false }) }}
              </span>
            </div>
          </button>
        </div>
      </template>
    </div>
  </Drawer>
</template>

<script setup>
// Gene - Dec, 13, 2026: slide-over drawer showing /api/v2/Assignments/workload and /my-work
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import StatusBadge from './StatusBadge.vue'
import { useTeamsStore } from '../stores/teams'
import { useAuthStore } from '../stores/auth'
import { AssignmentsV2Service, normalizeMyWorkItemDto, parseTeamsApiError } from '../services/teams'
import { getStatusSwatchColor } from '../utils/statusColor'
import { formatRelativeTime } from '../utils/auditTrail'

const props = defineProps({
  open: { type: Boolean, default: false },
  initialTab: { type: String, default: 'workload' },
  entityScope: { type: String, default: '' }
})

const emit = defineEmits(['update:open', 'select-team', 'select-user', 'open-item'])

const router = useRouter()
const teamsStore = useTeamsStore()
const authStore = useAuthStore()

const activeTab = ref(props.initialTab === 'my-work' ? 'my-work' : 'workload')
const myWorkUserId = ref(null)
const myWorkEntityType = ref(props.entityScope || '')
const onlyOpen = ref(true)
const loadingMyWork = ref(false)
const myWorkError = ref('')
const myWorkItems = ref([])

const entityFilterOptions = [
  { label: 'All', value: '' },
  { label: 'JO', value: 'JOB_ORDER' },
  { label: 'SO', value: 'SERVICE_ORDER' }
]

const userPickerOptions = computed(() =>
  teamsStore.assignmentUsers.map(u => ({
    label: u.email ? `${u.fullName} (${u.email})` : u.fullName,
    value: u.id
  }))
)

const swatchStyle = (color) => ({
  width: '10px',
  height: '10px',
  backgroundColor: getStatusSwatchColor(color) || 'var(--bs-secondary-bg)'
})

const formatSourceLabel = (src) => {
  if (src === 'TEAM') return 'Via Team'
  if (src === 'LEGACY_EMAIL') return 'Legacy Email'
  return 'Direct'
}

const loadMyWork = async () => {
  const uid = Number(myWorkUserId.value || authStore.user?.id || 0)
  if (!uid) {
    myWorkItems.value = []
    return
  }
  loadingMyWork.value = true
  myWorkError.value = ''
  try {
    const res = await AssignmentsV2Service.getMyWork({
      userId: uid,
      ...(myWorkEntityType.value ? { entityType: myWorkEntityType.value } : {}),
      onlyOpen: onlyOpen.value,
      page: 1,
      pageSize: 50
    })
    const items = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
    myWorkItems.value = items.map(normalizeMyWorkItemDto)
  } catch (err) {
    myWorkError.value = parseTeamsApiError(err).message
  } finally {
    loadingMyWork.value = false
  }
}

const setMyWorkEntity = (val) => {
  myWorkEntityType.value = val
  loadMyWork()
}

const refreshCurrentTab = async () => {
  if (activeTab.value === 'workload') {
    await Promise.all([teamsStore.loadWorkload({ force: true }), teamsStore.loadAssignmentOptions()])
  } else {
    await loadMyWork()
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) return
    activeTab.value = props.initialTab === 'my-work' ? 'my-work' : 'workload'
    myWorkEntityType.value = props.entityScope || ''
    if (!myWorkUserId.value && authStore.user?.id) {
      myWorkUserId.value = Number(authStore.user.id)
    }
    await teamsStore.loadAssignmentOptions()
    if (!myWorkUserId.value && teamsStore.assignmentUsers.length > 0) {
      myWorkUserId.value = teamsStore.assignmentUsers[0].id
    }
    refreshCurrentTab()
  }
)

watch(activeTab, () => {
  if (props.open) refreshCurrentTab()
})

const onPickTeam = (row) => {
  emit('select-team', row.id)
  if (props.entityScope) emit('update:open', false)
}

const onPickUser = (row) => {
  if (row.id) {
    emit('select-user', row.id)
    if (props.entityScope) {
      emit('update:open', false)
      return
    }
    myWorkUserId.value = row.id
    activeTab.value = 'my-work'
  }
}

const openWorkItem = (item) => {
  emit('open-item', item)
  emit('update:open', false)
  if (item.entityType === 'JOB_ORDER') {
    router.push({ path: '/job-orders', query: { locateJobOrderId: String(item.entityId) } }).catch(() => {})
  } else {
    router.push({ path: '/service-orders', query: { locateServiceOrderId: String(item.entityId), allDates: '1' } }).catch(() => {})
  }
}
</script>

<style scoped>
.sfa-workload-row:hover {
  background-color: var(--bs-tertiary-bg);
}

.sfa-workload-row:last-child {
  border-bottom: 0 !important;
}

.sfa-workload-card:hover {
  border-color: var(--bs-primary) !important;
}
</style>
