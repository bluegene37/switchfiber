<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-job-order-list">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-job-order-list-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">{{ pageTitle }}</h1>
        <p class="small text-secondary mt-1 mb-0">{{ pageDescription }}</p>
      </div>
    </div>

    <!-- Gene - Dec, 15, 2026: hide top Stop Clocks panel on Job Orders since Stop Clock has its own menu and row icon -->
    <!--
    <WorkClockGroupPanel
      entity-type="JOB_ORDER"
      :can-stop-clock="canEditJobOrder"
      :active-user-email="selectedAssignedEmail || ''"
      @select-user="onWorkClockSelectUser"
      @clock-stopped="apiTableRef?.refreshData?.()"
    />
    -->

    <!-- Main Card Container: Filter Tabs & Data Table -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-job-order-list-card">
      <!-- Unified Filter Controls (Status Tabs on Left | Date Range right after divider) -->
      <div class="d-flex align-items-center justify-content-start flex-wrap gap-3 pb-2 border-bottom sfa-tracker-job-order-list-filters">
        <!-- Left Side: Status Filter Tabs, built from the statuses the data
             actually carries. Scoped to the All page: the dedicated
             /job-orders/<status> routes keep the menu entries that point at them
             and explain an absent status in the empty state instead. -->
        <div v-if="!isDedicatedStatusRoute && statusTabs.length > 1" class="d-flex align-items-center gap-2 overflow-x-auto filter-tabs-scrollable flex-shrink-0 sfa-tracker-job-order-list-status-tabs">
          <!--
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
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
            :key="tab.value"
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
          </div>

          <!-- Assigned filter: shows the user's name, filters on assignedEmail -->
          <div class="d-flex align-items-center gap-2 sfa-tracker-job-order-list-assigned-filter">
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
          <div class="d-flex align-items-center gap-2 sfa-tracker-job-order-list-team-filter">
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
          <div class="d-flex align-items-center gap-2 sfa-tracker-job-order-list-user-filter">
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

          <!-- Gene - Dec, 13, 2026: hide My Work and Workload buttons for now -->
          <!-- Gene - Dec, 13, 2026: use undefined for default primary severity in PrimeVue 4 -->
          <!--
          <div class="d-flex align-items-center gap-2 ms-auto">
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
          </div>
          -->

          <!-- Gene - Nov, 16, 2026: Hide Job Order Create button because Job Orders are automated and auto-created from Applications -->
          <!--
          <Button
            class="p-button-primary p-button-sm rounded-3 px-3 shadow-xs ms-auto fw-semibold d-inline-flex align-items-center gap-1.5 flex-shrink-0"
            aria-label="Create Job Order"
            @click="openCreateDialog"
          >
            <i class="pi pi-plus"></i>
            <span class="d-none d-sm-inline">Create Job Order</span>
            <span class="d-sm-none">Create</span>
          </Button>
          -->
        </div>

      </div>

      <!-- Widened-window notice: the date range on screen is not the default one,
           so say which range the rows belong to and offer the week back -->
      <div v-if="autoWidenLabel" class="alert alert-info d-flex align-items-start gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-job-order-list-widen-notice">
        <i class="pi pi-calendar-clock mt-1"></i>
        <div class="flex-grow-1">
          {{ autoWidenSubject }} dated this week, so the range was widened to
          <strong>{{ autoWidenLabel }}</strong>.
        </div>
        <button
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold flex-shrink-0"
          @click="useDefaultWeek"
        >
          Back to this week
        </button>
      </div>

      <!-- Data Table with standard inside-the-card toolbar Create button -->
      <!-- Calls /JobOrders/status-date with serverDateFilter:
           - On "All Job Orders" (!isDedicatedStatusRoute): status is kept client-side so
             the request filters by date alone. The response carries all statuses for that
             window, dynamically populating statusTabs and counts.
           - On dedicated status routes (In Progress, Completed, Activated): status is passed
             upstream to /JobOrders/status-date?status=...&dateFrom=...&dateTo=... -->
      <!-- Gene - Nov, 16, 2026: Hide Job Order Create button inside DynamicApiTable because Job Orders are auto-created from Applications -->
      <!--
      <DynamicApiTable
        ref="apiTableRef"
        endpoint="JobOrders"
        filter-endpoint="JobOrders/status-date"
        server-date-filter
        :filter-params="activeFilterParams"
        :client-filters="clientFilters"
        :client-status-filter="!isDedicatedStatusRoute"
        :status-label="activeStatusLabel"
        :show-top-bar="false"
        :hide-create-button="false"
        :create-button-in-toolbar="false"
        hide-status-filter
        create-button-label="Create Job Order"
        @reset-filters="clearAllFilters"
        @select-status="onSelectStatus"
        @widen-date-range="searchAllDates"
      />
      -->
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
          <DynamicApiTable
            ref="apiTableRef"
            endpoint="JobOrders"
            filter-endpoint="JobOrders/status-date"
            server-date-filter
            :filter-params="activeFilterParams"
            :client-filters="clientFilters"
            :client-status-filter="!isDedicatedStatusRoute"
            :status-label="activeStatusLabel"
            :show-top-bar="false"
            :hide-create-button="true"
            :create-button-in-toolbar="false"
            hide-status-filter
            create-button-label="Create Job Order"
            @reset-filters="clearAllFilters"
            @select-status="onSelectStatus"
            @widen-date-range="searchAllDates"
          />
        </div>
      </div>
    </div>

    <!-- Gene - Dec, 13, 2026: Dispatch Workload & My Assigned Work drawer -->
    <DispatchWorkloadDrawer
      v-model:open="workloadDrawerOpen"
      entity-scope="JOB_ORDER"
      @select-team="onDrawerSelectTeam"
      @select-user="onDrawerSelectUser"
    />
  </div>
</template>

<script setup>
// Gene - Nov, 28, 2026: Import onMounted, useStatusStore, normalizeStatusToken, and buildStatusFilterTabs for /api/Status filter tabs
import { ref, computed, watch, watchEffect, nextTick, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import Select from 'primevue/select'
import DynamicApiTable from '../components/DynamicApiTable.vue'
import { DATE_PRESETS, CUSTOM_PRESET, resolveDatePreset } from '../utils/dateRangePresets'
// Gene - Nov, 27, 2026: Import shared list date/status filter composable and formatDateParam (Phase 1 modular refactor)
import { useListDateFilters, useStatusTabNavigation } from '../composables/useListDateStatusFilters'
import { formatDateParam } from '../utils/formatters'
import { useStatusStore } from '../stores/statuses'
import { normalizeStatusToken } from '../services/status'
import { buildStatusFilterTabs } from '../utils/tableQuickStatus'
// Gene - Dec, 13, 2026: color helpers for status filter pills
import { buildStatusTabStyle, getStatusTabCountClass, getStatusSwatchColor } from '../utils/statusColor'
// Gene - Dec, 13, 2026: v2 Teams store and workload drawer for JO Team/User filtering
import DispatchWorkloadDrawer from '../components/DispatchWorkloadDrawer.vue'
import { useTeamsStore } from '../stores/teams'
import { useAuthStore } from '../stores/auth'
import { formatTeamTypeLabel } from '../services/teams'
// Gene - Dec, 13, 2026: City/Town -> Barangay filter controls and hierarchical navigator
import LocationFilterControls from '../components/LocationFilterControls.vue'
import LocationNavigatorPanel from '../components/LocationNavigatorPanel.vue'
import { useLocationFilter } from '../composables/useLocationFilter'
// Gene - Dec, 15, 2026: remove unused top Stop Clocks panel imports and permission state from JobOrderList
// import WorkClockGroupPanel from '../components/WorkClockGroupPanel.vue'
// import { useMenuTableSettingsStore } from '../stores/menuTableSettings'

const route = useRoute()
const router = useRouter()
const apiTableRef = ref(null)
const statusStore = useStatusStore()
const teamsStore = useTeamsStore()
const authStore = useAuthStore()
// const menuTableSettingsStore = useMenuTableSettingsStore()
//
// const jobOrderCrudPerms = computed(() =>
//   menuTableSettingsStore.getCrudPermissions({ endpoint: 'JobOrders', routePath: route.path })
// )
// const canEditJobOrder = computed(() => jobOrderCrudPerms.value.canEdit)

// Gene - Dec, 13, 2026: City/Town -> Barangay filter and URL query sync
const {
  selectedCity,
  selectedBarangay,
  navigatorOpen,
  setCity,
  setBarangay,
  selectLocation,
  clearLocation,
  toggleNavigator
} = useLocationFilter({ route, router, syncUrl: true })

const onSelectLocation = ({ city, barangay }) => {
  selectLocation(city, barangay)
}

// The create form lives in DynamicApiTable; the filter-bar button is just
// another way in to the dialog it already exposes.
const openCreateDialog = () => apiTableRef.value?.openCreateDialog()
// const fromDatePicker = ref(null)
//
// // PrimeVue opens the overlay when the input takes focus, so focusing it is what
// // makes "Custom" do something visible instead of only moving a highlight.
// const focusFromDate = () => {
//   nextTick(() => {
//     const input = fromDatePicker.value?.$el?.querySelector('input')
//     if (input) input.focus()
//   })
// }

// Default to 'This Week' on initial load to avoid fetching/rendering massive datasets at once
const selectedStatus = ref('')
// const fromDate = ref(null)
// const toDate = ref(null)
// const selectedDatePreset = ref('')

// Assigned filter: the dropdown reads by name, the rows are matched on the email
// the record actually stores (`assignedEmail`). Options come from the table,
// which already holds the /Users lookup for the Assigned Email form field and
// adds any assignee email in the loaded rows that has no user record.
const selectedAssignedEmail = ref(null)
const assignedOptions = computed(() => apiTableRef.value?.assignedEmailFilterOptions || [])
// const clientFilters = computed(() => ({ assignedEmail: selectedAssignedEmail.value || '' }))
// Gene - Dec, 13, 2026: team and user ID filters forwarded to /api/v2/JobOrders
const selectedAssignedTeamId = ref(null)
const selectedAssignedUserId = ref(null)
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

// The legacy /job-orders/<slug> routes still resolve, so their slugs need a
// display spelling for the "no record has the status X" message. Real statuses
// coming off the data already carry their own casing.
const LEGACY_STATUS_LABELS = {
  inprogress: 'In Progress',
  completed: 'Completed',
  activated: 'Activated'
}

// What each legacy slug is called in the data, which is what goes upstream to
// /JobOrders/status-date. The Job Orders data spells this status as one word —
// 'Inprogress' — and the backend matches it case-insensitively but not
// space-insensitively, so sending the two-word display label returned 0 rows
// while 8 sat under 'Inprogress'. The label above stays the heading; only the
// request value is the data's.
const LEGACY_STATUS_VALUES = {
  inprogress: 'Inprogress',
  completed: 'Completed',
  activated: 'Activated'
}

// Built from the statuses the data actually carries rather than a hand-written
// lifecycle. The old list promised In Progress / Completed against a set whose
// only statuses are Activated and Applied, so two of the four tabs could never
// match a row. A dynamic strip cannot drift from the data, and picks up a new
// status the day the backend starts emitting one.
// Gene - Nov, 28, 2026: Build Job Order status filter tabs from centralized /api/Status (JOB_ORDER) merged with live row statuses
// const statusTabs = computed(() => [
//   { label: 'All Job Orders', value: '', icon: 'pi-list' },
//   ...(apiTableRef.value?.statusVocabulary || []).map(s => ({
//     label: s.label,
//     value: s.value,
//     icon: ''
//   }))
// ])
// const statusTabs = computed(() =>
//   buildStatusFilterTabs({
//     allLabel: 'All Job Orders',
//     apiOptions: statusStore.getOptions('JOB_ORDER'),
//     vocabulary: apiTableRef.value?.statusVocabulary || []
//   })
// )
// Gene - Dec, 13, 2026: hide disabled statuses from tabs even if historical rows still carry them
const statusTabs = computed(() =>
  buildStatusFilterTabs({
    allLabel: 'All Job Orders',
    apiOptions: statusStore.getOptions('JOB_ORDER'),
    vocabulary: apiTableRef.value?.statusVocabulary || [],
    excludedTokens: statusStore.getDisabledTokens('JOB_ORDER')
  })
)

// The active value may arrive from a route slug in different casing than the
// data uses ('activated' vs 'Activated'), so tabs match case-insensitively.
// const isActiveTab = (value) =>
//   String(selectedStatus.value || '').trim().toLowerCase() === String(value || '').trim().toLowerCase()

// The date window is mandatory so the page never renders all 3,900+ job orders at
// once, but a window with nothing in it reads as "the system lost my data": the
// default week holds 2 rows while 3,937 sit under Activated, so the Activated tab
// showed 0 of 3,939. When the active tab comes back empty, step the window out
// until its rows are in view and say so.
const DATE_FALLBACK_STEPS = [
  { preset: 'this_month', label: 'this month' },
  { preset: 'last_12_months', label: 'the last 12 months' }
]

// Gene - Nov, 27, 2026: Delegate mandatory date preset, auto-widen fallback, and status tab navigation to shared composables
const {
  fromDate,
  toDate,
  selectedDatePreset,
  fromDatePicker,
  autoWidenEnabled,
  autoWidenLabel,
  focusFromDate,
  setDateRange,
  applyDatePreset,
  onManualDateChange,
  searchAllDates,
  useDefaultWeek,
  resetDateFilters
} = useListDateFilters({
  defaultPreset: 'this_week',
  mandatoryDate: true,
  fallbackSteps: DATE_FALLBACK_STEPS,
  apiTableRef,
  selectedStatus,
  // resetWatchSources: [selectedStatus, selectedAssignedEmail, selectedAssignedTeamId, selectedAssignedUserId]
  // Gene - Dec, 13, 2026: re-evaluate date fallback window when City/Town or Barangay changes
  resetWatchSources: [selectedStatus, selectedAssignedEmail, selectedAssignedTeamId, selectedAssignedUserId, selectedCity, selectedBarangay]
})

// const autoWidenStep = ref(-1)        // -1 = still on the default window
// const autoWidenEnabled = ref(true)   // a hand-picked range is never overridden
// const autoWidenLabel = ref('')

// Named for the tab in view, so a status route does not claim there were no job
// orders at all when what it means is none with that status.
// Gene - Nov, 28, 2026: Prefer /api/Status human-readable label for active Job Order status before legacy fallback
// const activeStatusLabel = computed(() => LEGACY_STATUS_LABELS[selectedStatus.value] || selectedStatus.value)
const activeStatusLabel = computed(() => {
  const raw = String(selectedStatus.value || '').trim()
  if (!raw) return ''
  const resolved = statusStore.getLabel('JOB_ORDER', raw)
  if (resolved && resolved !== raw) return resolved
  return LEGACY_STATUS_LABELS[raw.toLowerCase()] || LEGACY_STATUS_LABELS[raw] || raw
})

const autoWidenSubject = computed(() => {
  const status = String(activeStatusLabel.value || '').trim()
  return status ? `No ${status.toLowerCase()} job orders` : 'No job orders'
})

// Counts for the status tabs, computed by the table over the set it already holds —
// no second request. Absent until the first fetch settles, so the tabs show no
// number rather than a misleading zero.
const statusCounts = computed(() => {
  if (isDedicatedStatusRoute.value) return null
  const table = apiTableRef.value
  if (!table || !table.hasFetched) return null
  return table.statusCounts || null
})

// Widen only on a settled fetch: `hasFetched` goes false for the duration of a
// request, so an in-flight window is never mistaken for an empty one.
// watchEffect(() => { ... })

const isDedicatedStatusRoute = computed(() => {
  const p = route.path.toLowerCase()
  return p.includes('/inprogress') || p.includes('/completed') || p.includes('/activated')
})

// Gene - Nov, 28, 2026: Pass normalizeStatusToken so 'Inprogress' and 'inprogress' match identically
// const { isActiveTab, setStatusFilter, onSelectStatus } = useStatusTabNavigation({
//   selectedStatus,
//   isDedicatedStatusRoute,
//   router,
//   basePath: '/job-orders'
// })
const { isActiveTab, setStatusFilter, onSelectStatus } = useStatusTabNavigation({
  selectedStatus,
  isDedicatedStatusRoute,
  router,
  basePath: '/job-orders',
  normalize: normalizeStatusToken
})

const pageTitle = computed(() => {
  if (selectedStatus.value === 'inprogress') return 'In Progress Job Orders'
  if (selectedStatus.value === 'completed') return 'Completed Job Orders'
  if (selectedStatus.value === 'activated') return 'Activated Job Orders'
  return 'All Job Orders'
})

const pageDescription = computed(() => {
  if (selectedStatus.value === 'inprogress') return 'View and process technical dispatch job orders currently in progress.'
  if (selectedStatus.value === 'completed') return 'View completed installation and field service job orders.'
  if (selectedStatus.value === 'activated') return 'View job orders whose subscriber service has been activated.'
  return 'Track technical dispatch work orders, site installations, subscriber repairs, and field service assignments.'
})

const syncStatusFromRoute = () => {
  const p = route.path.toLowerCase()
  const qStatus = String(route.query.status || '').toLowerCase()
  if (p.includes('/inprogress') || qStatus === 'inprogress' || qStatus === 'in progress' || qStatus === 'in-progress') {
    selectedStatus.value = 'inprogress'
  } else if (p.includes('/completed') || qStatus === 'completed') {
    selectedStatus.value = 'completed'
  } else if (p.includes('/activated') || qStatus === 'activated') {
    selectedStatus.value = 'activated'
  } else {
    // Any other status is one the data actually carries (e.g. 'Applied', reached
    // from the empty-state hint); matching is case-insensitive downstream.
    selectedStatus.value = qStatus || ''
  }
}

watch([() => route.path, () => route.query.status], () => {
  syncStatusFromRoute()
}, { immediate: true })

// Clicking a tab filters in place. On a legacy /job-orders/<status> route it
// also leaves that route behind, so the URL never disagrees with the tab strip.
// const setStatusFilter = (status) => { ... }
// const onSelectStatus = (status) => setStatusFilter(status)
// const formatDateParam = (dateVal, isEnd = false) => { ... }

const activeFilterParams = computed(() => {
  const params = {}
  if (selectedStatus.value && selectedStatus.value.trim() !== '') {
    const s = selectedStatus.value.trim()
    params.status = LEGACY_STATUS_VALUES[s.toLowerCase()] || s
  }
  const f = formatDateParam(fromDate.value, false)
  if (f) {
    params.dateFrom = f
    params.fromDate = f
  }
  const t = formatDateParam(toDate.value, true)
  if (t) {
    params.dateTo = t
    params.toDate = t
  }
  return params
})

// const setDateRange = (preset) => { ... }
// const applyDatePreset = (preset) => { ... }
// const searchAllDates = () => { ... }
// const useDefaultWeek = () => { ... }
// const onManualDateChange = () => { ... }
// watch([fromDate, toDate], ...)
// watch([selectedStatus, selectedAssignedEmail], ...)
// setDateRange('this_week')

// Gene - Nov, 16, 2026: Honor explicit dateFrom/dateTo or locateJobOrderId query params when arriving from Applications so the target Job Order is inside the fetched date window
const parseLocalQueryDate = (val, isEnd = false) => {
  if (!val) return null
  const str = String(val).trim()
  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (ymd) {
    const y = Number(ymd[1])
    const m = Number(ymd[2]) - 1
    const d = Number(ymd[3])
    return isEnd
      ? new Date(y, m, d, 23, 59, 59, 999)
      : new Date(y, m, d, 0, 0, 0, 0)
  }
  const parsed = new Date(str)
  if (Number.isNaN(parsed.getTime())) return null
  return isEnd
    ? new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 23, 59, 59, 999)
    : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0)
}

const syncLocateWindowFromRoute = () => {
  const qFrom = route.query.dateFrom || route.query.fromDate
  const qTo = route.query.dateTo || route.query.toDate
  const qLocateId = route.query.locateJobOrderId || route.query.locateApplicationId
  if (qFrom || qTo) {
    const parsedFrom = parseLocalQueryDate(qFrom || qTo, false)
    const parsedTo = parseLocalQueryDate(qTo || qFrom, true)
    if (parsedFrom && parsedTo) {
      autoWidenEnabled.value = false
      autoWidenLabel.value = ''
      selectedDatePreset.value = CUSTOM_PRESET
      fromDate.value = parsedFrom
      toDate.value = parsedTo
      return
    }
  }
  if (qLocateId) {
    autoWidenEnabled.value = false
    autoWidenLabel.value = ''
    setDateRange('last_12_months')
  }
}

watch(
  [
    () => route.query.dateFrom,
    () => route.query.fromDate,
    () => route.query.dateTo,
    () => route.query.toDate,
    () => route.query.locateJobOrderId,
    () => route.query.locateApplicationId
  ],
  () => {
    syncLocateWindowFromRoute()
  },
  { immediate: true }
)

/*
const clearAllFilters = () => {
  if (!isDedicatedStatusRoute.value) {
    selectedStatus.value = ''
  }
  selectedAssignedEmail.value = null
  selectedAssignedTeamId.value = null
  selectedAssignedUserId.value = null
  // "Cleared" dates mean the default week, never an unbounded range
  autoWidenEnabled.value = true
  autoWidenStep.value = -1
  autoWidenLabel.value = ''
  setDateRange('this_week')
}
*/
// Gene - Nov, 16, 2026: Clear locate, date, and search query params from URL on Reset so refreshing does not re-apply the located Job Order filter
const clearAllFilters = () => {
  if (!isDedicatedStatusRoute.value) {
    selectedStatus.value = ''
  }
  selectedAssignedEmail.value = null
  selectedAssignedTeamId.value = null
  selectedAssignedUserId.value = null
  clearLocation()
  // "Cleared" dates mean the default week, never an unbounded range
  // autoWidenEnabled.value = true
  // autoWidenStep.value = -1
  // autoWidenLabel.value = ''
  // setDateRange('this_week')
  // Gene - Nov, 27, 2026: Reset date range and auto-widen state via shared resetDateFilters()
  resetDateFilters()

  if (router?.replace && route?.query && (
    route.query.locateJobOrderId !== undefined ||
    route.query.locateApplicationId !== undefined ||
    route.query.dateFrom !== undefined ||
    route.query.fromDate !== undefined ||
    route.query.dateTo !== undefined ||
    route.query.toDate !== undefined ||
    route.query.search !== undefined ||
    route.query.q !== undefined ||
    route.query.city !== undefined ||
    route.query.barangay !== undefined
  )) {
    const nextQuery = { ...route.query }
    delete nextQuery.locateJobOrderId
    delete nextQuery.locateApplicationId
    delete nextQuery.dateFrom
    delete nextQuery.fromDate
    delete nextQuery.dateTo
    delete nextQuery.toDate
    delete nextQuery.search
    delete nextQuery.q
    delete nextQuery.city
    delete nextQuery.barangay
    router.replace({ path: route.path, query: nextQuery }).catch(() => {})
  }
}

// Gene - Nov, 28, 2026: Preload centralized /api/Status options on JobOrderList mount
onMounted(() => {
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
  font-weight: 500;
}

.status-tab-count {
  font-size: 0.6875rem;
  line-height: 1;
  padding: 0.2rem 0.35rem;
  min-width: 1.4rem;
  font-weight: 600;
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

.assigned-filter-select {
  width: 200px;
}

:deep(.assigned-filter-select.p-select) {
  height: 33px;
  border-radius: 8px;
  align-items: center;
}

:deep(.assigned-filter-select .p-select-label) {
  font-size: 0.8125rem;
  padding-top: 0.3rem;
  padding-bottom: 0.3rem;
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
</style>
