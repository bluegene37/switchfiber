<template>
  <Drawer
    :visible="open"
    position="right"
    :style="{ width: '96vw', maxWidth: '720px' }"
    :block-scroll="true"
    :dismissable="true"
    class="sfa-audit-history-drawer"
    @update:visible="onVisibleChange"
  >
    <template #header>
      <div class="d-flex align-items-center justify-content-between gap-2 w-100 pe-2 min-w-0">
        <div class="d-flex align-items-center gap-2 min-w-0">
          <i class="pi pi-history text-primary flex-shrink-0" aria-hidden="true"></i>
          <div class="min-w-0">
            <div class="fw-bold text-body text-truncate">{{ resolvedTitle }}</div>
            <div class="d-flex flex-wrap align-items-center gap-1.5 mt-0.5">
              <span v-if="entity" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25 small">
                {{ formatAuditEntityLabel(entity) }}
              </span>
              <span v-if="effectiveRecordKey" class="badge rounded-pill bg-body-tertiary text-body font-monospace border small">
                {{ effectiveRecordKey }}
              </span>
            </div>
          </div>
        </div>
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="activeLoading"
          v-tooltip.left="'Fetch latest audit events'"
          aria-label="Refresh audit history"
          @click="refreshActiveTab"
        />
      </div>
    </template>

    <div class="d-flex flex-column gap-3 sfa-audit-drawer-body">
      <!-- Origin Summary Card -->
      <div v-if="origin" class="card border rounded-3 bg-body-tertiary bg-opacity-50 p-3 sfa-audit-origin-card">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <span class="small fw-bold text-uppercase text-secondary tracking-wide">Record Origin</span>
          <span
            class="badge rounded-pill border d-inline-flex align-items-center gap-1"
            :class="originSourceMeta.badgeClass"
          >
            <i :class="['pi', originSourceMeta.icon]" style="font-size: 0.7rem;" aria-hidden="true"></i>
            <span>{{ originSourceMeta.label }}</span>
          </span>
        </div>

        <div class="row g-2 small">
          <div class="col-12 col-sm-6">
            <div class="text-secondary" style="font-size: 0.75rem;">Created By</div>
            <div class="fw-semibold text-body text-truncate">{{ originActor.primary }}</div>
            <div v-if="originActor.secondary" class="text-secondary text-truncate" style="font-size: 0.75rem;">
              {{ originActor.secondary }}
            </div>
          </div>
          <div class="col-12 col-sm-6">
            <div class="text-secondary" style="font-size: 0.75rem;">Created At</div>
            <div class="fw-medium text-body">{{ formatManilaDateTime(origin.createdAt, { assumeUtc: false }) }}</div>
            <div v-if="origin.createdAt" class="text-secondary" style="font-size: 0.75rem;">
              {{ formatRelativeTime(origin.createdAt, { assumeUtc: false }) }}
            </div>
          </div>

          <div v-if="origin.lastModifiedAt || origin.lastModifiedBy || origin.lastModifiedByName" class="col-12 col-sm-6">
            <div class="text-secondary" style="font-size: 0.75rem;">Last Modified</div>
            <div class="fw-medium text-body text-truncate">
              {{ origin.lastModifiedByName || origin.lastModifiedBy || '—' }}
            </div>
            <div v-if="origin.lastModifiedAt" class="text-secondary" style="font-size: 0.75rem;">
              {{ formatManilaDateTime(origin.lastModifiedAt, { assumeUtc: false }) }}
            </div>
          </div>

          <div v-if="origin.assignedBy || origin.assignedAt" class="col-12 col-sm-6">
            <div class="text-secondary" style="font-size: 0.75rem;">Assigned By / At</div>
            <div class="fw-medium text-body text-truncate">{{ origin.assignedBy || '—' }}</div>
            <div v-if="origin.assignedAt" class="text-secondary" style="font-size: 0.75rem;">
              {{ formatManilaDateTime(origin.assignedAt, { assumeUtc: false }) }}
            </div>
          </div>
        </div>

        <div
          v-if="origin.fromLegacyColumns && recordState.items.length === 0 && !recordState.loading"
          class="alert alert-info py-2 px-2.5 mt-2 mb-0 d-flex align-items-center gap-2 small rounded-3"
          role="status"
        >
          <i class="pi pi-info-circle flex-shrink-0" aria-hidden="true"></i>
          <span>Created prior to field-level audit tracking; future edits will appear below.</span>
        </div>
      </div>

      <!-- Record History vs Full Lifecycle Tabs -->
      <div v-if="effectiveRecordKey" class="btn-group btn-group-sm w-100 sfa-audit-tabs" role="tablist" aria-label="Audit history views">
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'record'"
          class="btn d-inline-flex align-items-center justify-content-center gap-2"
          :class="activeTab === 'record' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchTab('record')"
        >
          <span>Record History</span>
          <span
            v-if="recordState.loaded"
            class="badge rounded-pill"
            :class="activeTab === 'record' ? 'bg-white bg-opacity-25 text-white' : 'bg-secondary bg-opacity-15 text-secondary'"
          >
            {{ recordState.totalCount }}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'timeline'"
          class="btn d-inline-flex align-items-center justify-content-center gap-2"
          :class="activeTab === 'timeline' ? 'btn-primary' : 'btn-outline-secondary'"
          @click="switchTab('timeline')"
        >
          <span>Full Lifecycle Timeline</span>
          <span
            v-if="timelineState.loaded"
            class="badge rounded-pill"
            :class="activeTab === 'timeline' ? 'bg-white bg-opacity-25 text-white' : 'bg-secondary bg-opacity-15 text-secondary'"
          >
            {{ timelineState.totalCount }}
          </span>
        </button>
      </div>

      <!-- Filter Bar -->
      <div class="d-flex flex-column gap-2 p-2.5 border rounded-3 bg-body sfa-audit-filters">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="btn-group btn-group-sm" role="group" aria-label="Filter by action">
            <button
              v-for="act in actionOptions"
              :key="act.value"
              type="button"
              class="btn"
              :class="filters.action === act.value ? 'btn-primary' : 'btn-outline-secondary'"
              :aria-pressed="filters.action === act.value"
              @click="setActionFilter(act.value)"
            >
              {{ act.label }}
            </button>
          </div>

          <button
            type="button"
            class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
            @click="toggleSortDir"
          >
            <i :class="['pi', filters.sortDir === 'desc' ? 'pi-sort-amount-down' : 'pi-sort-amount-up-alt']" style="font-size: 0.75rem;" aria-hidden="true"></i>
            <span>{{ filters.sortDir === 'desc' ? 'Newest' : 'Oldest' }}</span>
          </button>
        </div>

        <div class="row g-2">
          <div :class="activeTab === 'record' ? 'col-12 col-sm-6' : 'col-12'">
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-search" style="font-size: 0.75rem;"></i>
              </span>
              <input
                v-model="filters.search"
                type="text"
                class="form-control border-start-0 shadow-none"
                placeholder="Search actor, field, value..."
                aria-label="Search audit events"
              />
              <button v-if="filters.search" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="filters.search = ''">
                <i class="pi pi-times" style="font-size: 0.72rem;"></i>
              </button>
            </div>
          </div>

          <div v-if="activeTab === 'record'" class="col-12 col-sm-6">
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-filter" style="font-size: 0.75rem;"></i>
              </span>
              <input
                v-model="filters.field"
                type="text"
                class="form-control border-start-0 shadow-none"
                placeholder="Filter by field name..."
                aria-label="Filter by changed field"
              />
              <button v-if="filters.field" type="button" class="btn btn-outline-secondary" aria-label="Clear field filter" @click="filters.field = ''">
                <i class="pi pi-times" style="font-size: 0.72rem;"></i>
              </button>
            </div>
          </div>
        </div>

        <div v-if="activeTab === 'record' && quickFieldChips.length > 0" class="d-flex flex-wrap align-items-center gap-1">
          <span class="text-secondary me-1" style="font-size: 0.72rem;">Quick fields:</span>
          <button
            v-for="chip in quickFieldChips"
            :key="chip"
            type="button"
            class="btn btn-sm py-0 px-2 rounded-pill"
            style="font-size: 0.72rem;"
            :class="isFieldChipActive(chip) ? 'btn-primary' : 'btn-outline-secondary'"
            @click="toggleFieldChip(chip)"
          >
            {{ chip }}
          </button>
        </div>
      </div>

      <!-- Error State -->
      <div v-if="activeError" class="alert alert-danger py-2 px-3 mb-0 d-flex align-items-center justify-content-between gap-2 small" role="alert">
        <span>{{ activeError }}</span>
        <Button type="button" label="Retry" size="small" severity="danger" outlined @click="refreshActiveTab" />
      </div>

      <!-- Initial Loading Skeleton -->
      <div v-if="activeLoading && activeItems.length === 0" class="d-flex flex-column gap-2">
        <div v-for="n in 3" :key="n" class="border rounded-3 p-3 d-flex flex-column gap-2">
          <div class="skeleton-box rounded-2" style="width: 45%; height: 14px;"></div>
          <div class="skeleton-box rounded-2" style="width: 85%; height: 12px;"></div>
          <div class="skeleton-box rounded-2" style="width: 65%; height: 12px;"></div>
        </div>
      </div>

      <!-- Empty State -->
      <div
        v-else-if="!activeLoading && !activeError && activeItems.length === 0"
        class="border rounded-3 p-4 text-center text-secondary small bg-body-tertiary bg-opacity-25"
      >
        <i class="pi pi-history d-block mb-2" style="font-size: 1.5rem; opacity: 0.45;" aria-hidden="true"></i>
        <div class="fw-medium text-body mb-1">No audit events found</div>
        <div>
          {{ hasActiveFilters ? 'Try clearing one or more filters above.' : 'No field-level edits have been captured yet for this record.' }}
        </div>
      </div>

      <!-- Timeline Events -->
      <div v-else class="d-flex flex-column gap-2.5 sfa-audit-timeline-list">
        <div
          v-for="item in activeItems"
          :key="`${item.id}-${item.entityName}-${item.recordId}`"
          class="border rounded-3 p-3 bg-body sfa-audit-event-card"
        >
          <div class="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-2">
            <div class="d-flex flex-wrap align-items-center gap-1.5">
              <span
                class="badge rounded-pill border d-inline-flex align-items-center gap-1"
                :class="formatAuditAction(item.action).badgeClass"
              >
                <i :class="['pi', formatAuditAction(item.action).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ formatAuditAction(item.action).label }}</span>
              </span>

              <span
                v-if="activeTab === 'timeline' || item.entityName !== entity"
                class="badge rounded-pill bg-secondary bg-opacity-10 text-body border border-secondary border-opacity-25"
              >
                {{ formatAuditEntityLabel(item.entityName) }} #{{ item.recordId }}
              </span>

              <span
                class="badge rounded-pill border d-inline-flex align-items-center gap-1"
                :class="formatAuditSource(item.source).badgeClass"
              >
                <i :class="['pi', formatAuditSource(item.source).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ formatAuditSource(item.source).label }}</span>
              </span>

              <span
                v-if="item.captureMethod"
                class="badge rounded-pill bg-body-tertiary text-secondary border font-monospace"
                style="font-size: 0.65rem;"
              >
                {{ item.captureMethod }}
              </span>
            </div>

            <div class="text-end small" :title="formatManilaDateTime(item.occurredAtUtc, { includeSeconds: true })">
              <div class="fw-medium text-body">{{ formatRelativeTime(item.occurredAtUtc) }}</div>
              <div class="text-secondary" style="font-size: 0.72rem;">
                {{ formatManilaDateTime(item.occurredAtUtc) }}
              </div>
            </div>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-1.5 small text-secondary mb-2">
            <i class="pi pi-user" style="font-size: 0.72rem;" aria-hidden="true"></i>
            <span class="fw-medium text-body">{{ formatLogActor(item).primary }}</span>
            <span v-if="formatLogActor(item).secondary" class="text-secondary">
              &lt;{{ formatLogActor(item).secondary }}&gt;
            </span>
          </div>

          <!-- Field Diff Table -->
          <div v-if="diffEntriesFor(item).length > 0" class="border rounded-3 overflow-hidden bg-body-tertiary bg-opacity-25">
            <table class="table table-sm mb-0 align-middle sfa-audit-diff-table">
              <tbody>
                <tr v-for="diff in visibleDiffEntries(item)" :key="diff.field">
                  <td class="text-secondary fw-medium small text-nowrap ps-2.5" style="width: 32%;">
                    {{ diff.label }}
                  </td>
                  <td class="small" style="width: 34%;">
                    <span class="d-inline-flex align-items-center gap-1 text-secondary text-decoration-line-through text-break" :title="diff.oldFull">
                      <span
                        v-if="diff.oldSwatch"
                        class="rounded-circle border flex-shrink-0"
                        :style="{ width: '10px', height: '10px', backgroundColor: diff.oldSwatch }"
                      ></span>
                      <span>{{ diff.oldText }}</span>
                    </span>
                  </td>
                  <td class="small pe-2.5" style="width: 34%;">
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

            <div
              v-if="shouldCollapseAuditDiff(diffEntriesFor(item), 6)"
              class="px-2.5 py-1.5 border-top bg-body d-flex justify-content-between align-items-center"
            >
              <button
                type="button"
                class="btn btn-link btn-sm p-0 text-decoration-none fw-medium"
                @click="toggleExpandedDiff(item.id)"
              >
                {{ isDiffExpanded(item.id) ? 'Show fewer fields' : `Show all ${diffEntriesFor(item).length} fields` }}
              </button>
              <span class="text-secondary" style="font-size: 0.72rem;">
                {{ diffEntriesFor(item).length }} changed
              </span>
            </div>
          </div>
          <div v-else class="small text-secondary fst-italic">
            No field-level diff payload recorded.
          </div>
        </div>

        <!-- Load More -->
        <div v-if="activeHasNextPage" class="d-flex justify-content-center pt-1">
          <Button
            type="button"
            label="Load more history"
            icon="pi pi-chevron-down"
            severity="secondary"
            outlined
            size="small"
            :loading="activeLoading"
            @click="loadMore"
          />
        </div>
      </div>
    </div>
  </Drawer>
</template>

<script setup>
// Gene - Dec, 13, 2026: reusable slide-over drawer for v2 record origin, field diffs, and lifecycle timeline
import { computed, reactive, ref, watch } from 'vue'
import Drawer from 'primevue/drawer'
import Button from 'primevue/button'
import { getRecordAuditHistory, getAuditTimeline } from '../services/auditLogs'
import {
  extractAuditDiffEntries,
  formatAuditAction,
  formatAuditEntityLabel,
  formatAuditSource,
  formatLogActor,
  formatManilaDateTime,
  formatOriginActor,
  formatRelativeTime,
  getQuickFieldChipsForEntity,
  shouldCollapseAuditDiff
} from '../utils/auditTrail'

const props = defineProps({
  open: { type: Boolean, default: false },
  entity: { type: String, default: '' },
  recordId: { type: [String, Number], default: '' },
  recordKey: { type: [String, Number], default: '' },
  title: { type: String, default: '' }
})

const emit = defineEmits(['update:open', 'close'])

const PAGE_SIZE = 25
const activeTab = ref('record')
const origin = ref(null)
const serverRecordKey = ref('')

const createTabState = () => reactive({
  items: [],
  pageNumber: 1,
  totalCount: 0,
  hasNextPage: false,
  loading: false,
  loaded: false,
  error: ''
})

const recordState = createTabState()
const timelineState = createTabState()

const filters = reactive({
  action: '',
  field: '',
  search: '',
  sortDir: 'desc'
})

const expandedEventIds = ref(new Set())
let reqSeq = 0
let debounceTimer = null

const actionOptions = [
  { label: 'All', value: '' },
  { label: 'CREATE', value: 'CREATE' },
  { label: 'UPDATE', value: 'UPDATE' },
  { label: 'DELETE', value: 'DELETE' }
]

const effectiveRecordKey = computed(() => {
  const propKey = String(props.recordKey ?? '').trim()
  return propKey || String(serverRecordKey.value || '').trim()
})

const resolvedTitle = computed(() => {
  if (props.title) return props.title
  if (props.entity && props.recordId !== '' && props.recordId !== null && props.recordId !== undefined) {
    return `${formatAuditEntityLabel(props.entity)} #${props.recordId}`
  }
  return 'Audit History'
})

const quickFieldChips = computed(() => getQuickFieldChipsForEntity(props.entity))
const originSourceMeta = computed(() => formatAuditSource(origin.value?.source))
const originActor = computed(() => formatOriginActor(origin.value))

const activeState = computed(() => (activeTab.value === 'timeline' ? timelineState : recordState))
const activeItems = computed(() => activeState.value.items)
const activeLoading = computed(() => activeState.value.loading)
const activeError = computed(() => activeState.value.error)
const activeHasNextPage = computed(() => activeState.value.hasNextPage)
const hasActiveFilters = computed(() => Boolean(filters.action || filters.field.trim() || filters.search.trim()))

const onVisibleChange = (nextVal) => {
  emit('update:open', nextVal)
  if (!nextVal) emit('close')
}

const resetTabState = (state) => {
  state.items = []
  state.pageNumber = 1
  state.totalCount = 0
  state.hasNextPage = false
  state.loading = false
  state.loaded = false
  state.error = ''
}

const fetchRecordHistory = async ({ page = 1, append = false, fresh = false } = {}) => {
  if (!props.entity || props.recordId === '' || props.recordId === null || props.recordId === undefined) return
  const seq = ++reqSeq
  recordState.loading = true
  recordState.error = ''
  try {
    const res = await getRecordAuditHistory(props.entity, props.recordId, {
      includeOrigin: true,
      action: filters.action || undefined,
      field: filters.field.trim() || undefined,
      search: filters.search.trim() || undefined,
      pageNumber: page,
      pageSize: PAGE_SIZE,
      sortBy: 'occurredAtUtc',
      sortDir: filters.sortDir,
      fresh
    })
    if (seq !== reqSeq) return
    if (res?.origin !== undefined) origin.value = res.origin
    if (res?.recordKey) serverRecordKey.value = String(res.recordKey)
    const items = Array.isArray(res?.items) ? res.items : []
    recordState.items = append ? [...recordState.items, ...items] : items
    recordState.pageNumber = Number(res?.pageNumber || page)
    recordState.totalCount = Number(res?.totalCount ?? recordState.items.length)
    recordState.hasNextPage = Boolean(res?.hasNextPage)
    recordState.loaded = true
  } catch (err) {
    if (seq !== reqSeq) return
    recordState.error = err?.message || 'Unable to load record audit history.'
  } finally {
    if (seq === reqSeq) recordState.loading = false
  }
}

const fetchTimeline = async ({ page = 1, append = false, fresh = false } = {}) => {
  const key = effectiveRecordKey.value
  if (!key) return
  const seq = ++reqSeq
  timelineState.loading = true
  timelineState.error = ''
  try {
    const res = await getAuditTimeline(key, {
      action: filters.action || undefined,
      search: filters.search.trim() || undefined,
      pageNumber: page,
      pageSize: PAGE_SIZE,
      sortDir: filters.sortDir,
      fresh
    })
    if (seq !== reqSeq) return
    const items = Array.isArray(res?.items) ? res.items : []
    timelineState.items = append ? [...timelineState.items, ...items] : items
    timelineState.pageNumber = Number(res?.pageNumber || page)
    timelineState.totalCount = Number(res?.totalCount ?? timelineState.items.length)
    timelineState.hasNextPage = Boolean(res?.hasNextPage)
    timelineState.loaded = true
  } catch (err) {
    if (seq !== reqSeq) return
    timelineState.error = err?.message || 'Unable to load full lifecycle timeline.'
  } finally {
    if (seq === reqSeq) timelineState.loading = false
  }
}

const loadActiveTab = (opts = {}) => {
  if (activeTab.value === 'timeline') return fetchTimeline(opts)
  return fetchRecordHistory(opts)
}

const refreshActiveTab = () => loadActiveTab({ page: 1, append: false, fresh: true })

const loadMore = () => {
  const nextPage = activeState.value.pageNumber + 1
  return loadActiveTab({ page: nextPage, append: true, fresh: false })
}

const switchTab = (tab) => {
  if (activeTab.value === tab) return
  activeTab.value = tab
  if (tab === 'timeline' && !timelineState.loaded) {
    fetchTimeline({ page: 1 })
  } else if (tab === 'record' && !recordState.loaded) {
    fetchRecordHistory({ page: 1 })
  }
}

const setActionFilter = (action) => {
  if (filters.action === action) return
  filters.action = action
  reloadBothTabs()
}

const toggleSortDir = () => {
  filters.sortDir = filters.sortDir === 'desc' ? 'asc' : 'desc'
  reloadBothTabs()
}

const isFieldChipActive = (chip) => filters.field.trim().toLowerCase() === chip.toLowerCase()

const toggleFieldChip = (chip) => {
  filters.field = isFieldChipActive(chip) ? '' : chip
}

const reloadBothTabs = () => {
  recordState.loaded = false
  timelineState.loaded = false
  loadActiveTab({ page: 1 })
}

const diffEntriesFor = (item) => extractAuditDiffEntries(item)

const isDiffExpanded = (id) => expandedEventIds.value.has(id)

const visibleDiffEntries = (item) => {
  const entries = diffEntriesFor(item)
  if (!shouldCollapseAuditDiff(entries, 6) || isDiffExpanded(item.id)) return entries
  return entries.slice(0, 6)
}

const toggleExpandedDiff = (id) => {
  const next = new Set(expandedEventIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  expandedEventIds.value = next
}

const initializeForRecord = () => {
  clearTimeout(debounceTimer)
  activeTab.value = 'record'
  origin.value = null
  serverRecordKey.value = ''
  expandedEventIds.value = new Set()
  filters.action = ''
  filters.field = ''
  filters.search = ''
  filters.sortDir = 'desc'
  resetTabState(recordState)
  resetTabState(timelineState)
  if (props.open && props.entity && props.recordId !== '' && props.recordId !== null) {
    fetchRecordHistory({ page: 1 })
  }
}

watch(
  () => [props.open, props.entity, props.recordId],
  ([isOpen]) => {
    if (isOpen) {
      initializeForRecord()
    } else {
      clearTimeout(debounceTimer)
    }
  },
  { immediate: true }
)

watch(
  () => [filters.search, filters.field],
  () => {
    if (!props.open) return
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      reloadBothTabs()
    }, 300)
  }
)
</script>

<style scoped>
.sfa-audit-diff-table td {
  border-color: var(--bs-border-color-translucent);
  padding-top: 0.35rem;
  padding-bottom: 0.35rem;
  vertical-align: top;
}

.sfa-audit-diff-table tr:last-child td {
  border-bottom: 0;
}
</style>
