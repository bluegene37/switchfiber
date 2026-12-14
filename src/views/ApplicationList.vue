<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-application-list">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3 sfa-tracker-application-list-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">{{ pageTitle }}</h1>
        <p class="small text-secondary mt-1 mb-0">{{ pageDescription }}</p>
      </div>
    </div>

    <!-- Main Card Container: Filter Tabs & Data Table -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-application-list-card">
      <!-- Unified Filter Controls (Status Tabs on Left | Date Range right after divider) -->
      <div class="d-flex align-items-center justify-content-start flex-wrap gap-3 pb-2 border-bottom sfa-tracker-application-list-filters">
        <!-- Left Side: Status Filter Tabs, built from the statuses the data
             actually carries. Scoped to the All page: the dedicated
             /application/<status> routes keep the menu entries that point at them
             and explain an absent status in the empty state instead. -->
        <div v-if="!isDedicatedStatusRoute && statusTabs.length > 1" class="d-flex align-items-center gap-2 overflow-x-auto filter-tabs-scrollable flex-shrink-1 min-w-0 sfa-tracker-application-list-status-tabs">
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

        <!-- Gene - Dec, 2, 2026: Client-side KYC Flagged filter pill button with live flagged count -->
        <button
          type="button"
          class="btn btn-sm d-inline-flex align-items-center gap-2 rounded-pill px-3 py-1.5 fw-medium text-nowrap status-tab-btn flex-shrink-0 sfa-tracker-application-list-kyc-filter-btn"
          :class="kycFilterButtonClass"
          @click="toggleFlaggedFilter"
        >
          <i class="pi pi-flag-fill" style="font-size: 0.82rem;" aria-hidden="true"></i>
          <span>Flagged</span>
          <span
            v-if="kycCounts"
            class="badge rounded-pill status-tab-count"
            :class="isKycFilterActive
              ? 'bg-white bg-opacity-25 text-white'
              : (kycCounts.flagged > 0 ? 'bg-danger bg-opacity-15 text-danger' : 'bg-secondary bg-opacity-10 text-secondary')"
          >
            {{ kycCounts.flagged }}
          </span>
        </button>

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

          <Button
            v-if="canAddApplication"
            class="p-button-primary p-button-sm rounded-3 px-3 shadow-xs ms-auto fw-semibold d-inline-flex align-items-center gap-1.5 flex-shrink-0"
            aria-label="Create Application"
            @click="openCreateDialog"
          >
            <i class="pi pi-plus"></i>
            <span class="d-none d-sm-inline">Create Application</span>
            <span class="d-sm-none">Create</span>
          </Button>
        </div>

      </div>

      <!-- Widened-window notice: the date range on screen is not the default one,
           so say which range the rows belong to and offer the week back -->
      <div v-if="autoWidenLabel" class="alert alert-info d-flex align-items-start gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-application-list-widen-notice">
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

      <!-- Gene - Dec, 2, 2026: Automated KYC & Red-Flag summary alert banner with 1-click filter -->
      <div
        v-if="kycCounts && kycCounts.high > 0 && kycRiskFilter !== 'high'"
        class="alert alert-danger d-flex align-items-start gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-application-list-kyc-alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5" aria-hidden="true"></i>
        <div class="flex-grow-1">
          <strong>{{ kycCounts.high }}</strong> high-risk red-flag
          {{ kycCounts.high === 1 ? 'application' : 'applications' }} detected in this window<span v-if="kycCounts.medium > 0"> ({{ kycCounts.medium }} additional needing review)</span>.
        </div>
        <button
          type="button"
          class="btn btn-sm btn-link text-danger p-0 text-decoration-underline fw-semibold flex-shrink-0"
          @click="showHighRiskOnly"
        >
          Show Red Flags
        </button>
      </div>
      <div
        v-else-if="kycRiskFilter"
        class="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 mb-0 small rounded-3 sfa-tracker-application-list-kyc-active-notice"
      >
        <i class="pi pi-flag-fill" aria-hidden="true"></i>
        <div class="flex-grow-1">
          Showing <strong>{{ kycFilterLabel }}</strong> only.
        </div>
        <button
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold flex-shrink-0"
          @click="clearKycFilter"
        >
          Show all applications
        </button>
      </div>

      <!-- Data Table with standard inside-the-card toolbar Create button -->
      <!-- The date window is the only thing that goes upstream:
           /Applications/filter?fromDate=&toDate= answers just that window (185
           rows for August 2026 against a 5,000-row table), and the status tabs
           are then built from the statuses that response actually carries.
           Status itself stays client-side — /Applications/filter?status=Schedule
           answers 13,633 rows for a 5,000-row list, and a status-filtered
           response cannot tell an empty tab from a status the window never
           carried. -->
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
            endpoint="Applications"
            :filter-params="activeFilterParams"
            :client-filters="locationClientFilters"
            :kyc-filter="kycRiskFilter"
            client-status-filter
            server-date-filter
            :show-top-bar="false"
            :hide-create-button="false"
            :create-button-in-toolbar="false"
            hide-status-filter
            create-button-label="Create Application"
            :default-sort-order="-1"
            default-sort-field="id"
            @reset-filters="clearAllFilters"
            @select-status="onSelectStatus"
            @widen-date-range="searchAllDates"
            @created="onCreated"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, watchEffect, nextTick, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import DatePicker from 'primevue/datepicker'
import DynamicApiTable from '../components/DynamicApiTable.vue'
import { DATE_PRESETS, CUSTOM_PRESET, resolveDatePreset, currentWeekBounds } from '../utils/dateRangePresets'
import { createdRecordHiddenBy } from '../utils/createdRecordVisibility'
// Gene - Nov, 27, 2026: Import shared list date/status filter composable and date formatters (Phase 1 modular refactor)
import { useListDateFilters, useStatusTabNavigation } from '../composables/useListDateStatusFilters'
import { formatDateParam, formatLocalYmd } from '../utils/formatters'
// Gene - Nov, 28, 2026: Import centralized Status store, token normalizer, and tab builder
import { useStatusStore } from '../stores/statuses'
import { normalizeStatusToken } from '../services/status'
import { buildStatusFilterTabs } from '../utils/tableQuickStatus'
// Gene - Dec, 13, 2026: color helpers for status filter pills
import { buildStatusTabStyle, getStatusTabCountClass } from '../utils/statusColor'
// Gene - Dec, 13, 2026: City/Town -> Barangay filter controls and hierarchical navigator
import LocationFilterControls from '../components/LocationFilterControls.vue'
import LocationNavigatorPanel from '../components/LocationNavigatorPanel.vue'
import { useLocationFilter } from '../composables/useLocationFilter'
import { matchesLocationFilter } from '../utils/locationCatalog'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'

const route = useRoute()
const router = useRouter()
const apiTableRef = ref(null)
const statusStore = useStatusStore()
const menuTableSettingsStore = useMenuTableSettingsStore()
const canAddApplication = computed(() =>
  menuTableSettingsStore.getCrudPermissions({ endpoint: 'Applications', routePath: route.path }).canAdd
)

// Gene - Dec, 13, 2026: City/Town -> Barangay filter and URL query sync
const {
  selectedCity,
  selectedBarangay,
  navigatorOpen,
  hasLocationFilter,
  locationClientFilters,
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

// The Applications data spells this status as one word — an `Inprogress` row is
// what /api/Applications/filter returns, not 'In Progress' — and the status match
// is exact under client-status-filter, so the route slug has to resolve to the
// data's own spelling or the tab matches nothing. The heading keeps the two-word
// wording; only the filter value is the data's.
const APPLICATION_IN_PROGRESS = 'Inprogress'

// Default to 'This Week' on initial load to avoid fetching/rendering massive datasets at once
const selectedStatus = ref('')
// const fromDate = ref(null)
// const toDate = ref(null)
// const selectedDatePreset = ref('')

// Built from the statuses the data actually carries rather than a hand-written
// lifecycle. The old list promised In Progress / Done / Approved against a set
// whose statuses are Schedule / Duplicate / Cancelled / No Facility / No Slot,
// so three of the four tabs could never match a row. A dynamic strip cannot
// drift from the data, and picks up a new status the day the backend starts
// emitting one.
// Gene - Nov, 28, 2026: Build Application status filter tabs from centralized /api/Status (APPLICATION) merged with live row statuses
// const statusTabs = computed(() => [
//   { label: 'All Application', value: '', icon: 'pi-list' },
//   ...(apiTableRef.value?.statusVocabulary || []).map(s => ({
//     label: s.label,
//     value: s.value,
//     icon: ''
//   }))
// ])
// const statusTabs = computed(() =>
//   buildStatusFilterTabs({
//     allLabel: 'All Application',
//     apiOptions: statusStore.getOptions('APPLICATION'),
//     vocabulary: apiTableRef.value?.statusVocabulary || []
//   })
// )
// Gene - Dec, 13, 2026: hide disabled statuses from tabs even if historical rows still carry them
const statusTabs = computed(() =>
  buildStatusFilterTabs({
    allLabel: 'All Application',
    apiOptions: statusStore.getOptions('APPLICATION'),
    vocabulary: apiTableRef.value?.statusVocabulary || [],
    excludedTokens: statusStore.getDisabledTokens('APPLICATION')
  })
)

// The active value may arrive from a route slug in different casing than the
// data uses ('schedule' vs 'Schedule'), so tabs match case-insensitively.
// const isActiveTab = (value) =>
//   String(selectedStatus.value || '').trim().toLowerCase() === String(value || '').trim().toLowerCase()

// The date window is mandatory so the page never renders the whole table at
// once, but a window with nothing in it reads as "the system lost my data": at
// the time of writing the newest application is 11 days old, so the default
// week shows 0 of 5000 records. When the default window comes back empty, step
// it out until the most recent applications are in view and say so.
const DATE_FALLBACK_STEPS = [
  { preset: 'this_month', label: 'this month' },
  { preset: 'last_12_months', label: 'the last 12 months' }
]

// Gene - Nov, 27, 2026: Delegate mandatory date preset, auto-widen fallback, and status tab navigation to shared composables
// const {
//   fromDate,
//   toDate,
//   selectedDatePreset,
//   fromDatePicker,
//   autoWidenLabel,
//   focusFromDate,
//   setDateRange,
//   applyDatePreset,
//   onManualDateChange,
//   searchAllDates,
//   useDefaultWeek,
//   resetDateFilters
// } = useListDateFilters({
// Gene - Dec, 13, 2026: grab autoWidenEnabled so locateApplicationId links can pin custom date bounds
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
  // resetWatchSources: [selectedStatus]
  // Gene - Dec, 13, 2026: re-evaluate date fallback window when City/Town or Barangay changes
  resetWatchSources: [selectedStatus, selectedCity, selectedBarangay]
})

// const autoWidenStep = ref(-1)        // -1 = still on the default window
// const autoWidenEnabled = ref(true)   // a hand-picked range is never overridden
// const autoWidenLabel = ref('')

// Named for the tab in view, so a status route does not claim there were no
// applications at all when what it means is none with that status.
const autoWidenSubject = computed(() => {
  const status = String(selectedStatus.value || '').trim()
  return status ? `No ${status.toLowerCase()} applications` : 'No applications'
})

// Widen only on a settled fetch: `hasFetched` goes false for the duration of a
// request, so an in-flight window is never mistaken for an empty one.
// watchEffect(() => {
//   const table = apiTableRef.value
//   if (!table || !table.hasFetched || !autoWidenEnabled.value) return
//   const counts = table.statusCounts
//   if (!counts) return
//   if ((counts.countFor(selectedStatus.value) ?? 0) > 0) return
//   if (autoWidenStep.value >= DATE_FALLBACK_STEPS.length - 1) return
//   const next = DATE_FALLBACK_STEPS[autoWidenStep.value + 1]
//   autoWidenStep.value += 1
//   autoWidenLabel.value = next.label
//   setDateRange(next.preset)
// })

const statusCounts = computed(() => {
  if (isDedicatedStatusRoute.value) return null
  const table = apiTableRef.value
  if (!table || !table.hasFetched) return null
  return table.statusCounts || null
})

// Gene - Dec, 2, 2026: Client-side KYC risk filter state, counts, and toggle helpers
const kycRiskFilter = ref('')

const kycCounts = computed(() => {
  const table = apiTableRef.value
  if (!table || !table.hasFetched) return null
  return table.applicationKycCounts || null
})

const isKycFilterActive = computed(() => kycRiskFilter.value === 'flagged' || kycRiskFilter.value === 'high')

const kycFilterButtonClass = computed(() => {
  if (isKycFilterActive.value) {
    return 'btn-danger shadow-sm text-white'
  }
  if ((kycCounts.value?.flagged ?? 0) > 0) {
    return 'btn-light border border-danger border-opacity-50 text-danger bg-body-tertiary hover-tab'
  }
  return 'btn-light border text-secondary bg-body-tertiary hover-tab'
})

const kycFilterLabel = computed(() => {
  if (kycRiskFilter.value === 'high') return 'High-Risk Red Flag applications'
  if (kycRiskFilter.value === 'flagged') return 'Flagged KYC applications'
  return ''
})

const toggleFlaggedFilter = () => {
  kycRiskFilter.value = isKycFilterActive.value ? '' : 'flagged'
}

const showHighRiskOnly = () => {
  kycRiskFilter.value = 'high'
}

const clearKycFilter = () => {
  kycRiskFilter.value = ''
}

const isDedicatedStatusRoute = computed(() => {
  const p = route.path.toLowerCase()
  return p.includes('/in-progress') || p.includes('/done') || p.includes('/approved')
})

// Gene - Nov, 28, 2026: Pass normalizeStatusToken so 'Inprogress' and 'inprogress' match identically
// const { isActiveTab, setStatusFilter, onSelectStatus } = useStatusTabNavigation({
//   selectedStatus,
//   isDedicatedStatusRoute,
//   router,
//   basePath: '/application'
// })
const { isActiveTab, setStatusFilter, onSelectStatus } = useStatusTabNavigation({
  selectedStatus,
  isDedicatedStatusRoute,
  router,
  basePath: '/application',
  normalize: normalizeStatusToken
})

const pageTitle = computed(() => {
  if (selectedStatus.value === APPLICATION_IN_PROGRESS) return 'In Progress Applications'
  if (selectedStatus.value === 'Done') return 'Done Applications'
  if (selectedStatus.value === 'Approved') return 'Approved Applications'
  return 'All Application'
})

const pageDescription = computed(() => {
  if (selectedStatus.value === APPLICATION_IN_PROGRESS) return 'View and process customer subscription applications currently in progress.'
  if (selectedStatus.value === 'Done') return 'View completed customer subscription applications.'
  if (selectedStatus.value === 'Approved') return 'View verified and approved customer subscription applications.'
  return 'Process customer subscription applications, track status updates, and filter records.'
})

const syncStatusFromRoute = () => {
  const p = route.path.toLowerCase()
  const qStatus = String(route.query.status || '').toLowerCase()
  if (p.includes('/in-progress') || qStatus === 'in-progress' || qStatus === 'in progress' || qStatus === 'inprogress') {
    selectedStatus.value = APPLICATION_IN_PROGRESS
  } else if (p.includes('/done') || qStatus === 'done') {
    selectedStatus.value = 'Done'
  } else if (p.includes('/approved') || qStatus === 'approved') {
    selectedStatus.value = 'Approved'
  } else {
    // Any other status is one the data actually carries (e.g. 'Schedule', reached
    // from the empty-state hint); matching is case-insensitive downstream.
    selectedStatus.value = String(route.query.status || '').trim()
  }
}

watch([() => route.path, () => route.query.status], () => {
  syncStatusFromRoute()
}, { immediate: true })

// Clicking a tab filters in place. On a legacy /application/<status> route it
// also leaves that route behind, so the URL never disagrees with the tab strip.
// const setStatusFilter = (status) => {
//   if (isDedicatedStatusRoute.value) {
//     router.push(status ? { path: '/application', query: { status } } : { path: '/application' })
//     return
//   }
//   selectedStatus.value = status
// }
//
// // Picked from the empty-state hint — same destination as clicking its tab.
// const onSelectStatus = (status) => setStatusFilter(status)

// A record saved from a filtered view can land outside it: an Inprogress
// application created from the Cancelled tab or the /application/done route,
// or any application created while a past date range is pinned. The save
// succeeds and the toast says so, but the table (which keeps the page's
// filters when it refetches) shows nothing, which reads as "it was not
// saved". When the new record would be hidden, drop the filters: the list
// sorts newest first, so it becomes the first row. A record that is already
// visible leaves the user's filters alone.
const onCreated = ({ payload } = {}) => {
  const { hidden } = createdRecordHiddenBy({
    createdStatus: payload?.status,
    activeStatus: selectedStatus.value,
    fromDate: fromDate.value,
    toDate: toDate.value
  })
  const hiddenByLocation = Boolean(
    hasLocationFilter.value &&
    payload &&
    !matchesLocationFilter(payload, { city: selectedCity.value, barangay: selectedBarangay.value })
  )
  if (hiddenByLocation) {
    clearLocation()
  }
  if (!hidden) return
  clearAllFilters()
  // A dedicated /application/<status> route keeps its status from the URL, so
  // the only way back to a view that can show the record is the All page.
  if (isDedicatedStatusRoute.value) router.push({ path: '/application' })
}

// const formatDateParam = (dateVal, isEnd = false) => {
//   if (!dateVal) return undefined
//   let d = dateVal
//   if (typeof dateVal === 'string') {
//     const trimmed = dateVal.trim()
//     if (!trimmed) return undefined
//     if (trimmed.includes('T')) return trimmed
//     d = new Date(trimmed)
//   }
//   if (d instanceof Date && !isNaN(d.getTime())) {
//     if (isEnd) {
//       const endDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999)
//       return endDay.toISOString()
//     } else {
//       const startDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0)
//       return startDay.toISOString()
//     }
//   }
//   return undefined
// }
//
// const formatDisplayDate = (dateVal) => {
//   if (!dateVal) return ''
//   const d = dateVal instanceof Date ? dateVal : new Date(dateVal)
//   if (d instanceof Date && !isNaN(d.getTime())) {
//     const y = d.getFullYear()
//     const m = String(d.getMonth() + 1).padStart(2, '0')
//     const day = String(d.getDate()).padStart(2, '0')
//     return `${y}-${m}-${day}`
//   }
//   return String(dateVal)
// }
const formatDisplayDate = formatLocalYmd

const activeFilterParams = computed(() => {
  const params = {}
  let f = formatDateParam(fromDate.value, false)
  let t = formatDateParam(toDate.value, true)
  if (!f || !t) {
    const week = currentWeekBounds()
    if (!f) f = week.from.toISOString()
    if (!t) t = week.to.toISOString()
  }
  params.fromDate = f
  params.toDate = t

  // Resolved client-side by DynamicApiTable (client-status-filter), never sent
  // upstream: the date-bounded response stays whole so the tab strip, the per-tab
  // counts and the absent-status hint all see every status in the window at once.
  if (selectedStatus.value && selectedStatus.value.trim() !== '') {
    params.status = selectedStatus.value.trim()
  }
  return params
})

// const hasActiveFilter = computed(() => {
//   if (isDedicatedStatusRoute.value) {
//     return !!fromDate.value || !!toDate.value
//   }
//   return !!selectedStatus.value || !!fromDate.value || !!toDate.value
// })
//
// const activeFilterSummary = computed(() => {
//   const parts = []
//   if (!isDedicatedStatusRoute.value && selectedStatus.value) {
//     parts.push(`Status: ${selectedStatus.value}`)
//   }
//   if (fromDate.value) parts.push(`From: ${formatDisplayDate(fromDate.value)}`)
//   if (toDate.value) parts.push(`To: ${formatDisplayDate(toDate.value)}`)
//   return parts.join(' | ')
// })
// Gene - Dec, 2, 2026: Include kycRiskFilter in hasActiveFilter and activeFilterSummary
const hasActiveFilter = computed(() => {
  if (isDedicatedStatusRoute.value) {
    return !!fromDate.value || !!toDate.value || !!kycRiskFilter.value || hasLocationFilter.value
  }
  return !!selectedStatus.value || !!fromDate.value || !!toDate.value || !!kycRiskFilter.value || hasLocationFilter.value
})

const activeFilterSummary = computed(() => {
  const parts = []
  if (!isDedicatedStatusRoute.value && selectedStatus.value) {
    parts.push(`Status: ${selectedStatus.value}`)
  }
  if (selectedCity.value) parts.push(`City: ${selectedCity.value}`)
  if (selectedBarangay.value) parts.push(`Barangay: ${selectedBarangay.value}`)
  if (kycRiskFilter.value) parts.push(`KYC: ${kycRiskFilter.value}`)
  if (fromDate.value) parts.push(`From: ${formatDisplayDate(fromDate.value)}`)
  if (toDate.value) parts.push(`To: ${formatDisplayDate(toDate.value)}`)
  return parts.join(' | ')
})

// const setDateRange = (preset) => { ... }
// const applyDatePreset = (preset) => { ... }
// const searchAllDates = () => { ... }
// const useDefaultWeek = () => { ... }
// const onManualDateChange = () => { ... }
// watch([fromDate, toDate], ...)
// watch(selectedStatus, ...)
// setDateRange('this_week')

// const clearAllFilters = () => {
//   if (!isDedicatedStatusRoute.value) {
//     selectedStatus.value = ''
//   }
//   // "Cleared" dates mean the default week, never an unbounded range
//   resetDateFilters()
// }
// // Gene - Dec, 2, 2026: Reset KYC risk filter alongside status & date filters
// const clearAllFilters = () => {
//   if (!isDedicatedStatusRoute.value) {
//     selectedStatus.value = ''
//   }
//   kycRiskFilter.value = ''
//   clearLocation()
//   // "Cleared" dates mean the default week, never an unbounded range
//   resetDateFilters()
// }
// Gene - Dec, 13, 2026: honor dateFrom/dateTo or locateApplicationId query params when jumping from Job Orders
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
  const qLocateId = route.query.locateApplicationId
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
    () => route.query.locateApplicationId
  ],
  () => {
    syncLocateWindowFromRoute()
  },
  { immediate: true }
)

// Gene - Dec, 13, 2026: strip locateApplicationId, date, and search query params when filters are reset
const clearAllFilters = () => {
  if (!isDedicatedStatusRoute.value) {
    selectedStatus.value = ''
  }
  kycRiskFilter.value = ''
  clearLocation()
  resetDateFilters()

  if (router?.replace && route?.query && (
    route.query.locateApplicationId !== undefined ||
    route.query.dateFrom !== undefined ||
    route.query.fromDate !== undefined ||
    route.query.dateTo !== undefined ||
    route.query.toDate !== undefined ||
    route.query.search !== undefined ||
    route.query.q !== undefined
  )) {
    const nextQuery = { ...route.query }
    delete nextQuery.locateApplicationId
    delete nextQuery.dateFrom
    delete nextQuery.fromDate
    delete nextQuery.dateTo
    delete nextQuery.toDate
    delete nextQuery.search
    delete nextQuery.q
    router.replace({ path: route.path, query: nextQuery }).catch(() => {})
  }
}

// Gene - Nov, 28, 2026: Preload centralized /api/Status options on ApplicationList mount
onMounted(() => {
  if (!statusStore.isLoaded) {
    statusStore.loadStatuses()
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
