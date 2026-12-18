<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-service-order-list">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-service-order-list-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">{{ pageTitle }}</h1>
        <p class="small text-secondary mt-1 mb-0">{{ pageDescription }}</p>
      </div>
    </div>

    <!-- Gene - Dec, 13, 2026: /v2/ServiceOrders/summary KPI strip -->
    <div class="row g-3 sfa-tracker-service-orders-summary">
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Total Service Orders</span>
            <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-2 py-1">
              <i class="pi pi-wrench"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-body mt-2">
            <span v-if="isLoadingSummary" class="skeleton-box rounded-2 d-inline-block" style="width: 72px; height: 24px;"></span>
            <span v-else>{{ summaryMetrics.total }}</span>
          </div>
          <div class="text-xs text-secondary mt-1">{{ summaryMetrics.topConcernText }}</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">For Visit</span>
            <span class="badge bg-warning bg-opacity-15 text-warning-emphasis rounded-pill px-2 py-1">
              <i class="pi pi-clock"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-warning-emphasis mt-2">
            <span v-if="isLoadingSummary" class="skeleton-box rounded-2 d-inline-block" style="width: 72px; height: 24px;"></span>
            <span v-else>{{ summaryMetrics.forVisit }}</span>
          </div>
          <div class="text-xs text-secondary mt-1">{{ summaryMetrics.unassigned }} unassigned visits</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Completed Visits</span>
            <span class="badge bg-success bg-opacity-10 text-success rounded-pill px-2 py-1">
              <i class="pi pi-check-circle"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-success mt-2">
            <span v-if="isLoadingSummary" class="skeleton-box rounded-2 d-inline-block" style="width: 72px; height: 24px;"></span>
            <span v-else>{{ summaryMetrics.done }}</span>
          </div>
          <div class="text-xs text-secondary mt-1">{{ summaryMetrics.inProgress }} in progress</div>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Reschedule &amp; Failed</span>
            <span class="badge bg-danger bg-opacity-10 text-danger rounded-pill px-2 py-1">
              <i class="pi pi-exclamation-triangle"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-danger mt-2">
            <span v-if="isLoadingSummary" class="skeleton-box rounded-2 d-inline-block" style="width: 72px; height: 24px;"></span>
            <span v-else>{{ summaryMetrics.attentionTotal }}</span>
          </div>
          <div class="text-xs text-secondary mt-1">{{ summaryMetrics.attentionBreakdown }}</div>
        </div>
      </div>
    </div>

    <!-- Gene - Dec, 15, 2026: hide top Stop Clocks panel on Service Orders since Stop Clock has its own menu and row icon -->
    <!--
    <WorkClockGroupPanel
      entity-type="SERVICE_ORDER"
      :can-stop-clock="canEditServiceOrder"
      :active-user-email="selectedAssignedEmail || ''"
      @select-user="onWorkClockSelectUser"
      @clock-stopped="apiTableRef?.refreshData?.()"
    />
    -->

    <!-- Main Card Container: Filter Tabs & Data Table -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-service-order-list-card">
      <!-- Unified Filter Controls (Status Tabs on Left | Date Range right after divider) -->
      <div class="d-flex align-items-center justify-content-start flex-wrap gap-3 pb-2 border-bottom sfa-tracker-service-order-list-filters">
        <!-- Left Side: Status Filter Tabs (Shown only on All Service Orders page) -->
        <div v-if="!isDedicatedStatusRoute" class="d-flex align-items-center gap-2 overflow-x-auto filter-tabs-scrollable flex-shrink-0 sfa-tracker-service-order-list-status-tabs">
          <!--
          <button
            v-for="tab in statusTabs"
            :key="tab.id"
            type="button"
            class="btn btn-sm d-inline-flex align-items-center gap-2 rounded-pill px-3 py-1.5 fw-medium text-nowrap status-tab-btn"
            :class="[
              isActiveTab(tab.value)
                ? 'btn-primary shadow-sm text-white'
                : 'btn-light border text-secondary bg-body-tertiary hover-tab'
            ]"
            :style="buildStatusTabStyle(tab.color, isActiveTab(tab.value))"
            @click="setStatusFilter(tab.value)"
          >
            ...
          </button>
          -->
          <!-- Gene - Dec, 13, 2026: apply per-status fontColor and isBold on tabs -->
          <button
            v-for="tab in statusTabs"
            :key="tab.id"
            type="button"
            class="btn btn-sm d-inline-flex align-items-center gap-2 rounded-pill px-3 py-1.5 fw-medium text-nowrap status-tab-btn"
            :class="[
              isActiveTab(tab.value)
                ? 'btn-primary shadow-sm text-white'
                : 'btn-light border text-secondary bg-body-tertiary hover-tab'
            ]"
            :style="buildStatusTabStyle(tab.color, isActiveTab(tab.value), { fontColor: tab.fontColor, isBold: tab.isBold })"
            @click="setStatusFilter(tab.value)"
          >
            <i v-if="tab.icon" :class="['pi', tab.icon]" style="font-size: 0.85rem;"></i>
            <!-- Gene - Dec, 13, 2026: dot with the configured status color when inactive -->
            <span v-if="tab.swatch && !isActiveTab(tab.value)" class="rounded-circle border flex-shrink-0" :style="{ width: '8px', height: '8px', backgroundColor: tab.swatch }" aria-hidden="true"></span>
            <span>{{ tab.label }}</span>
            <!-- Gene - Dec, 12, 2026: hide inactive tab badges when countFor returns null on v2 paged reads -->
            <span
              v-if="statusCounts && statusCounts.countFor(tab.value) !== null && statusCounts.countFor(tab.value) !== undefined"
              class="badge rounded-pill status-tab-count"
              :class="getStatusTabCountClass(tab.color, isActiveTab(tab.value))"
            >
              {{ statusCounts.countFor(tab.value) }}
            </span>
          </button>
        </div>

        <!-- Tabs keep the first line; the date controls and the page's primary
             action share the next one. -->
        <div class="w-100"></div>

        <!-- Date Range Pickers & Presets, with the page's primary action pinned
             to the right of the same row. -->
        <div class="d-flex align-items-center gap-3 flex-wrap flex-grow-1">
          <!-- Date Range Pickers -->
          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary fw-semibold text-nowrap">From:</span>
            <DatePicker
              ref="fromDatePicker"
              v-model="fromDate"
              showIcon
              iconDisplay="input"
              size="small"
              dateFormat="yy-mm-dd"
              placeholder="From Date"
              class="date-filter-picker"
              @update:model-value="onManualDateChange"
            />
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary fw-semibold text-nowrap">To:</span>
            <DatePicker
              v-model="toDate"
              showIcon
              iconDisplay="input"
              size="small"
              dateFormat="yy-mm-dd"
              placeholder="To Date"
              class="date-filter-picker"
              @update:model-value="onManualDateChange"
            />
          </div>

          <!-- Quick Date Presets (Theme-Driven Centralized Highlight) -->
          <div class="d-flex align-items-center gap-1.5 ms-sm-1 flex-wrap">
            <button
              v-for="preset in DATE_PRESETS"
              :key="preset.id"
              type="button"
              class="btn-date-preset"
              :class="{ 'active': selectedDatePreset === preset.id }"
              @click="applyDatePreset(preset.id)"
            >
              {{ preset.label }}
            </button>
            <!-- Gene - Dec, 12, 2026: explicit All date option omits fromDate/toDate from /api/v2/ServiceOrders -->
            <button
              type="button"
              class="btn-date-preset"
              :class="{ 'active': isAllDatesActive }"
              @click="applyAllDates"
            >
              All
            </button>
          </div>

          <!-- Assigned filter: shows the user's name, filters on assignedEmail -->
          <div class="d-flex align-items-center gap-2 sfa-tracker-service-order-list-assigned-filter">
            <span class="small text-secondary fw-semibold text-nowrap">Assigned:</span>
            <Select
              v-model="selectedAssignedEmail"
              :options="assignedOptions"
              optionLabel="label"
              optionValue="value"
              :filterFields="['label', 'email']"
              placeholder="All assignees"
              filterPlaceholder="Search by name or email"
              size="small"
              showClear
              filter
              class="assigned-filter-select"
              aria-label="Filter by assigned user"
            />
          </div>

          <!-- Gene - Dec, 13, 2026: v2 server-side Team, User, My Work, and Workload filters -->
          <div class="d-flex align-items-center gap-2 sfa-tracker-service-order-list-team-filter">
            <span class="small text-secondary fw-semibold text-nowrap">Team:</span>
            <Select
              v-model="selectedAssignedTeamId"
              :options="teamFilterOptions"
              optionLabel="label"
              optionValue="value"
              :filterFields="['label', 'code', 'teamType']"
              placeholder="All teams"
              filterPlaceholder="Search team"
              size="small"
              showClear
              filter
              class="assigned-filter-select"
              aria-label="Filter by assigned team"
            >
              <template #option="{ option }">
                <div class="d-flex align-items-center gap-2">
                  <span class="rounded-circle border flex-shrink-0" :style="teamDotStyle(option.color)" aria-hidden="true"></span>
                  <span class="text-truncate">{{ option.label }}</span>
                </div>
              </template>
            </Select>
          </div>

          <!-- Gene - Dec, 13, 2026: hide duplicate Tech / User filter since Assigned filter is already shown -->
          <!--
          <div class="d-flex align-items-center gap-2 sfa-tracker-service-order-list-user-filter">
            <span class="small text-secondary fw-semibold text-nowrap">Tech / User:</span>
            <Select
              v-model="selectedAssignedUserId"
              :options="userFilterOptions"
              optionLabel="label"
              optionValue="value"
              :filterFields="['label', 'email']"
              placeholder="All users"
              filterPlaceholder="Search tech or user"
              size="small"
              showClear
              filter
              class="assigned-filter-select"
              aria-label="Filter by assigned user ID"
            />
          </div>
          -->

          <!-- Gene - Dec, 13, 2026: cascading City/Town -> Barangay filter and Areas list toggle -->
          <LocationFilterControls
            :city="selectedCity"
            :barangay="selectedBarangay"
            :navigator-open="navigatorOpen"
            @update:city="setCity"
            @update:barangay="setBarangay"
            @toggle-navigator="toggleNavigator"
            @clear="clearLocation"
          />

          <div class="d-flex align-items-center gap-2 ms-auto">
            <!-- Gene - Dec, 13, 2026: hide My Work and Workload buttons for now -->
            <!-- Gene - Dec, 13, 2026: use undefined for default primary severity in PrimeVue 4 -->
            <!--
            <Button
              v-if="currentUserId"
              type="button"
              icon="pi pi-briefcase"
              label="My Work"
              size="small"
              :severity="isMyWorkActive ? undefined : 'secondary'"
              :outlined="!isMyWorkActive"
              @click="toggleMyWorkFilter"
            />
            <Button
              type="button"
              icon="pi pi-chart-bar"
              label="Workload"
              severity="secondary"
              outlined
              size="small"
              @click="openWorkloadDrawer"
            />
            -->
            <Button
              v-if="canAddServiceOrder"
              class="p-button-primary p-button-sm rounded-3 px-3 shadow-xs fw-semibold d-inline-flex align-items-center gap-1.5 flex-shrink-0"
              aria-label="Create Service Order"
              @click="openCreateDialog"
            >
              <i class="pi pi-plus"></i>
              <span class="d-none d-sm-inline">Create Service Order</span>
              <span class="d-sm-none">Create</span>
            </Button>
          </div>

          <!--
          <Button
            class="p-button-primary p-button-sm rounded-3 px-3 shadow-xs ms-auto fw-semibold d-inline-flex align-items-center gap-1.5 flex-shrink-0"
            aria-label="Create Service Order"
            @click="openCreateDialog"
          >
            <i class="pi pi-plus"></i>
            <span class="d-none d-sm-inline">Create Service Order</span>
            <span class="d-sm-none">Create</span>
          </Button>
          -->
        </div>

      </div>

      <!-- Data Table with standard inside-the-card toolbar Create button.
           Service Orders have no `status` column: the lifecycle the tabs and the
           sidebar sub-menu follow is `visitStatus`, hence `status-field`. -->
      <!-- Gene - Dec, 13, 2026: split City/Town -> Barangay navigation list beside table -->
      <!-- <div class="d-flex flex-column flex-lg-row gap-3 align-items-start"> -->
      <!-- <div class="d-flex flex-column flex-md-row gap-3 align-items-start"> -->
      <div class="d-flex flex-column flex-md-row gap-3 align-items-md-start">
        <LocationNavigatorPanel
          v-model:open="navigatorOpen"
          :city="selectedCity"
          :barangay="selectedBarangay"
          @select="onSelectLocation"
          @clear="clearLocation"
        />

        <!-- <div class="min-w-0 flex-grow-1 w-100"> -->
        <div class="sfa-location-split-content min-w-0">
          <!--
          <DynamicApiTable
            ref="apiTableRef"
            endpoint="ServiceOrders"
            :filter-params="activeFilterParams"
            :client-filters="clientFilters"
            client-status-filter
            status-field="visitStatus"
            :status-label="selectedStatus"
            :show-top-bar="false"
            :hide-create-button="false"
            :create-button-in-toolbar="false"
            hide-status-filter
            sync-url-query
            create-button-label="Create Service Order"
            @reset-filters="clearAllFilters"
            @select-status="onSelectStatus"
            @mutated="onTableMutated"
          />
          -->
          <!-- Gene - Dec, 13, 2026: handle @created so new Service Orders are not hidden behind active filters -->
          <DynamicApiTable
            ref="apiTableRef"
            endpoint="ServiceOrders"
            :filter-params="activeFilterParams"
            :client-filters="clientFilters"
            client-status-filter
            status-field="visitStatus"
            :status-label="selectedStatus"
            :show-top-bar="false"
            :hide-create-button="false"
            :create-button-in-toolbar="false"
            hide-status-filter
            sync-url-query
            create-button-label="Create Service Order"
            @reset-filters="clearAllFilters"
            @select-status="onSelectStatus"
            @mutated="onTableMutated"
            @created="onCreated"
          />
        </div>
      </div>
    </div>

    <!-- Gene - Dec, 13, 2026: Dispatch Workload & My Assigned Work drawer -->
    <DispatchWorkloadDrawer
      v-model:open="workloadDrawerOpen"
      entity-scope="SERVICE_ORDER"
      @select-team="onDrawerSelectTeam"
      @select-user="onDrawerSelectUser"
    />
  </div>
</template>

<script setup>
// Gene - Nov, 28, 2026: Import onMounted, useStatusStore, and buildStatusFilterTabs for /api/Status filter tabs
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Select from 'primevue/select'
import DynamicApiTable from '../components/DynamicApiTable.vue'
import { DATE_PRESETS, CUSTOM_PRESET, resolveDatePreset } from '../utils/dateRangePresets'
// Gene - Nov, 27, 2026: Import shared list date/status filter composable, formatDateParam, and normalizeStatusToken (Phase 1 modular refactor)
import { useListDateFilters, useStatusTabNavigation } from '../composables/useListDateStatusFilters'
// import { formatDateParam } from '../utils/formatters'
// Gene - Dec, 12, 2026: use formatLocalYmd for yyyy-MM-dd v2 dates, parallel status counts, and URL query sync
import { formatDateParam, formatLocalYmd } from '../utils/formatters'
import { useV2StatusCounts } from '../composables/useV2StatusCounts'
import { patchRouteQuery, parseLocalYmd } from '../utils/urlQuerySync'
import { normalizeStatusToken } from '../services/status'
import { useStatusStore } from '../stores/statuses'
import { buildStatusFilterTabs } from '../utils/tableQuickStatus'
// Gene - Dec, 13, 2026: color helpers for status filter pills
import { buildStatusTabStyle, getStatusTabCountClass, getStatusSwatchColor } from '../utils/statusColor'
// Gene - Dec, 13, 2026: v2 Teams store and workload drawer for SO Team/User filtering
import DispatchWorkloadDrawer from '../components/DispatchWorkloadDrawer.vue'
import { useTeamsStore } from '../stores/teams'
import { useAuthStore } from '../stores/auth'
import { formatTeamTypeLabel } from '../services/teams'
// Gene - Dec, 13, 2026: City/Town -> Barangay filter controls, navigator, and v2 field support check
import LocationFilterControls from '../components/LocationFilterControls.vue'
import LocationNavigatorPanel from '../components/LocationNavigatorPanel.vue'
import { useLocationFilter } from '../composables/useLocationFilter'
import { isV2SupportedClientFilterField } from '../utils/v2ReadApi'
// Gene - Dec, 13, 2026: helpers to drop filters hiding a newly created Service Order
import { createdRecordHiddenBy } from '../utils/createdRecordVisibility'
import { matchesLocationFilter } from '../utils/locationCatalog'
// Gene - Dec, 13, 2026: ServiceOrders v2 summary store/helper for live KPI cards
import { useServiceOrderStore } from '../stores/serviceOrders'
import { getServiceOrderSummaryBucketCount } from '../services/serviceOrders'
// Gene - Dec, 15, 2026: remove unused top Stop Clocks panel import from ServiceOrderList
// import WorkClockGroupPanel from '../components/WorkClockGroupPanel.vue'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'

const route = useRoute()
const router = useRouter()
const apiTableRef = ref(null)
const statusStore = useStatusStore()
const teamsStore = useTeamsStore()
const authStore = useAuthStore()
const serviceOrderStore = useServiceOrderStore()
const menuTableSettingsStore = useMenuTableSettingsStore()

const serviceOrderCrudPerms = computed(() =>
  menuTableSettingsStore.getCrudPermissions({ endpoint: 'ServiceOrders', routePath: route.path })
)
const canAddServiceOrder = computed(() => serviceOrderCrudPerms.value.canAdd)
// Gene - Dec, 15, 2026: remove unused edit flag from hidden top Stop Clocks panel
// const canEditServiceOrder = computed(() => serviceOrderCrudPerms.value.canEdit)

const fmtCount = (n) => {
  const num = Number(n)
  return Number.isFinite(num) ? num.toLocaleString() : '—'
}

const isLoadingSummary = computed(() => serviceOrderStore.isLoadingSummary && !serviceOrderStore.summary)
const summaryMetrics = computed(() => {
  const s = serviceOrderStore.summary
  if (!s) {
    return {
      total: '—',
      topConcernText: 'All support & visit tickets',
      forVisit: '—',
      unassigned: '—',
      done: '—',
      inProgress: '—',
      attentionTotal: '—',
      attentionBreakdown: 'Needs visit follow-up'
    }
  }
  const topConcern = Array.isArray(s.byConcern) && s.byConcern[0]
    ? `Top: ${s.byConcern[0].key} (${s.byConcern[0].count.toLocaleString()})`
    : 'All support & visit tickets'
  const forVisitCount = ['Scheduled', 'Dispatched', 'Reschedule', 'Rescheduled', 'For Visit']
    .reduce((sum, key) => sum + getServiceOrderSummaryBucketCount(s.byVisitStatus, key), 0)
  const unassignedCount = getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Unassigned')
  const doneCount = getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Done') +
    getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Completed')
  const inProgressCount = getServiceOrderSummaryBucketCount(s.byVisitStatus, 'In Progress')
  const rescheduleCount = getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Reschedule') +
    getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Rescheduled')
  const failedCount = getServiceOrderSummaryBucketCount(s.byVisitStatus, 'Failed')
  const highPriority = getServiceOrderSummaryBucketCount(s.byPriorityLevel, 'High')

  return {
    total: fmtCount(s.totalServiceOrders),
    topConcernText: topConcern,
    forVisit: fmtCount(forVisitCount),
    unassigned: fmtCount(unassignedCount),
    done: fmtCount(doneCount),
    inProgress: fmtCount(inProgressCount),
    attentionTotal: fmtCount(rescheduleCount + failedCount),
    attentionBreakdown: highPriority > 0
      ? `${rescheduleCount.toLocaleString()} reschedule, ${failedCount.toLocaleString()} failed (${highPriority.toLocaleString()} high)`
      : `${rescheduleCount.toLocaleString()} reschedule, ${failedCount.toLocaleString()} failed`
  }
})

// Gene - Dec, 13, 2026: City/Town -> Barangay state; URL query sync runs via hydrateFiltersFromRouteQuery below
const {
  selectedCity,
  selectedBarangay,
  navigatorOpen,
  hasLocationFilter,
  setCity,
  setBarangay,
  selectLocation,
  clearLocation,
  toggleNavigator
} = useLocationFilter({ route, router, syncUrl: false })

const onSelectLocation = ({ city, barangay }) => {
  selectLocation(city, barangay)
}

// The create form lives in DynamicApiTable; the filter-bar button is just
// another way in to the dialog it already exposes.
const openCreateDialog = () => apiTableRef.value?.openCreateDialog()

const selectedStatus = ref('')
// const fromDate = ref(null)
// const toDate = ref(null)
// const selectedDatePreset = ref('')
// Gene - Nov, 27, 2026: Delegate date preset and picker focus state to shared useListDateFilters composable
const {
  fromDate,
  toDate,
  selectedDatePreset,
  fromDatePicker,
  applyDatePreset,
  onManualDateChange,
  resetDateFilters
} = useListDateFilters({
  defaultPreset: 'this_week',
  mandatoryDate: false
})

// Assigned filter: the dropdown reads by name, the rows are matched on the email
// the record actually stores (`assignedEmail`). Options come from the table,
// which already holds the /Users lookup for the Assigned Email form field and
// every distinct email in the loaded rows (so technician accounts that have
// no /Users record are not lost).
// const selectedAssignedEmail = ref(null)
// Gene - Dec, 12, 2026: hydrate assigned filter from URL query and expose explicit All date flag
const selectedAssignedEmail = ref(route.query.assignedEmail ? String(route.query.assignedEmail).trim() : null)
const assignedOptions = computed(() => apiTableRef.value?.assignedEmailFilterOptions || [])
// const clientFilters = computed(() => ({ assignedEmail: selectedAssignedEmail.value || '' }))
// Gene - Dec, 13, 2026: team and user ID filters synced with URL query and forwarded to /api/v2/ServiceOrders
const selectedAssignedTeamId = ref(Number(route.query.assignedTeamId) || null)
const selectedAssignedUserId = ref(Number(route.query.assignedUserId) || null)
const workloadDrawerOpen = ref(false)
const currentUserId = computed(() => Number(authStore.user?.id || 0) || null)
const isMyWorkActive = computed(() =>
  Boolean(currentUserId.value && Number(selectedAssignedUserId.value) === currentUserId.value)
)
const teamFilterOptions = computed(() =>
  teamsStore.assignmentTeams.map(t => ({
    label: t.teamType ? `${t.name} (${formatTeamTypeLabel(t.teamType)})` : t.name,
    value: t.id,
    color: t.color,
    code: t.code,
    teamType: t.teamType
  }))
)
const userFilterOptions = computed(() =>
  teamsStore.assignmentUsers.map(u => ({
    label: u.fullName,
    value: u.id,
    email: u.email || ''
  }))
)
const teamDotStyle = (color) => ({
  width: '8px',
  height: '8px',
  backgroundColor: getStatusSwatchColor(color) || 'var(--bs-secondary-bg)'
})
// const clientFilters = computed(() => ({
//   assignedEmail: selectedAssignedEmail.value || '',
//   assignedTeamId: selectedAssignedTeamId.value ? String(selectedAssignedTeamId.value) : '',
//   assignedUserId: selectedAssignedUserId.value ? String(selectedAssignedUserId.value) : ''
// }))
// Gene - Dec, 13, 2026: include City/Town and Barangay filters alongside assignee filters
const clientFilters = computed(() => ({
  assignedEmail: selectedAssignedEmail.value || '',
  assignedTeamId: selectedAssignedTeamId.value ? String(selectedAssignedTeamId.value) : '',
  assignedUserId: selectedAssignedUserId.value ? String(selectedAssignedUserId.value) : '',
  city: selectedCity.value || '',
  barangay: selectedBarangay.value || ''
}))
const toggleMyWorkFilter = () => {
  if (!currentUserId.value) return
  selectedAssignedUserId.value = isMyWorkActive.value ? null : currentUserId.value
}
const openWorkloadDrawer = () => {
  workloadDrawerOpen.value = true
}
const onDrawerSelectTeam = (id) => {
  selectedAssignedTeamId.value = id || null
}
const onDrawerSelectUser = (id) => {
  selectedAssignedUserId.value = id || null
}
// Gene - Dec, 15, 2026: disable unused user-filter handler for hidden top Stop Clocks panel
// const onWorkClockSelectUser = (payload) => {
//   const email = String(payload?.userEmail || '').trim()
//   if (email) {
//     selectedAssignedEmail.value =
//       String(selectedAssignedEmail.value || '').trim().toLowerCase() === email.toLowerCase()
//         ? null
//         : email
//     return
//   }
//   const uid = Number(payload?.userId || 0)
//   if (uid) {
//     selectedAssignedUserId.value = Number(selectedAssignedUserId.value) === uid ? null : uid
//   }
// }
const isAllDatesActive = computed(() => !fromDate.value && !toDate.value && selectedDatePreset.value !== CUSTOM_PRESET)
const applyAllDates = () => resetDateFilters()

// The lifecycle Service Orders keep in `visitStatus` — the same three statuses the
// sidebar sub-menu offers. Values are spelled the way the data carries them
// ('In Progress' with a space, unlike Job Orders' 'Inprogress'); 'Scheduled' is
// what the create form writes for a new visit. Matching downstream is
// case- and space-insensitive.
// Gene - Nov, 28, 2026: Build Service Order visitStatus filter tabs from centralized /api/Status (SO_VISIT) merged with live data statuses
// const statusTabs = [
//   { id: 'all', label: 'All Service Orders', value: '', routePath: '/service-orders', icon: 'pi-list' },
//   { id: 'inprogress', label: 'In Progress', value: 'In Progress', routePath: '/service-orders/inprogress', icon: 'pi-clock' },
//   { id: 'scheduled', label: 'Scheduled', value: 'Scheduled', routePath: '/service-orders/scheduled', icon: 'pi-calendar' },
//   { id: 'done', label: 'Done', value: 'Done', routePath: '/service-orders/done', icon: 'pi-check-circle' }
// ]
const SERVICE_ORDER_TAB_META = {
  inprogress: { icon: 'pi-clock' },
  scheduled: { icon: 'pi-calendar' },
  done: { icon: 'pi-check-circle' },
  dispatched: { icon: 'pi-send' },
  completed: { icon: 'pi-check' },
  reschedule: { icon: 'pi-history' },
  cancelled: { icon: 'pi-times-circle' },
  failed: { icon: 'pi-exclamation-triangle' }
}

// const statusTabs = computed(() =>
//   buildStatusFilterTabs({
//     allLabel: 'All Service Orders',
//     apiOptions: statusStore.getOptions('SO_VISIT'),
//     vocabulary: apiTableRef.value?.statusVocabulary || [],
//     tabMetaByToken: SERVICE_ORDER_TAB_META
//   })
// )
// Gene - Dec, 13, 2026: hide disabled statuses from tabs even if historical rows still carry them
const statusTabs = computed(() =>
  buildStatusFilterTabs({
    allLabel: 'All Service Orders',
    apiOptions: statusStore.getOptions('SO_VISIT'),
    vocabulary: apiTableRef.value?.statusVocabulary || [],
    tabMetaByToken: SERVICE_ORDER_TAB_META,
    excludedTokens: statusStore.getDisabledTokens('SO_VISIT')
  })
)

// Status per /service-orders/<slug>. The first three have sidebar entries; the
// rest are legacy routes kept alive for old links, and the empty state explains
// when the data carries no such status.
const ROUTE_STATUS = {
  inprogress: 'In Progress',
  scheduled: 'Scheduled',
  done: 'Done',
  pending: 'Pending',
  resolved: 'Resolved',
  completed: 'Completed',
  cancelled: 'Cancelled'
}

// const normStatus = (s) => String(s || '').trim().toLowerCase().replace(/[\s_-]+/g, '')
const normStatus = normalizeStatusToken

const routeStatusSlug = () => {
  const m = String(route.path || '').toLowerCase().match(/^\/service-orders\/([^/?#]+)/)
  return m ? m[1] : ''
}

// const isActiveTab = (value) => normStatus(selectedStatus.value) === normStatus(value)

// Counts for the status tabs, computed by the table over the set it already holds
// const statusCounts = computed(() => {
//   if (isDedicatedStatusRoute.value) return null
//   const table = apiTableRef.value
//   if (!table || !table.hasFetched) return null
//   return table.statusCounts || null
// })
// Gene - Dec, 12, 2026: parallel pageSize=1 status tab counts for /api/v2/ServiceOrders
const isDedicatedStatusRoute = computed(() => !!ROUTE_STATUS[routeStatusSlug()])
const hasResidualLocationFilter = computed(() =>
  hasLocationFilter.value && !isV2SupportedClientFilterField('ServiceOrders', 'city')
)

const v2StatusCounts = useV2StatusCounts({
  endpoint: 'ServiceOrders',
  tabValues: computed(() => (statusTabs.value || []).map(t => t.value)),
  scopeParams: computed(() => ({
    search: apiTableRef.value?.globalSearchTerm || '',
    filterParams: {
      fromDate: formatLocalYmd(fromDate.value),
      toDate: formatLocalYmd(toDate.value)
    },
    clientFilters: clientFilters.value,
    statusField: 'visitStatus'
  })),
  activeStatus: selectedStatus,
  activeTotalCount: computed(() => apiTableRef.value?.v2TotalCount ?? null),
  isMainFetching: computed(() => {
    const table = apiTableRef.value
    return !table || !table.hasFetched || Boolean(table.isFetchingList)
  }),
  // enabled: computed(() => !isDedicatedStatusRoute.value)
  // Gene - Dec, 13, 2026: skip unfiltered server tab counts when client location scan narrows results
  enabled: computed(() => !isDedicatedStatusRoute.value && !hasResidualLocationFilter.value)
})

const statusCounts = computed(() => {
  if (isDedicatedStatusRoute.value) return null
  if (hasResidualLocationFilter.value) {
    return apiTableRef.value?.statusCounts || null
  }
  return v2StatusCounts
})

const onTableMutated = () => {
  serviceOrderStore.fetchSummary({ fresh: true }).catch(() => {})
  if (!isDedicatedStatusRoute.value) {
    v2StatusCounts.refreshCounts({ fresh: true })
  }
}

const { isActiveTab, setStatusFilter, onSelectStatus } = useStatusTabNavigation({
  selectedStatus,
  isDedicatedStatusRoute,
  router,
  basePath: '/service-orders',
  normalize: normStatus
})

// Gene - Nov, 28, 2026: Resolve human-readable /api/Status description in Service Order pageTitle
// const pageTitle = computed(() => {
//   const status = String(selectedStatus.value || '').trim()
//   return status ? `${status} Service Orders` : 'All Service Orders'
// })
const pageTitle = computed(() => {
  const status = String(selectedStatus.value || '').trim()
  if (!status) return 'All Service Orders'
  const label = statusStore.getLabel('SO_VISIT', status) || status
  return `${label} Service Orders`
})

const STATUS_DESCRIPTIONS = {
  inprogress: 'Track active field dispatches, repairs, and technical support visits in progress.',
  scheduled: 'View service visits scheduled for a technician but not yet started.',
  done: 'View completed subscriber repair tickets, maintenance jobs, and field service visits.'
}

const pageDescription = computed(() => {
  const key = normStatus(selectedStatus.value)
  if (!key) return 'Manage subscriber repair requests, technical support tickets, field dispatch visits, and equipment pullouts.'
  return STATUS_DESCRIPTIONS[key] || `View service orders whose visit status is ${selectedStatus.value}.`
})

// A dedicated route names its status; on the All page a `?status=` query (from
// a tab, a bookmark, or the empty-state hint) does, spelled back to the tab's
// value when it matches one so the heading reads like the tab.
const syncStatusFromRoute = () => {
  const slugStatus = ROUTE_STATUS[routeStatusSlug()]
  if (slugStatus) {
    selectedStatus.value = slugStatus
    return
  }
  const q = String(route.query.status || '').trim()
  // const tab = statusTabs.find(t => t.value && normStatus(t.value) === normStatus(q))
  const tab = (statusTabs.value || []).find(t => t.value && normStatus(t.value) === normStatus(q))
  selectedStatus.value = tab ? tab.value : q
}

watch([() => route.path, () => route.query.status], () => {
  syncStatusFromRoute()
}, { immediate: true })

// Clicking a tab filters in place. On a dedicated /service-orders/<status> route it
// also leaves that route behind, so the URL never disagrees with the tab strip.
// const setStatusFilter = (status) => { ... }
// const onSelectStatus = (status) => setStatusFilter(status)
// const formatDateParam = (dateVal, isEnd = false) => { ... }

// const activeFilterParams = computed(() => {
//   const params = {}
//   if (selectedStatus.value && selectedStatus.value.trim() !== '') {
//     params.status = selectedStatus.value.trim()
//   }
//   const f = formatDateParam(fromDate.value, false)
//   if (f) params.fromDate = f
//   const t = formatDateParam(toDate.value, true)
//   if (t) params.toDate = t
//   return params
// })
// Gene - Dec, 12, 2026: send plain yyyy-MM-dd local dates for /api/v2/ServiceOrders
const activeFilterParams = computed(() => {
  const params = {}
  if (selectedStatus.value && selectedStatus.value.trim() !== '') {
    params.status = selectedStatus.value.trim()
  }
  const f = formatLocalYmd(fromDate.value)
  if (f) params.fromDate = f
  const t = formatLocalYmd(toDate.value)
  if (t) params.toDate = t
  return params
})

// const fromDatePicker = ref(null)
// const focusFromDate = () => { ... }
// const applyDatePreset = (preset) => { ... }
// const onManualDateChange = () => { ... }
// applyDatePreset('this_week')

// Gene - Nov, 26, 2026: Bypass default 'This Week' date window when navigating from Subscribers to active or historical Service Orders
// watch(
//   () => [route.query.allDates, route.query.locateServiceOrderId],
//   ([allDates, locateId]) => {
//     if (String(allDates || '') === '1' || String(locateId || '').trim() !== '') {
//       resetDateFilters()
//     }
//   },
//   { immediate: true }
// )
// Gene - Dec, 12, 2026: sync date range and assigned filter with URL query for refresh and Back/Forward
const matchPresetForDates = (fromYmd, toYmd) => {
  for (const preset of DATE_PRESETS) {
    if (preset.id === CUSTOM_PRESET) continue
    const range = resolveDatePreset(preset.id)
    if (range && formatLocalYmd(range.from) === fromYmd && formatLocalYmd(range.to) === toYmd) {
      return preset.id
    }
  }
  return CUSTOM_PRESET
}

let isHydratingFromUrl = false

const hydrateFiltersFromRouteQuery = () => {
  isHydratingFromUrl = true
  try {
    const qAssigned = route.query.assignedEmail ? String(route.query.assignedEmail).trim() : null
    if (selectedAssignedEmail.value !== qAssigned) {
      selectedAssignedEmail.value = qAssigned
    }
    const qTeamId = Number(route.query.assignedTeamId) || null
    if (selectedAssignedTeamId.value !== qTeamId) {
      selectedAssignedTeamId.value = qTeamId
    }
    const qUserId = Number(route.query.assignedUserId) || null
    if (selectedAssignedUserId.value !== qUserId) {
      selectedAssignedUserId.value = qUserId
    }
    const qCity = route.query.city ? String(route.query.city).trim() : ''
    const qBrgy = qCity && route.query.barangay ? String(route.query.barangay).trim() : ''
    if (selectedCity.value !== qCity || selectedBarangay.value !== qBrgy) {
      selectLocation(qCity, qBrgy)
    }

    const allDatesFlag = String(route.query.allDates || '') === '1'
    const locateId = String(route.query.locateServiceOrderId || '').trim()
    if (allDatesFlag || locateId !== '') {
      if (fromDate.value !== null || toDate.value !== null || selectedDatePreset.value !== '') {
        resetDateFilters()
      }
      return
    }

    const rawFrom = String(route.query.fromDate || route.query.dateFrom || '').trim()
    const rawTo = String(route.query.toDate || route.query.dateTo || '').trim()
    if (rawFrom || rawTo) {
      const nextFrom = parseLocalYmd(rawFrom)
      const nextTo = parseLocalYmd(rawTo)
      const curFromYmd = formatLocalYmd(fromDate.value)
      const curToYmd = formatLocalYmd(toDate.value)
      const nextFromYmd = formatLocalYmd(nextFrom)
      const nextToYmd = formatLocalYmd(nextTo)
      if (curFromYmd !== nextFromYmd) fromDate.value = nextFrom
      if (curToYmd !== nextToYmd) toDate.value = nextTo
      selectedDatePreset.value = matchPresetForDates(nextFromYmd, nextToYmd)
      return
    }

    const defaultPresetId = DATE_PRESETS[1]?.id || 'today'
    const defRange = resolveDatePreset(defaultPresetId)
    if (defRange) {
      const defFromYmd = formatLocalYmd(defRange.from)
      const defToYmd = formatLocalYmd(defRange.to)
      if (formatLocalYmd(fromDate.value) !== defFromYmd) fromDate.value = defRange.from
      if (formatLocalYmd(toDate.value) !== defToYmd) toDate.value = defRange.to
      selectedDatePreset.value = defaultPresetId
    }
  } finally {
    isHydratingFromUrl = false
  }
}

watch(
  () => [
    route.path,
    route.query.allDates,
    route.query.locateServiceOrderId,
    route.query.fromDate,
    route.query.toDate,
    route.query.dateFrom,
    route.query.dateTo,
    route.query.assignedEmail,
    route.query.assignedTeamId,
    route.query.assignedUserId,
    route.query.city,
    route.query.barangay
  ],
  () => {
    hydrateFiltersFromRouteQuery()
  },
  { immediate: true }
)

watch(
  [selectedStatus, fromDate, toDate, selectedDatePreset, selectedAssignedEmail, selectedAssignedTeamId, selectedAssignedUserId, selectedCity, selectedBarangay],
  () => {
    if (isHydratingFromUrl) return
    if (String(route.query.locateServiceOrderId || '').trim() !== '') return
    const fromYmd = formatLocalYmd(fromDate.value)
    const toYmd = formatLocalYmd(toDate.value)
    const defaultPresetId = DATE_PRESETS[1]?.id || ''
    const defRange = defaultPresetId ? resolveDatePreset(defaultPresetId) : null
    const matchesDefaultRange = Boolean(
      defRange &&
      selectedDatePreset.value !== CUSTOM_PRESET &&
      fromYmd === formatLocalYmd(defRange.from) &&
      toYmd === formatLocalYmd(defRange.to)
    )

    const patch = {
      status: !isDedicatedStatusRoute.value && selectedStatus.value ? selectedStatus.value.trim() : undefined,
      assignedEmail: selectedAssignedEmail.value ? String(selectedAssignedEmail.value).trim() : undefined,
      assignedTeamId: selectedAssignedTeamId.value ? String(selectedAssignedTeamId.value) : undefined,
      assignedUserId: selectedAssignedUserId.value ? String(selectedAssignedUserId.value) : undefined,
      city: selectedCity.value ? String(selectedCity.value).trim() : undefined,
      barangay: selectedCity.value && selectedBarangay.value ? String(selectedBarangay.value).trim() : undefined,
      dateFrom: undefined,
      dateTo: undefined
    }

    if (!fromYmd && !toYmd) {
      patch.allDates = '1'
      patch.fromDate = undefined
      patch.toDate = undefined
    } else if (matchesDefaultRange) {
      patch.allDates = undefined
      patch.fromDate = undefined
      patch.toDate = undefined
    } else {
      patch.allDates = undefined
      patch.fromDate = fromYmd || undefined
      patch.toDate = toYmd || undefined
    }

    patchRouteQuery(router, patch, route.path)
  }
)

const clearAllFilters = () => {
  if (!isDedicatedStatusRoute.value) {
    selectedStatus.value = ''
  }
  selectedAssignedEmail.value = null
  selectedAssignedTeamId.value = null
  selectedAssignedUserId.value = null
  clearLocation()
  resetDateFilters()
}

// Gene - Dec, 13, 2026: clear filters that would hide a newly created Service Order right after save
const onCreated = ({ payload } = {}) => {
  const { hidden } = createdRecordHiddenBy({
    createdStatus: payload?.visitStatus,
    activeStatus: selectedStatus.value,
    fromDate: fromDate.value,
    toDate: toDate.value
  })
  if (
    hasLocationFilter.value &&
    payload &&
    !matchesLocationFilter(payload, { city: selectedCity.value, barangay: selectedBarangay.value })
  ) {
    clearLocation()
  }
  const createdEmail = String(payload?.assignedEmail || '').trim().toLowerCase()
  if (selectedAssignedEmail.value && String(selectedAssignedEmail.value).trim().toLowerCase() !== createdEmail) {
    selectedAssignedEmail.value = null
  }
  if (selectedAssignedTeamId.value && Number(payload?.assignedTeamId) !== Number(selectedAssignedTeamId.value)) {
    selectedAssignedTeamId.value = null
  }
  if (selectedAssignedUserId.value) {
    selectedAssignedUserId.value = null
  }
  if (!hidden) return
  clearAllFilters()
  if (isDedicatedStatusRoute.value) {
    router.push({ path: '/service-orders' })
  }
}

// Gene - Nov, 28, 2026: Preload centralized /api/Status options on ServiceOrderList mount
onMounted(() => {
  serviceOrderStore.fetchSummary().catch(() => {})
  if (!statusStore.isLoaded) {
    statusStore.loadStatuses()
  }
  if (!teamsStore.isLoadedOptions && !teamsStore.isLoadingOptions) {
    teamsStore.loadAssignmentOptions()
  }
})
</script>

<style scoped>
.filter-tabs-scrollable {
  scrollbar-width: thin;
}

.status-tab-btn {
  transition: all 0.2s ease-in-out;
  font-size: 0.8125rem;
}

.status-tab-count {
  font-size: 0.6875rem;
  line-height: 1;
  padding: 0.2rem 0.35rem;
  min-width: 1.4rem;
}

.hover-tab:hover {
  background-color: var(--bs-primary-bg-subtle, #fef2f3) !important;
  border-color: var(--bs-primary-border-subtle, #fdcfd3) !important;
  color: var(--bs-primary, #e74c5a) !important;
}

.filter-divider {
  font-size: 1.15rem;
  font-weight: 300;
  color: #cbd5e1 !important;
  user-select: none;
  line-height: 1;
}

.date-filter-picker {
  width: 145px;
}

:deep(.date-filter-picker .p-inputtext),
:deep(.date-filter-picker .p-datepicker-input) {
  padding-left: 0.75rem !important;
  padding-right: 2rem !important;
  padding-top: 0.3rem !important;
  padding-bottom: 0.3rem !important;
  font-size: 0.8125rem;
  height: 33px !important;
  border-radius: 8px !important;
}

.assigned-filter-select {
  width: 170px;
}

:deep(.assigned-filter-select.p-select) {
  height: 33px !important;
  border-radius: 8px !important;
  font-size: 0.8125rem;
}

:deep(.assigned-filter-select .p-select-label) {
  padding-top: 0.3rem !important;
  padding-bottom: 0.3rem !important;
  padding-left: 0.75rem !important;
  font-size: 0.8125rem;
  line-height: 1.5;
}
</style>
