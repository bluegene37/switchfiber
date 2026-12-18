<template>
  <div class="d-flex flex-column gap-3 sfa-status-manager">
    <!-- Toolbar -->
    <div class="d-flex flex-wrap align-items-center gap-2">
      <div class="input-group input-group-sm flex-grow-1" style="max-width: 360px;">
        <span class="input-group-text bg-body border-end-0 text-secondary">
          <i class="pi pi-search" style="font-size: 0.78rem;"></i>
        </span>
        <input
          v-model="search"
          type="text"
          class="form-control border-start-0 shadow-none"
          placeholder="Search name, code, description..."
          aria-label="Search statuses"
        />
        <button v-if="search" type="button" class="btn btn-outline-secondary" aria-label="Clear search" @click="search = ''">
          <i class="pi pi-times" style="font-size: 0.75rem;"></i>
        </button>
      </div>

      <div class="btn-group btn-group-sm" role="group" aria-label="Filter by enabled state">
        <button
          v-for="opt in enabledFilterOptions"
          :key="opt.value"
          type="button"
          class="btn"
          :class="enabledFilter === opt.value ? 'btn-primary' : 'btn-outline-secondary'"
          :aria-pressed="enabledFilter === opt.value"
          @click="enabledFilter = opt.value"
        >
          {{ opt.label }}
        </button>
      </div>

      <div class="ms-auto d-flex align-items-center gap-2">
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="statusStore.isLoading"
          v-tooltip.top="'Reload from server'"
          aria-label="Reload statuses"
          @click="reload"
        />
        <Button
          v-if="effectiveCanAdd"
          type="button"
          icon="pi pi-plus"
          label="Create Status"
          size="small"
          @click="openCreate"
        />
      </div>
    </div>

    <div v-if="statusStore.error" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
      {{ statusStore.error }}
    </div>

    <!-- Grouped table -->
    <DataTable
      :value="filteredRows"
      data-key="id"
      row-group-mode="subheader"
      group-rows-by="type"
      scrollable
      scroll-height="62vh"
      size="small"
      :loading="statusStore.isLoading && !statusStore.isLoaded"
      class="sfa-status-manager-table"
      :row-class="rowClass"
    >
      <template #empty>
        <div class="p-4 text-center small text-secondary">
          {{ statusStore.isLoading ? 'Loading statuses...' : 'No statuses match these filters.' }}
        </div>
      </template>

      <template #groupheader="{ data }">
        <div class="d-flex align-items-center gap-2 py-1">
          <i class="pi pi-tag text-primary" style="font-size: 0.8rem;"></i>
          <span class="font-monospace fw-bold small">{{ data.type || '(no type)' }}</span>
          <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">{{ groupCounts(data.type).count }}</span>
          <span class="badge rounded-pill bg-success bg-opacity-10 text-success border border-success border-opacity-25">
            {{ groupCounts(data.type).enabledCount }} enabled
          </span>
          <span
            v-if="groupCounts(data.type).disabledCount > 0"
            class="badge rounded-pill bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25"
          >
            {{ groupCounts(data.type).disabledCount }} disabled
          </span>
        </div>
      </template>

      <Column header="Status" style="min-width: 11rem;">
        <template #body="{ data }">
          <!-- <span
            class="badge rounded-pill sfa-status-badge border"
            :class="badgeStyle(data) ? 'sfa-status-badge-custom' : getFallbackStatusBadgeClass(data.name || data.description)"
            :style="badgeStyle(data) || undefined"
          >
            {{ data.description || data.name }}
          </span> -->
          <!-- Gene - Dec, 13, 2026: keep fallback background classes when only fontColor or isBold is set -->
          <span
            class="badge rounded-pill sfa-status-badge border"
            :class="badgeClass(data)"
            :style="badgeStyle(data) || undefined"
          >
            {{ data.description || data.name }}
          </span>
        </template>
      </Column>
      <Column field="name" header="Name (stored value)" style="min-width: 10rem;" />
      <Column field="code" header="Code" style="min-width: 8rem;">
        <template #body="{ data }">
          <span class="font-monospace small">{{ data.code || '-' }}</span>
        </template>
      </Column>
      <!-- <Column header="Color" style="min-width: 9rem;">
        <template #body="{ data }">
          <button
            type="button"
            class="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-2 text-body"
            :disabled="readOnly || isPending(data)"
            v-tooltip.top="readOnly ? '' : 'Change color'"
            :aria-label="`Change color for ${data.description || data.name}`"
            @click="openColorPopover($event, data)"
          >
            <span
              class="sfa-status-dot border"
              :class="{ 'sfa-status-dot-empty': !swatch(data.color) }"
              :style="swatch(data.color) ? { backgroundColor: swatch(data.color) } : undefined"
            ></span>
            <span class="small font-monospace">{{ data.color || 'Default' }}</span>
          </button>
        </template>
      </Column> -->
      <!-- Gene - Dec, 13, 2026: display background swatch, font color chip, and bold indicator -->
      <Column header="Color & Font" style="min-width: 11.5rem;">
        <template #body="{ data }">
          <button
            type="button"
            class="btn btn-sm btn-link text-decoration-none p-0 d-inline-flex align-items-center gap-2 text-body flex-wrap"
            :disabled="!effectiveCanEdit || isPending(data)"
            v-tooltip.top="!effectiveCanEdit ? '' : 'Change color & font'"
            :aria-label="`Change style for ${data.description || data.name}`"
            @click="openColorPopover($event, data)"
          >
            <span
              class="sfa-status-dot border"
              :class="{ 'sfa-status-dot-empty': !swatch(data.color) }"
              :style="swatch(data.color) ? { backgroundColor: swatch(data.color) } : undefined"
            ></span>
            <span class="small font-monospace">{{ data.color || 'Default' }}</span>
            <span
              v-if="rowTextStyle(data).fontColor"
              class="badge bg-secondary bg-opacity-10 text-body border d-inline-flex align-items-center gap-1 px-1.5"
              style="font-size: 0.68rem;"
              v-tooltip.top="fontTooltip(data)"
            >
              <span class="fw-bold">A</span>
              <span class="sfa-status-font-dot border" :style="fontSwatchStyle(data)"></span>
            </span>
            <span
              v-if="rowTextStyle(data).isBold === true"
              class="badge bg-secondary bg-opacity-15 text-body border fw-bold px-1.5"
              style="font-size: 0.65rem;"
              v-tooltip.top="'Bold font'"
            >B</span>
            <span
              v-else-if="rowTextStyle(data).isBold === false"
              class="badge bg-secondary bg-opacity-10 text-secondary border fw-normal px-1.5"
              style="font-size: 0.65rem;"
              v-tooltip.top="'Normal font'"
            >Normal</span>
          </button>
        </template>
      </Column>
      <Column header="Enabled" style="width: 7rem;">
        <template #body="{ data }">
          <div class="d-flex align-items-center gap-2">
            <ToggleSwitch
              :model-value="data.isEnabled"
              :disabled="!effectiveCanEdit || isPending(data)"
              :aria-label="`${data.isEnabled ? 'Disable' : 'Enable'} ${data.description || data.name}`"
              @update:model-value="onToggle(data, $event)"
            />
            <i v-if="isPending(data)" class="pi pi-spin pi-spinner text-secondary" style="font-size: 0.75rem;"></i>
          </div>
        </template>
      </Column>
      <!-- <Column v-if="!readOnly" header="" style="width: 4rem;" align-frozen="right" frozen> -->
      <!-- Gene - Dec, 13, 2026: keep action column visible even in read-only so History stays accessible -->
      <Column header="" style="width: 6rem;" align-frozen="right" frozen class="frozen-actions-col">
        <template #body="{ data }">
          <div class="d-flex align-items-center justify-content-end gap-1">
            <Button
              type="button"
              icon="pi pi-history"
              severity="secondary"
              text
              rounded
              size="small"
              v-tooltip.top="'Audit History'"
              :aria-label="`History for ${data.description || data.name}`"
              @click="openAuditHistory(data)"
            />
            <Button
              v-if="effectiveCanEdit"
              type="button"
              icon="pi pi-pencil"
              severity="secondary"
              text
              rounded
              size="small"
              v-tooltip.top="'Edit status'"
              :aria-label="`Edit ${data.description || data.name}`"
              @click="openEdit(data)"
            />
          </div>
        </template>
      </Column>
    </DataTable>

    <!-- Inline color and font editor -->
    <Popover ref="colorPopover" @hide="colorTarget = null">
      <!-- <div v-if="colorTarget" class="d-flex flex-column gap-2" style="width: 320px;">
        <div class="fw-semibold small">Color for {{ colorTarget.description || colorTarget.name }}</div>
        <StatusColorField
          v-model="colorDraft"
          input-id="status-inline-color"
          :preview-label="colorTarget.description || colorTarget.name || ''"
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
      </div> -->
      <!-- Gene - Dec, 13, 2026: allow inline fontColor and isBold edits in popover -->
      <div v-if="colorTarget" class="d-flex flex-column gap-2" style="width: 340px;">
        <div class="fw-semibold small">Style for {{ colorTarget.description || colorTarget.name }}</div>
        <StatusColorField
          v-model="colorDraft"
          v-model:font-color="fontColorDraft"
          v-model:is-bold="isBoldDraft"
          input-id="status-inline-color"
          :preview-label="colorTarget.description || colorTarget.name || ''"
        />
        <div class="d-flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" text size="small" @click="colorPopover?.hide()" />
          <Button
            type="button"
            label="Save"
            size="small"
            :disabled="!canSaveInlineStyle"
            @click="saveInlineColor"
          />
        </div>
      </div>
    </Popover>

    <!-- Create / Edit dialog -->
    <Dialog
      v-model:visible="dialogVisible"
      modal
      :header="editing ? 'Edit Status' : 'Create Status'"
      :style="{ width: '90vw', maxWidth: '640px' }"
      :closable="!saving"
      @hide="resetForm"
    >
      <form class="d-flex flex-column gap-3" novalidate @submit.prevent="submitForm">
        <div v-if="formError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ formError }}
        </div>

        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="status-form-type" class="form-label small fw-semibold">Type <span class="text-danger">*</span></label>
            <Select
              v-model="form.type"
              input-id="status-form-type"
              :options="typeOptions"
              option-label="label"
              option-value="value"
              editable
              filter
              placeholder="e.g. APPLICATION"
              class="w-100 p-inputtext-sm"
              :invalid="Boolean(fieldErrors.type)"
            />
            <small v-if="fieldErrors.type" class="text-danger">{{ fieldErrors.type }}</small>
          </div>
          <div class="col-12 col-md-6">
            <label for="status-form-code" class="form-label small fw-semibold">Code</label>
            <InputText
              id="status-form-code"
              v-model="form.code"
              maxlength="50"
              placeholder="Auto-generated if blank"
              class="w-100 p-inputtext-sm font-monospace"
              :invalid="Boolean(fieldErrors.code)"
            />
            <small v-if="fieldErrors.code" class="text-danger">{{ fieldErrors.code }}</small>
          </div>
          <div class="col-12 col-md-6">
            <label for="status-form-name" class="form-label small fw-semibold">Name (stored value) <span class="text-danger">*</span></label>
            <InputText
              id="status-form-name"
              v-model="form.name"
              class="w-100 p-inputtext-sm"
              :invalid="Boolean(fieldErrors.name)"
            />
            <small v-if="fieldErrors.name" class="text-danger">{{ fieldErrors.name }}</small>
          </div>
          <div class="col-12 col-md-6">
            <label for="status-form-description" class="form-label small fw-semibold">Display label</label>
            <InputText
              id="status-form-description"
              v-model="form.description"
              placeholder="Defaults to name"
              class="w-100 p-inputtext-sm"
              :invalid="Boolean(fieldErrors.description)"
            />
            <small v-if="fieldErrors.description" class="text-danger">{{ fieldErrors.description }}</small>
          </div>
          <!-- <div class="col-12">
            <label for="status-form-color" class="form-label small fw-semibold">Color</label>
            <StatusColorField
              v-model="form.color"
              input-id="status-form-color"
              :preview-label="form.description || form.name"
              :error="fieldErrors.color || ''"
            />
          </div> -->
          <!-- Gene - Dec, 13, 2026: wire fontColor and isBold controls in Create/Edit dialog -->
          <div class="col-12">
            <label for="status-form-color" class="form-label small fw-semibold">Color &amp; Font Style</label>
            <StatusColorField
              v-model="form.color"
              v-model:font-color="form.fontColor"
              v-model:is-bold="form.isBold"
              input-id="status-form-color"
              :preview-label="form.description || form.name"
              :error="fieldErrors.color || ''"
              :font-error="fieldErrors.fontColor || ''"
            />
          </div>
          <div class="col-12 d-flex align-items-center gap-2">
            <ToggleSwitch v-model="form.isEnabled" input-id="status-form-enabled" />
            <label for="status-form-enabled" class="small mb-0">
              {{ form.isEnabled ? 'Enabled, shows in dropdowns' : 'Disabled, hidden from dropdowns' }}
            </label>
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button type="button" label="Cancel" severity="secondary" text :disabled="saving" @click="dialogVisible = false" />
          <Button type="submit" :label="editing ? 'Save Changes' : 'Create'" :loading="saving" />
        </div>
      </form>
    </Dialog>

    <!-- Gene - Dec, 13, 2026: audit history drawer for Status records -->
    <AuditHistoryDrawer
      v-model:open="auditDrawer.open"
      :entity="auditDrawer.entity"
      :record-id="auditDrawer.recordId"
      :record-key="auditDrawer.recordKey"
      :title="auditDrawer.title"
      @close="closeAuditHistory"
    />
  </div>
</template>

<script setup>
// Gene - Dec, 13, 2026: Status admin on v2 API, grouped by type with enable toggle and color editing
import { computed, reactive, ref, onMounted } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Popover from 'primevue/popover'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import StatusColorField from './StatusColorField.vue'
// Gene - Dec, 13, 2026: audit history drawer and target resolver for Status rows
import AuditHistoryDrawer from './AuditHistoryDrawer.vue'
import { resolveAuditTargetForRow } from '../utils/auditTrail'
import { useStatusStore } from '../stores/statuses'
import { useAuthStore } from '../stores/auth'
import {
  STATUS_TYPES,
  normalizeStatusType,
  parseStatusApiError,
  validateStatusCode
} from '../services/status'
// import { buildStatusBadgeStyle, getStatusSwatchColor, validateStatusColor } from '../utils/statusColor'
// Gene - Dec, 13, 2026: use shared semantic fallback class when Status.color is unset
// import { buildStatusBadgeStyle, getFallbackStatusBadgeClass, getStatusSwatchColor, validateStatusColor } from '../utils/statusColor'
// Gene - Dec, 13, 2026: import custom bg check and bold normalizer
import {
  buildStatusBadgeStyle,
  getFallbackStatusBadgeClass,
  getStatusSwatchColor,
  hasCustomStatusBackground,
  normalizeIsBold,
  validateStatusColor
} from '../utils/statusColor'

const props = defineProps({
  // type code picked in the left group list, '' means all
  type: { type: String, default: '' },
  readOnly: { type: Boolean, default: false },
  canAdd: { type: Boolean, default: true },
  canEdit: { type: Boolean, default: true }
})

const effectiveCanAdd = computed(() => !props.readOnly && props.canAdd)
const effectiveCanEdit = computed(() => !props.readOnly && props.canEdit)

const toast = useToast()
const statusStore = useStatusStore()
const authStore = useAuthStore()

const search = ref('')
const enabledFilter = ref('all')
const enabledFilterOptions = [
  { label: 'All', value: 'all' },
  { label: 'Enabled', value: 'enabled' },
  { label: 'Disabled', value: 'disabled' }
]

const filteredRows = computed(() => {
  const type = normalizeStatusType(props.type)
  const q = search.value.trim().toLowerCase()
  return statusStore.statuses
    .filter(row => {
      if (type && normalizeStatusType(row.type) !== type) return false
      if (enabledFilter.value === 'enabled' && row.isEnabled === false) return false
      if (enabledFilter.value === 'disabled' && row.isEnabled !== false) return false
      if (!q) return true
      return [row.name, row.code, row.description, row.type, row.color]
        .some(v => String(v || '').toLowerCase().includes(q))
    })
    // subheader grouping needs rows sorted by the group field
    .sort((a, b) =>
      String(a.type || '').localeCompare(String(b.type || '')) ||
      String(a.description || a.name || '').localeCompare(String(b.description || b.name || ''))
    )
})

const countsByType = computed(() => {
  const map = new Map()
  statusStore.typeGroups.forEach(g => map.set(g.key, g))
  return map
})
const groupCounts = (type) =>
  countsByType.value.get(normalizeStatusType(type)) || { count: 0, enabledCount: 0, disabledCount: 0 }

// const badgeStyle = (row) => buildStatusBadgeStyle(row.color)
// Gene - Dec, 13, 2026: combine Status.color with fontColor and isBold overrides
const rowTextStyle = (row) => statusStore.getStatusTextStyle(row.type, row.code || row.name)
const badgeClass = (row) =>
  hasCustomStatusBackground(row.color)
    ? 'sfa-status-badge-custom'
    : getFallbackStatusBadgeClass(row.name || row.description)
const badgeStyle = (row) => buildStatusBadgeStyle(row.color, rowTextStyle(row))
const fontTooltip = (row) => `Font color: ${rowTextStyle(row).fontColor || 'Auto'}`
const fontSwatchStyle = (row) => {
  const c = getStatusSwatchColor(rowTextStyle(row).fontColor)
  return c ? { backgroundColor: c } : undefined
}
const swatch = (color) => getStatusSwatchColor(color)
const rowClass = (row) => (row.isEnabled === false ? 'sfa-status-row-disabled' : '')

const reload = () => statusStore.loadStatuses({ force: true })

// Gene - Dec, 13, 2026: Status audit drawer state
const auditDrawer = ref({
  open: false,
  entity: 'Status',
  recordId: '',
  recordKey: '',
  title: ''
})
const openAuditHistory = (row) => {
  const target = resolveAuditTargetForRow('Status', row)
  if (!target) return
  auditDrawer.value = { open: true, ...target }
}
const closeAuditHistory = () => {
  auditDrawer.value.open = false
}

// --- enable / disable ---
const pendingKeys = ref(new Set())
const keyOf = (row) => String(row.id ?? row.code)
const isPending = (row) => pendingKeys.value.has(keyOf(row))
const setPending = (row, on) => {
  const next = new Set(pendingKeys.value)
  if (on) next.add(keyOf(row))
  else next.delete(keyOf(row))
  pendingKeys.value = next
}

const onToggle = async (row, nextValue) => {
  // if (props.readOnly || isPending(row)) return
  // Gene - Dec, 15, 2026: enforce edit permission inside toggle handler
  if (props.readOnly || !effectiveCanEdit.value || isPending(row)) return
  const label = row.description || row.name
  setPending(row, true)
  try {
    await statusStore.toggleEnabled(row, Boolean(nextValue))
    toast.add({ severity: 'success', summary: nextValue ? 'Status enabled' : 'Status disabled', detail: label, life: 2500 })
  } catch (err) {
    const { message } = parseStatusApiError(err)
    toast.add({ severity: 'error', summary: `Couldn't update ${label}`, detail: message, life: 5000 })
  } finally {
    setPending(row, false)
  }
}

// --- inline color ---
// const colorPopover = ref(null)
// const colorTarget = ref(null)
// const colorDraft = ref('')
//
// const openColorPopover = (event, row) => {
//   if (props.readOnly) return
//   colorTarget.value = row
//   colorDraft.value = row.color || ''
//   colorPopover.value?.show(event)
// }
//
// const saveInlineColor = async () => {
//   const row = colorTarget.value
//   if (!row) return
//   const draft = String(colorDraft.value || '').trim()
//   const label = row.description || row.name
//   colorPopover.value?.hide()
//   setPending(row, true)
//   try {
//     await statusStore.setStatusColor(row, draft)
//     toast.add({ severity: 'success', summary: draft ? 'Color saved' : 'Color cleared', detail: label, life: 2500 })
//   } catch (err) {
//     const { message } = parseStatusApiError(err)
//     toast.add({ severity: 'error', summary: `Couldn't save color for ${label}`, detail: message, life: 5000 })
//   } finally {
//     setPending(row, false)
//   }
// }
// Gene - Dec, 13, 2026: inline editor for background color, fontColor, and isBold
const colorPopover = ref(null)
const colorTarget = ref(null)
const colorDraft = ref('')
const fontColorDraft = ref('')
const isBoldDraft = ref(null)

const openColorPopover = (event, row) => {
  // if (props.readOnly) return
  // Gene - Dec, 15, 2026: block color editor when edit permission is disabled
  if (props.readOnly || !effectiveCanEdit.value) return
  const ts = rowTextStyle(row)
  colorTarget.value = row
  colorDraft.value = row.color || ''
  fontColorDraft.value = ts.fontColor || ''
  isBoldDraft.value = ts.isBold
  colorPopover.value?.show(event)
}

const canSaveInlineStyle = computed(() => {
  const row = colorTarget.value
  if (!row) return false
  if (validateStatusColor(colorDraft.value) || validateStatusColor(fontColorDraft.value)) return false
  const ts = rowTextStyle(row)
  return (
    String(colorDraft.value || '').trim() !== String(row.color || '').trim() ||
    String(fontColorDraft.value || '').trim() !== String(ts.fontColor || '').trim() ||
    normalizeIsBold(isBoldDraft.value) !== ts.isBold
  )
})

const saveInlineColor = async () => {
  // Gene - Dec, 15, 2026: guard color save against missing edit permission
  if (props.readOnly || !effectiveCanEdit.value) return
  const row = colorTarget.value
  if (!row) return
  const nextColor = String(colorDraft.value || '').trim()
  const prevColor = String(row.color || '').trim()
  const nextFontColor = String(fontColorDraft.value || '').trim()
  const nextIsBold = normalizeIsBold(isBoldDraft.value)
  const prevStyle = rowTextStyle(row)
  const prevFontColor = String(prevStyle.fontColor || '').trim()

  const colorChanged = nextColor !== prevColor
  const textChanged = nextFontColor !== prevFontColor || nextIsBold !== prevStyle.isBold
  if (!colorChanged && !textChanged) {
    colorPopover.value?.hide()
    return
  }

  const label = row.description || row.name
  colorPopover.value?.hide()
  setPending(row, true)
  try {
    if (colorChanged) {
      await statusStore.setStatusColor(row, nextColor)
    }
    if (textChanged) {
      await statusStore.setStatusTextStyle(row, { fontColor: nextFontColor, isBold: nextIsBold })
    }
    const summary = (nextColor || nextFontColor || nextIsBold !== null) ? 'Style saved' : 'Style cleared'
    toast.add({ severity: 'success', summary, detail: label, life: 2500 })
  } catch (err) {
    const { message } = parseStatusApiError(err)
    toast.add({ severity: 'error', summary: `Couldn't save style for ${label}`, detail: message, life: 5000 })
  } finally {
    setPending(row, false)
  }
}

// --- create / edit dialog ---
const dialogVisible = ref(false)
const editing = ref(null)
const saving = ref(false)
const formError = ref('')
const fieldErrors = reactive({})
// const emptyForm = () => ({ type: '', code: '', name: '', description: '', isEnabled: true, color: '' })
// Gene - Dec, 13, 2026: include fontColor and isBold in form state
const emptyForm = () => ({ type: '', code: '', name: '', description: '', isEnabled: true, color: '', fontColor: '', isBold: null })
const form = reactive(emptyForm())

const typeOptions = computed(() => {
  const seen = new Set()
  const out = []
  const add = (code, label) => {
    const c = normalizeStatusType(code)
    if (!c || seen.has(c)) return
    seen.add(c)
    out.push({ value: c, label: label ? `${c} - ${label}` : c })
  }
  STATUS_TYPES.forEach(t => add(t?.code, t?.label))
  statusStore.typeGroups.forEach(g => add(g.key))
  return out
})

const clearErrors = () => {
  formError.value = ''
  Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])
}

const resetForm = () => {
  Object.assign(form, emptyForm())
  editing.value = null
  clearErrors()
}

const openCreate = () => {
  // Gene - Dec, 15, 2026: guard create modal open against missing add permission
  if (props.readOnly || !effectiveCanAdd.value) return
  resetForm()
  form.type = normalizeStatusType(props.type)
  dialogVisible.value = true
}

const openEdit = (row) => {
  // Gene - Dec, 15, 2026: guard edit modal open against missing edit permission
  if (props.readOnly || !effectiveCanEdit.value) return
  resetForm()
  editing.value = row
  // Object.assign(form, {
  //   type: row.type || '',
  //   code: row.code || '',
  //   name: row.name || '',
  //   description: row.description || '',
  //   isEnabled: row.isEnabled !== false,
  //   color: row.color || ''
  // })
  // Gene - Dec, 13, 2026: hydrate stored fontColor and isBold into edit form
  const ts = rowTextStyle(row)
  Object.assign(form, {
    type: row.type || '',
    code: row.code || '',
    name: row.name || '',
    description: row.description || '',
    isEnabled: row.isEnabled !== false,
    color: row.color || '',
    fontColor: ts.fontColor || '',
    isBold: ts.isBold
  })
  dialogVisible.value = true
}

const validateForm = () => {
  clearErrors()
  if (!normalizeStatusType(form.type)) fieldErrors.type = 'Type is required.'
  if (!String(form.name || '').trim()) fieldErrors.name = 'Name is required.'
  const codeErr = validateStatusCode(form.code)
  if (codeErr) fieldErrors.code = codeErr
  const colorErr = validateStatusColor(form.color)
  if (colorErr) fieldErrors.color = colorErr
  // Gene - Dec, 13, 2026: validate optional fontColor with same color format rules
  const fontErr = validateStatusColor(form.fontColor)
  if (fontErr) fieldErrors.fontColor = fontErr
  return Object.keys(fieldErrors).length === 0
}

const submitForm = async () => {
  // Gene - Dec, 15, 2026: verify add or edit permission before submitting status changes
  const allowed = editing.value ? effectiveCanEdit.value : effectiveCanAdd.value
  if (props.readOnly || !allowed) return
  if (saving.value || !validateForm()) return
  saving.value = true
  try {
    // if (editing.value) {
    //   await statusStore.updateStatus(editing.value, { ...form })
    //   toast.add({ severity: 'success', summary: 'Status updated', detail: form.description || form.name, life: 2500 })
    // } else {
    //   const createdBy = String(authStore.user?.id ?? authStore.user?.username ?? '').trim()
    //   await statusStore.createStatus({ ...form }, createdBy)
    //   toast.add({ severity: 'success', summary: 'Status created', detail: form.description || form.name, life: 2500 })
    // }
    // dialogVisible.value = false
    // Gene - Dec, 14, 2026: reset status form right after save
    const savedLabel = form.description || form.name
    if (editing.value) {
      await statusStore.updateStatus(editing.value, { ...form })
      toast.add({ severity: 'success', summary: 'Status updated', detail: savedLabel, life: 2500 })
    } else {
      const createdBy = String(authStore.user?.id ?? authStore.user?.username ?? '').trim()
      await statusStore.createStatus({ ...form }, createdBy)
      toast.add({ severity: 'success', summary: 'Status created', detail: savedLabel, life: 2500 })
    }
    dialogVisible.value = false
    resetForm()
  } catch (err) {
    const parsed = parseStatusApiError(err)
    formError.value = parsed.message
    Object.assign(fieldErrors, parsed.fieldErrors)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  if (!statusStore.isLoaded && !statusStore.isLoading) statusStore.loadStatuses()
})

defineExpose({ openCreateDialog: openCreate, reload })
</script>

<style scoped>
.sfa-status-dot {
  display: inline-block;
  width: 0.95rem;
  height: 0.95rem;
  border-radius: 50%;
  flex-shrink: 0;
}

.sfa-status-dot-empty {
  background: repeating-linear-gradient(45deg, var(--bs-tertiary-bg), var(--bs-tertiary-bg) 3px, var(--bs-border-color) 3px, var(--bs-border-color) 5px);
}

/* Gene - Dec, 13, 2026: small dot next to the A badge for configured font color */
.sfa-status-font-dot {
  display: inline-block;
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
}

:deep(.sfa-status-row-disabled) td {
  opacity: 0.6;
}
</style>
