<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-logs sfa-audit-trail-view">
    <!-- Header + Collector Health -->
    <div class="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3 sfa-tracker-logs-header">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">{{ routeMeta.title }}</h1>
        <p class="small text-secondary mt-1 mb-0">{{ routeMeta.description }}</p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <div
          v-if="health"
          class="d-inline-flex align-items-center gap-2 px-3 py-1.5 rounded-pill border bg-body small"
          :title="healthTooltip"
        >
          <span
            class="rounded-circle flex-shrink-0"
            :class="healthDotClass"
            style="width: 8px; height: 8px;"
          ></span>
          <span class="fw-semibold">{{ healthStatusLabel }}</span>
          <span v-if="health.lastPollUtc" class="text-secondary">
            · Polled {{ formatRelativeTime(health.lastPollUtc) }}
          </span>
          <span class="text-secondary d-none d-sm-inline">
            · {{ health.trackedEntitiesCount }} tracked
          </span>
        </div>

        <Button
          type="button"
          icon="pi pi-database"
          :label="showEntitiesPanel ? 'Hide Entities' : 'Tracked Entities'"
          severity="secondary"
          outlined
          size="small"
          @click="toggleEntitiesPanel"
        />

        <Button
          type="button"
          icon="pi pi-refresh"
          label="Refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="loadingLogs || loadingSummary"
          @click="refreshAll(true)"
        />
      </div>
    </div>

    <!-- Collector Warning (when lastError is set) -->
    <div v-if="health?.lastError" class="alert alert-warning py-2 px-3 mb-0 small rounded-3 d-flex align-items-center gap-2" role="status">
      <i class="pi pi-exclamation-triangle flex-shrink-0" aria-hidden="true"></i>
      <span><strong>Audit collector notice:</strong> {{ health.lastError }}</span>
    </div>

    <!-- Tracked Entities Panel -->
    <div v-if="showEntitiesPanel" class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
        <div class="fw-bold small text-body d-flex align-items-center gap-2">
          <i class="pi pi-sitemap text-primary" aria-hidden="true"></i>
          <span>CDC Tracked Entities</span>
        </div>
        <span class="small text-secondary" v-if="health">
          Poll every {{ health.pollIntervalSeconds }}s · batch {{ health.batchSize }} · {{ health.totalCapturedSinceStart }} since start
        </span>
      </div>

      <div v-if="loadingEntities" class="small text-secondary py-2">Loading tracked entity status...</div>
      <div v-else class="row g-2">
        <div v-for="ent in trackedEntities" :key="ent.entityName" class="col-12 col-sm-6 col-lg-4">
          <button
            type="button"
            class="w-100 text-start border rounded-3 p-2.5 bg-body-tertiary bg-opacity-25 hover-entity-card"
            :class="{ 'border-primary': selectedEntities.includes(ent.entityName) }"
            @click="toggleSummaryCardFilter('entity', ent.entityName)"
          >
            <div class="d-flex align-items-center justify-content-between gap-2">
              <span class="fw-semibold small text-body">{{ formatAuditEntityLabel(ent.entityName) }}</span>
              <span
                class="badge rounded-pill"
                :class="ent.checkpointInitialized ? 'bg-success bg-opacity-10 text-success' : 'bg-secondary bg-opacity-10 text-secondary'"
                style="font-size: 0.68rem;"
              >
                {{ ent.checkpointInitialized ? 'Active' : 'Pending' }}
              </span>
            </div>
            <div class="text-secondary font-monospace mt-0.5" style="font-size: 0.72rem;">{{ ent.tableName }}</div>
            <div class="d-flex align-items-center justify-content-between gap-2 mt-1.5" style="font-size: 0.75rem;">
              <span class="fw-medium text-body">{{ ent.totalEvents }} events</span>
              <span class="text-secondary">
                {{ ent.lastSyncedAtUtc ? formatManilaDateTime(ent.lastSyncedAtUtc) : 'No sync yet' }}
              </span>
            </div>
          </button>
        </div>
      </div>
    </div>

    <!-- KPI Summary Strip -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2">
          <span class="small fw-bold text-uppercase text-secondary">Audit Summary</span>
          <span class="badge rounded-pill bg-secondary bg-opacity-10 text-body">{{ summaryTotalCount }} events</span>
        </div>

        <div class="btn-group btn-group-sm" role="group" aria-label="Group summary counts">
          <button
            type="button"
            class="btn"
            :class="summaryGroupBy === 'entity' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="setSummaryGroupBy('entity')"
          >
            By Entity
          </button>
          <button
            type="button"
            class="btn"
            :class="summaryGroupBy === 'source' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="setSummaryGroupBy('source')"
          >
            By Source
          </button>
        </div>
      </div>

      <div v-if="loadingSummary && summaryItems.length === 0" class="d-flex gap-2 overflow-x-auto pb-1">
        <div v-for="n in 4" :key="n" class="border rounded-3 p-2.5 flex-shrink-0" style="min-width: 170px;">
          <div class="skeleton-box rounded-2 mb-2" style="width: 65%; height: 12px;"></div>
          <div class="skeleton-box rounded-2" style="width: 45%; height: 18px;"></div>
        </div>
      </div>

      <div v-else-if="summaryItems.length > 0" class="d-flex flex-wrap gap-2">
        <button
          v-for="card in summaryItems"
          :key="card.key || 'unknown'"
          type="button"
          class="border rounded-3 px-3 py-2 text-start bg-body sfa-audit-kpi-card"
          :class="{ 'sfa-audit-kpi-active border-primary bg-primary bg-opacity-10': isSummaryCardSelected(card.key) }"
          @click="toggleSummaryCardFilter(summaryGroupBy, card.key)"
        >
          <div class="small fw-semibold text-body text-truncate">
            {{ formatSummaryCardLabel(card.key) }}
          </div>
          <div class="d-flex align-items-baseline gap-2 mt-0.5">
            <span class="fs-5 fw-bold text-body">{{ card.count }}</span>
            <span class="text-secondary" style="font-size: 0.72rem;">
              <span class="text-success">+{{ card.createCount }}</span>
              · <span class="text-primary">~{{ card.updateCount }}</span>
              <template v-if="card.deleteCount > 0"> · <span class="text-danger">-{{ card.deleteCount }}</span></template>
            </span>
          </div>
        </button>
      </div>
      <div v-else class="small text-secondary">No summary counts match the active date/entity filter.</div>
    </div>

    <!-- Main Filters & Table Card -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-logs-card">
      <!-- Filter Controls -->
      <div class="d-flex flex-column gap-2.5 pb-2 border-bottom sfa-tracker-logs-filters">
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-6 col-xl-3">
            <MultiSelect
              v-model="selectedEntities"
              :options="entitySelectOptions"
              option-label="label"
              option-value="value"
              placeholder="All Entities"
              :max-selected-labels="2"
              display="chip"
              filter
              size="small"
              class="w-100"
              aria-label="Filter by entities"
            />
          </div>

          <div class="col-6 col-md-3 col-xl-2">
            <Select
              v-model="selectedAction"
              :options="actionSelectOptions"
              option-label="label"
              option-value="value"
              placeholder="All Actions"
              show-clear
              size="small"
              class="w-100"
              aria-label="Filter by action"
            />
          </div>

          <div class="col-6 col-md-3 col-xl-2">
            <Select
              v-model="selectedSource"
              :options="sourceSelectOptions"
              option-label="label"
              option-value="value"
              placeholder="All Sources"
              show-clear
              size="small"
              class="w-100"
              aria-label="Filter by source"
            />
          </div>

          <div class="col-12 col-md-6 col-xl-2">
            <Select
              v-model="actorEmailInput"
              :options="actorEmailOptions"
              option-label="label"
              option-value="value"
              editable
              filter
              show-clear
              placeholder="Actor email..."
              size="small"
              class="w-100"
              aria-label="Filter by actor email"
            />
          </div>

          <div class="col-12 col-md-6 col-xl-3">
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-search" style="font-size: 0.75rem;"></i>
              </span>
              <input
                v-model="searchInput"
                type="text"
                class="form-control border-start-0 shadow-none"
                placeholder="Search ID, key, actor, value..."
                aria-label="Search audit logs"
              />
              <button v-if="searchInput" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="searchInput = ''">
                <i class="pi pi-times" style="font-size: 0.72rem;"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          <div class="input-group input-group-sm" style="width: 195px;">
            <span class="input-group-text bg-body text-secondary" style="font-size: 0.75rem;">Field</span>
            <input
              v-model="fieldInput"
              type="text"
              class="form-control shadow-none"
              placeholder="e.g. Status"
              aria-label="Filter by field name"
            />
          </div>

          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary fw-semibold text-nowrap">From:</span>
            <DatePicker
              ref="fromDatePicker"
              v-model="fromDate"
              show-icon
              icon-display="input"
              size="small"
              date-format="yy-mm-dd"
              placeholder="From Date"
              class="date-filter-picker"
              @update:model-value="onManualDateChange"
            />
          </div>

          <div class="d-flex align-items-center gap-2">
            <span class="small text-secondary fw-semibold text-nowrap">To:</span>
            <DatePicker
              v-model="toDate"
              show-icon
              icon-display="input"
              size="small"
              date-format="yy-mm-dd"
              placeholder="To Date"
              class="date-filter-picker"
              @update:model-value="onManualDateChange"
            />
          </div>

          <div class="d-flex align-items-center gap-1.5 flex-wrap">
            <button
              v-for="preset in DATE_PRESETS"
              :key="preset.id"
              type="button"
              class="btn-date-preset"
              :class="{ active: selectedDatePreset === preset.id }"
              @click="applyDatePreset(preset.id)"
            >
              {{ preset.label }}
            </button>
          </div>

          <Button
            v-if="hasAnyFilter"
            type="button"
            icon="pi pi-filter-slash"
            label="Clear Filters"
            severity="secondary"
            text
            size="small"
            class="ms-auto"
            @click="clearAllFilters"
          />
        </div>
      </div>

      <!-- Error Alert -->
      <div v-if="logsError" class="alert alert-danger py-2 px-3 mb-0 d-flex align-items-center justify-content-between gap-2 small" role="alert">
        <span>{{ logsError }}</span>
        <Button type="button" label="Retry" size="small" severity="danger" outlined @click="fetchLogs({ fresh: true })" />
      </div>

      <!-- Server-Paginated Audit Table -->
      <DataTable
        v-model:expandedRows="expandedRows"
        :value="logs"
        data-key="id"
        lazy
        paginator
        :rows="pageSize"
        :first="(pageNumber - 1) * pageSize"
        :total-records="totalCount"
        :rows-per-page-options="[25, 50, 100]"
        :loading="loadingLogs"
        :sort-field="sortBy"
        :sort-order="sortDir === 'asc' ? 1 : -1"
        scrollable
        scroll-height="60vh"
        size="small"
        class="sfa-audit-logs-table"
        @page="onPage"
        @sort="onSort"
      >
        <template #empty>
          <div class="p-5 text-center text-secondary small">
            <i class="pi pi-history d-block mb-2" style="font-size: 1.75rem; opacity: 0.45;" aria-hidden="true"></i>
            {{ loadingLogs ? 'Loading audit events...' : 'No audit events match your filters.' }}
          </div>
        </template>

        <Column expander style="width: 3rem;" />

        <Column field="occurredAtUtc" header="Occurred" sortable style="min-width: 11.5rem;">
          <template #body="{ data }">
            <div :title="formatManilaDateTime(data.occurredAtUtc, { includeSeconds: true })">
              <div class="small fw-medium text-body">{{ formatRelativeTime(data.occurredAtUtc) }}</div>
              <div class="text-secondary" style="font-size: 0.72rem;">{{ formatManilaDateTime(data.occurredAtUtc) }}</div>
            </div>
          </template>
        </Column>

        <Column field="entityName" header="Entity" style="min-width: 9rem;">
          <template #body="{ data }">
            <span class="badge rounded-pill bg-secondary bg-opacity-10 text-body border border-secondary border-opacity-25">
              {{ formatAuditEntityLabel(data.entityName) }}
            </span>
          </template>
        </Column>

        <Column header="Record" style="min-width: 10rem;">
          <template #body="{ data }">
            <button
              type="button"
              class="btn btn-link btn-sm p-0 text-start text-decoration-none"
              @click="openRowHistory(data)"
            >
              <div class="fw-semibold text-primary">#{{ data.recordId }}</div>
              <div v-if="data.recordKey" class="font-monospace text-secondary" style="font-size: 0.72rem;">
                {{ data.recordKey }}
              </div>
            </button>
          </template>
        </Column>

        <Column field="action" header="Action" sortable style="min-width: 6.5rem;">
          <template #body="{ data }">
            <span
              class="badge rounded-pill border d-inline-flex align-items-center gap-1"
              :class="formatAuditAction(data.action).badgeClass"
            >
              <i :class="['pi', formatAuditAction(data.action).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
              <span>{{ formatAuditAction(data.action).label }}</span>
            </span>
          </template>
        </Column>

        <Column header="Changed Fields" style="min-width: 14rem;">
          <template #body="{ data }">
            <div class="d-flex flex-wrap align-items-center gap-1">
              <span
                v-for="f in previewChangedFields(data.changedFields)"
                :key="f"
                class="badge bg-body-tertiary text-body border fw-normal"
                style="font-size: 0.72rem;"
              >
                {{ formatAuditFieldName(f) }}
              </span>
              <span
                v-if="(data.changedFields?.length || 0) > 3"
                class="badge bg-secondary bg-opacity-10 text-secondary"
                style="font-size: 0.72rem;"
              >
                +{{ data.changedFields.length - 3 }} more
              </span>
              <span v-if="!data.changedFields?.length" class="small text-secondary">—</span>
            </div>
          </template>
        </Column>

        <Column field="actorEmail" header="Actor" sortable style="min-width: 12rem;">
          <template #body="{ data }">
            <div class="small fw-medium text-body text-truncate" style="max-width: 13rem;">
              {{ formatLogActor(data).primary }}
            </div>
            <div v-if="formatLogActor(data).secondary" class="text-secondary text-truncate" style="font-size: 0.72rem; max-width: 13rem;">
              {{ formatLogActor(data).secondary }}
            </div>
          </template>
        </Column>

        <Column field="source" header="Source" sortable style="min-width: 9rem;">
          <template #body="{ data }">
            <span
              class="badge rounded-pill border d-inline-flex align-items-center gap-1"
              :class="formatAuditSource(data.source).badgeClass"
            >
              <i :class="['pi', formatAuditSource(data.source).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
              <span>{{ formatAuditSource(data.source).label }}</span>
            </span>
          </template>
        </Column>

        <Column header="" style="width: 4.5rem;" align-frozen="right" frozen class="frozen-actions-col">
          <template #body="{ data }">
            <Button
              type="button"
              icon="pi pi-history"
              severity="secondary"
              text
              rounded
              size="small"
              v-tooltip.top="'Open record history'"
              aria-label="Open record history"
              @click="openRowHistory(data)"
            />
          </template>
        </Column>

        <template #expansion="{ data }">
          <div class="p-3 bg-body-tertiary bg-opacity-25 border-top d-flex flex-column gap-2.5">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small">
              <div class="d-flex flex-wrap align-items-center gap-3 text-secondary">
                <span><strong>Capture:</strong> {{ data.captureMethod || '—' }}</span>
                <span v-if="data.ipAddress"><strong>IP:</strong> <span class="font-monospace">{{ data.ipAddress }}</span></span>
                <span v-if="data.secondaryKey"><strong>Secondary Key:</strong> <span class="font-monospace">{{ data.secondaryKey }}</span></span>
              </div>
              <Button
                type="button"
                label="Open Record History"
                icon="pi pi-history"
                size="small"
                outlined
                @click="openRowHistory(data)"
              />
            </div>

            <div v-if="diffEntriesFor(data).length > 0" class="border rounded-3 overflow-hidden bg-body">
              <table class="table table-sm mb-0 align-middle">
                <thead class="table-light">
                  <tr class="small text-secondary">
                    <th class="ps-3" style="width: 26%;">Field</th>
                    <th style="width: 37%;">Old Value</th>
                    <th class="pe-3" style="width: 37%;">New Value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="diff in diffEntriesFor(data)" :key="diff.field" class="small">
                    <td class="ps-3 fw-medium text-secondary">{{ diff.label }}</td>
                    <td>
                      <span class="d-inline-flex align-items-center gap-1 text-secondary text-decoration-line-through text-break" :title="diff.oldFull">
                        <span
                          v-if="diff.oldSwatch"
                          class="rounded-circle border flex-shrink-0"
                          :style="{ width: '10px', height: '10px', backgroundColor: diff.oldSwatch }"
                        ></span>
                        <span>{{ diff.oldText }}</span>
                      </span>
                    </td>
                    <td class="pe-3">
                      <span class="d-inline-flex align-items-center gap-1 px-1.5 py-0.5 rounded bg-success bg-opacity-10 text-body fw-medium text-break" :title="diff.newFull">
                        <span
                          v-if="diff.newSwatch"
                          class="rounded-circle border flex-shrink-0"
                          :style="{ width: '10px', height: '10px', backgroundColor: diff.newSwatch }"
                        ></span>
                        <span>{{ diff.newText }}</span>
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-else class="small text-secondary fst-italic">No field changes recorded on this event.</div>
          </div>
        </template>
      </DataTable>
    </div>

    <AuditHistoryDrawer
      v-model:open="drawerState.open"
      :entity="drawerState.entity"
      :record-id="drawerState.recordId"
      :record-key="drawerState.recordKey"
      :title="drawerState.title"
      @close="drawerState.open = false"
    />
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: global Audit Trail explorer powered by /api/v2/AuditLogs
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import MultiSelect from 'primevue/multiselect'
import Select from 'primevue/select'
import AuditHistoryDrawer from '../components/AuditHistoryDrawer.vue'
import { useUserStore } from '../stores/users'
import { useListDateFilters } from '../composables/useListDateStatusFilters'
import { DATE_PRESETS } from '../utils/dateRangePresets'
import {
  getAuditEntities,
  getAuditHealth,
  getAuditLogs,
  getAuditSummary
} from '../services/auditLogs'
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  AUDIT_SOURCES,
  extractAuditDiffEntries,
  formatAuditAction,
  formatAuditEntityLabel,
  formatAuditFieldName,
  formatAuditSource,
  formatLogActor,
  formatManilaDateTime,
  formatRelativeTime
} from '../utils/auditTrail'

const route = useRoute()
const userStore = useUserStore()

const routeMetaMap = {
  '/logs/audit-trail': {
    title: 'All Audit Trail',
    description: 'Every create, update, and delete captured across SwitchFiber modules, newest first.'
  },
  '/logs/audit-trail/by-date': {
    title: 'Audit Trail by Transaction Date',
    description: 'Recorded changes filtered by date range in Asia/Manila time.'
  },
  '/logs/audit-trail/by-entity': {
    title: 'Audit Trail by Entity',
    description: 'Inspect changes narrowed to one or more SwitchFiber entities and dates.'
  },
  '/logs/audit-trail/by-user': {
    title: 'Audit Trail by User',
    description: 'Track changes made by a specific admin user or technician across modules.'
  }
}

const routeMeta = computed(() => routeMetaMap[route.path] || routeMetaMap['/logs/audit-trail'])

// Health + tracked entities
const health = ref(null)
const trackedEntities = ref([])
const loadingEntities = ref(false)
const showEntitiesPanel = ref(false)

const healthDotClass = computed(() => {
  if (!health.value?.enabled) return 'bg-secondary'
  if (health.value?.lastError) return 'bg-warning'
  return 'bg-success'
})

const healthStatusLabel = computed(() => {
  if (!health.value?.enabled) return 'CDC Paused'
  if (health.value?.lastError) return 'Collector Warning'
  return 'CDC Live'
})

const healthTooltip = computed(() => {
  if (!health.value) return ''
  const poll = health.value.lastPollUtc ? formatManilaDateTime(health.value.lastPollUtc, { includeSeconds: true }) : 'Never'
  return `Last poll: ${poll} | Duration: ${health.value.lastPollDurationMs}ms | Interval: ${health.value.pollIntervalSeconds}s`
})

// Filters & pagination
const selectedEntities = ref([])
const selectedAction = ref(null)
const selectedSource = ref(null)
const actorEmailInput = ref('')
const fieldInput = ref('')
const searchInput = ref('')

const {
  fromDate,
  toDate,
  selectedDatePreset,
  fromDatePicker,
  applyDatePreset,
  onManualDateChange,
  resetDateFilters
} = useListDateFilters({
  defaultPreset: '',
  mandatoryDate: false
})

const pageNumber = ref(1)
const pageSize = ref(50)
const totalCount = ref(0)
const sortBy = ref('occurredAtUtc')
const sortDir = ref('desc')
const expandedRows = ref({})

// Data
const logs = ref([])
const loadingLogs = ref(false)
const logsError = ref('')

const summaryGroupBy = ref('entity')
const summaryItems = ref([])
const loadingSummary = ref(false)

const drawerState = ref({
  open: false,
  entity: '',
  recordId: '',
  recordKey: '',
  title: ''
})

let logsReqSeq = 0
let summaryReqSeq = 0
let debounceTimer = null

const entitySelectOptions = computed(() =>
  AUDIT_ENTITIES.map(e => ({ label: formatAuditEntityLabel(e), value: e }))
)
const actionSelectOptions = computed(() =>
  AUDIT_ACTIONS.map(a => ({ label: a, value: a }))
)
const sourceSelectOptions = computed(() =>
  AUDIT_SOURCES.map(s => ({ label: formatAuditSource(s).label, value: s }))
)
const actorEmailOptions = computed(() => {
  const seen = new Set()
  const out = []
  for (const u of userStore.users || []) {
    const email = String(u?.userEmail || u?.email || '').trim()
    if (!email || seen.has(email.toLowerCase())) continue
    seen.add(email.toLowerCase())
    const name = [u.fname, u.lname].filter(Boolean).join(' ')
    out.push({
      value: email,
      label: name ? `${name} - ${email}` : email
    })
  }
  return out.sort((a, b) => a.label.localeCompare(b.label))
})

const summaryTotalCount = computed(() =>
  summaryItems.value.reduce((sum, item) => sum + Number(item?.count || 0), 0)
)

const hasAnyFilter = computed(() => Boolean(
  selectedEntities.value.length > 0 ||
  selectedAction.value ||
  selectedSource.value ||
  String(actorEmailInput.value || '').trim() ||
  fieldInput.value.trim() ||
  searchInput.value.trim() ||
  fromDate.value ||
  toDate.value
))

const buildSharedFilterParams = () => ({
  entities: selectedEntities.value.length > 0 ? selectedEntities.value : undefined,
  action: selectedAction.value || undefined,
  source: selectedSource.value || undefined,
  actorEmail: String(actorEmailInput.value || '').trim() || undefined,
  field: fieldInput.value.trim() || undefined,
  fromDate: fromDate.value || undefined,
  toDate: toDate.value || undefined,
  search: searchInput.value.trim() || undefined
})

const fetchLogs = async ({ fresh = false } = {}) => {
  const seq = ++logsReqSeq
  loadingLogs.value = true
  logsError.value = ''
  try {
    const res = await getAuditLogs({
      ...buildSharedFilterParams(),
      pageNumber: pageNumber.value,
      pageSize: pageSize.value,
      sortBy: sortBy.value,
      sortDir: sortDir.value,
      fresh
    })
    if (seq !== logsReqSeq) return
    logs.value = Array.isArray(res?.items) ? res.items : []
    totalCount.value = Number(res?.totalCount ?? logs.value.length)
  } catch (err) {
    if (seq !== logsReqSeq) return
    logsError.value = err?.message || 'Unable to load audit logs.'
  } finally {
    if (seq === logsReqSeq) loadingLogs.value = false
  }
}

const fetchSummary = async () => {
  const seq = ++summaryReqSeq
  loadingSummary.value = true
  try {
    const entityFilter = selectedEntities.value.length === 1 ? selectedEntities.value[0] : undefined
    const res = await getAuditSummary({
      groupBy: summaryGroupBy.value,
      entity: summaryGroupBy.value === 'source' ? entityFilter : undefined,
      fromDate: fromDate.value || undefined,
      toDate: toDate.value || undefined
    })
    if (seq !== summaryReqSeq) return
    summaryItems.value = Array.isArray(res) ? res : []
  } catch {
    if (seq === summaryReqSeq) summaryItems.value = []
  } finally {
    if (seq === summaryReqSeq) loadingSummary.value = false
  }
}

const fetchHealth = async () => {
  try {
    health.value = await getAuditHealth()
  } catch {
    // non-fatal status pill
  }
}

const fetchTrackedEntities = async () => {
  loadingEntities.value = true
  try {
    const res = await getAuditEntities()
    trackedEntities.value = Array.isArray(res) ? res : []
  } catch {
    trackedEntities.value = []
  } finally {
    loadingEntities.value = false
  }
}

const toggleEntitiesPanel = () => {
  showEntitiesPanel.value = !showEntitiesPanel.value
  if (showEntitiesPanel.value && trackedEntities.value.length === 0) {
    fetchTrackedEntities()
  }
}

const refreshAll = (fresh = false) => {
  fetchLogs({ fresh })
  fetchSummary()
  fetchHealth()
  if (showEntitiesPanel.value) fetchTrackedEntities()
}

const setSummaryGroupBy = (groupBy) => {
  if (summaryGroupBy.value === groupBy) return
  summaryGroupBy.value = groupBy
  fetchSummary()
}

const formatSummaryCardLabel = (key) => {
  if (!key) return 'Unknown'
  return summaryGroupBy.value === 'source' ? formatAuditSource(key).label : formatAuditEntityLabel(key)
}

const isSummaryCardSelected = (key) => {
  if (!key) return false
  if (summaryGroupBy.value === 'source') return selectedSource.value === key
  return selectedEntities.value.length === 1 && selectedEntities.value[0] === key
}

const toggleSummaryCardFilter = (kind, key) => {
  if (!key) return
  pageNumber.value = 1
  if (kind === 'source') {
    selectedSource.value = selectedSource.value === key ? null : key
    return
  }
  const alreadyOnly = selectedEntities.value.length === 1 && selectedEntities.value[0] === key
  selectedEntities.value = alreadyOnly ? [] : [key]
}

const onPage = (event) => {
  pageNumber.value = Number(event?.page ?? 0) + 1
  pageSize.value = Number(event?.rows || 50)
  expandedRows.value = {}
  fetchLogs()
}

const onSort = (event) => {
  sortBy.value = event?.sortField || 'occurredAtUtc'
  sortDir.value = event?.sortOrder === 1 ? 'asc' : 'desc'
  pageNumber.value = 1
  fetchLogs()
}

const clearAllFilters = () => {
  selectedEntities.value = []
  selectedAction.value = null
  selectedSource.value = null
  actorEmailInput.value = ''
  fieldInput.value = ''
  searchInput.value = ''
  resetDateFilters()
}

const openRowHistory = (row) => {
  if (!row?.entityName || !row?.recordId) return
  drawerState.value = {
    open: true,
    entity: row.entityName,
    recordId: String(row.recordId),
    recordKey: row.recordKey ? String(row.recordKey) : '',
    title: `${formatAuditEntityLabel(row.entityName)} #${row.recordId}`
  }
}

const diffEntriesFor = (item) => extractAuditDiffEntries(item)
const previewChangedFields = (fields) => (Array.isArray(fields) ? fields.slice(0, 3) : [])

// Seed date range before setting up filter watchers so initial mount fetches once
if (route.path === '/logs/audit-trail/by-date' && !fromDate.value && !toDate.value) {
  applyDatePreset('this_month')
}

// Immediate reload for discrete selectors & date changes
watch(
  [selectedEntities, selectedAction, selectedSource, fromDate, toDate],
  () => {
    pageNumber.value = 1
    expandedRows.value = {}
    fetchLogs()
    fetchSummary()
  },
  { deep: true }
)

// Debounced reload for text inputs
watch([actorEmailInput, fieldInput, searchInput], () => {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    pageNumber.value = 1
    expandedRows.value = {}
    fetchLogs()
  }, 350)
})

watch(
  () => route.path,
  (path) => {
    if (path === '/logs/audit-trail/by-date' && !fromDate.value && !toDate.value) {
      applyDatePreset('this_month')
    }
  }
)

onMounted(() => {
  refreshAll(false)
  if (!userStore.users || userStore.users.length === 0) {
    userStore.fetchUsers().catch(() => {})
  }
})
</script>

<style scoped>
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

.sfa-audit-kpi-card {
  min-width: 155px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.1s ease;
}

.sfa-audit-kpi-card:hover {
  border-color: var(--bs-primary) !important;
}

.hover-entity-card {
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.hover-entity-card:hover {
  border-color: var(--bs-primary) !important;
}
</style>
