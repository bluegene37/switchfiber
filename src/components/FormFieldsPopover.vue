<!-- Gene - Dec, 15, 2026: inline form field customizer popover for Create, Edit, and View dialogs -->
<template>
  <div class="d-inline-flex align-items-center sfa-tracker-form-fields-popover-wrap">
    <Button
      type="button"
      class="p-button-secondary p-button-sm p-button-outlined rounded-3 px-2.5 d-inline-flex align-items-center gap-1.5 text-nowrap sfa-tracker-form-fields-btn"
      v-tooltip.top="'Customize form fields (Show / Archive / Hide)'"
      aria-label="Customize Form Fields"
      @click="togglePopover"
    >
      <i class="pi pi-sliders-h" style="font-size: 0.8rem;"></i>
      <span class="small fw-semibold">Form Fields</span>
      <span
        v-if="customizedCount > 0"
        class="badge bg-secondary-subtle text-secondary border rounded-pill px-1.5 py-0"
        style="font-size: 0.65rem;"
      >{{ customizedCount }}</span>
    </Button>

    <Popover ref="popoverRef" class="sfa-tracker-form-fields-popover">
      <div class="p-2 d-flex flex-column gap-2" style="min-width: 315px; max-width: 380px;">
        <div class="d-flex align-items-center justify-content-between gap-2 pb-2 border-bottom">
          <div class="d-flex align-items-center gap-1.5 flex-wrap">
            <span class="fw-bold small text-body">Form Fields</span>
            <span
              v-if="isLocked"
              class="badge bg-warning bg-opacity-20 text-warning-emphasis border border-warning border-opacity-25 rounded-pill px-1.5 py-0"
              style="font-size: 0.65rem;"
            >Locked by Admin</span>
            <span
              v-else-if="activeSourceLabel === 'user'"
              class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-1.5 py-0"
              style="font-size: 0.65rem;"
            >My Form</span>
            <span
              v-else-if="activeSourceLabel === 'global'"
              class="badge bg-secondary bg-opacity-15 text-secondary rounded-pill px-1.5 py-0"
              style="font-size: 0.65rem;"
            >Global</span>
          </div>

          <div class="d-flex align-items-center gap-2">
            <button
              type="button"
              class="btn btn-link btn-sm p-0 text-decoration-none small fw-medium"
              :disabled="isLocked || isSaving"
              @click="showAllActive"
            >Show All</button>
            <button
              type="button"
              class="btn btn-link btn-sm p-0 text-decoration-none small fw-medium text-secondary"
              :disabled="isLocked || isSaving || !hasSavedRuleInScope"
              @click="resetScope"
            >Reset</button>
          </div>
        </div>

        <div v-if="canManageGlobal" class="d-flex align-items-center gap-1.5">
          <!-- Gene - Dec, 15, 2026: add bg-body-tertiary so inactive btn-light toggles stay readable in dark mode -->
          <!-- :class="editScope === 'user' ? 'btn-primary text-white' : 'btn-light border text-secondary'" -->
          <button
            type="button"
            class="btn btn-sm flex-fill rounded-2 py-1 fw-semibold"
            style="font-size: 0.72rem;"
            :class="editScope === 'user' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
            @click="editScope = 'user'"
          >My Form</button>
          <!-- :class="editScope === 'global' ? 'btn-primary text-white' : 'btn-light border text-secondary'" -->
          <button
            type="button"
            class="btn btn-sm flex-fill rounded-2 py-1 fw-semibold"
            style="font-size: 0.72rem;"
            :class="editScope === 'global' ? 'btn-primary text-white' : 'btn-light bg-body-tertiary border text-secondary'"
            @click="editScope = 'global'"
          >Global (All Users)</button>
        </div>

        <div
          v-if="isLocked"
          class="alert alert-warning py-1.5 px-2 mb-0 rounded-2 small d-flex align-items-center gap-1.5"
          role="status"
          style="font-size: 0.72rem;"
        >
          <i class="pi pi-lock flex-shrink-0"></i>
          <span>Locked by an admin Always Override rule.</span>
        </div>

        <input
          v-model="searchQuery"
          type="text"
          class="form-control form-control-sm rounded-2 shadow-none border"
          placeholder="Filter fields..."
          aria-label="Filter form fields"
          autocomplete="off"
        />

        <div class="d-flex align-items-center gap-1 flex-wrap">
          <!--
          <button
            v-for="pill in stateFilterPills"
            :key="pill.value"
            type="button"
            class="btn btn-sm rounded-pill px-2 py-0.5 border"
            style="font-size: 0.68rem;"
            :class="stateFilter === pill.value ? 'btn-dark text-white border-dark' : 'btn-light text-secondary'"
            @click="stateFilter = pill.value"
          >{{ pill.label }} ({{ pill.count }})</button>
          -->
          <!-- Gene - Dec, 15, 2026: use bg-body-tertiary on inactive filter pills for dark mode contrast -->
          <button
            v-for="pill in stateFilterPills"
            :key="pill.value"
            type="button"
            class="btn btn-sm rounded-pill px-2 py-0.5 border"
            style="font-size: 0.68rem;"
            :class="stateFilter === pill.value ? 'btn-dark text-white border-dark' : 'btn-light bg-body-tertiary text-secondary'"
            @click="stateFilter = pill.value"
          >{{ pill.label }} ({{ pill.count }})</button>
        </div>

        <div class="d-flex flex-column gap-1.5 overflow-y-auto pe-1" style="max-height: 280px;">
          <div
            v-if="filteredFields.length === 0"
            class="text-center text-secondary small py-3 border rounded-2 bg-body-tertiary"
          >
            No fields match the current filter.
          </div>

          <div
            v-for="field in filteredFields"
            :key="field"
            class="d-flex align-items-center justify-content-between gap-2 py-1 px-2 rounded-2 border bg-body-tertiary"
          >
            <div class="min-w-0 flex-grow-1">
              <div class="d-flex align-items-center gap-1">
                <span class="small fw-medium text-body text-truncate">{{ resolveFieldLabel(field) }}</span>
                <span
                  v-if="isFieldReq(field)"
                  class="badge bg-info bg-opacity-15 text-info-emphasis rounded-pill px-1 py-0"
                  style="font-size: 0.6rem;"
                >Req</span>
              </div>
              <div class="font-monospace text-secondary text-truncate" style="font-size: 0.65rem;">
                {{ field }}
                <span v-if="isDefaultArchived(field)" class="ms-1 text-warning-emphasis">&bull; default archived</span>
              </div>
            </div>

            <div class="btn-group btn-group-sm flex-shrink-0" role="group" :aria-label="`State for ${resolveFieldLabel(field)}`">
              <button
                type="button"
                class="btn px-1.5 py-0.5 border"
                style="font-size: 0.67rem;"
                :class="fieldStateOf(field) === 'active' ? 'bg-success bg-opacity-15 text-success border-success border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                :disabled="isLocked || isSaving"
                @click="setFieldState(field, 'active')"
              >Show</button>
              <!-- <button
                type="button"
                class="btn px-1.5 py-0.5 border"
                style="font-size: 0.67rem;"
                :class="fieldStateOf(field) === 'archived' ? 'bg-warning bg-opacity-20 text-warning-emphasis border-warning border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                :disabled="isLocked || isSaving"
                @click="setFieldState(field, 'archived')"
              >Archive</button>
              <button
                type="button"
                class="btn px-1.5 py-0.5 border"
                style="font-size: 0.67rem;"
                :class="fieldStateOf(field) === 'hidden' ? 'bg-danger bg-opacity-15 text-danger border-danger border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                :disabled="isLocked || isSaving"
                @click="setFieldState(field, 'hidden')"
              >Hide</button> -->
              <!-- Gene - Dec, 15, 2026: lock active required fields from Archive/Hide -->
              <button
                type="button"
                class="btn px-1.5 py-0.5 border"
                style="font-size: 0.67rem;"
                :class="fieldStateOf(field) === 'archived' ? 'bg-warning bg-opacity-20 text-warning-emphasis border-warning border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                :disabled="isLocked || isSaving || isRequiredLocked(field)"
                v-tooltip.top="isRequiredLocked(field) ? 'Required field must remain visible' : null"
                @click="setFieldState(field, 'archived')"
              >Archive</button>
              <button
                type="button"
                class="btn px-1.5 py-0.5 border"
                style="font-size: 0.67rem;"
                :class="fieldStateOf(field) === 'hidden' ? 'bg-danger bg-opacity-15 text-danger border-danger border-opacity-50 fw-semibold' : 'bg-body text-secondary'"
                :disabled="isLocked || isSaving || isRequiredLocked(field)"
                v-tooltip.top="isRequiredLocked(field) ? 'Required field must remain visible' : null"
                @click="setFieldState(field, 'hidden')"
              >Hide</button>
            </div>
          </div>
        </div>
      </div>
    </Popover>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import Button from 'primevue/button'
import Popover from 'primevue/popover'
import { useToast } from 'primevue/usetoast'
import { useAuthStore } from '../stores/auth'
import { useMenuTableSettingsStore } from '../stores/menuTableSettings'
import { usePermissions } from '../composables/usePermissions'
import {
  buildFormFieldRuleDiff,
  buildScopedFieldKey,
  hasFormRuleEntries,
  normalizeFieldKey,
  resolveEffectiveFormFieldConfig
} from '../utils/menuTableSettings'

const props = defineProps({
  endpoint: { type: String, required: true },
  routePath: { type: String, default: '' },
  fields: { type: Array, default: () => [] },
  requiredFields: { type: Array, default: () => [] },
  formatLabel: { type: Function, default: null }
})

const toast = useToast()
const authStore = useAuthStore()
const menuTableSettingsStore = useMenuTableSettingsStore()
const { isSuperAdmin, canAccess } = usePermissions()

const popoverRef = ref(null)
const searchQuery = ref('')
const stateFilter = ref('all')
const editScope = ref('user')

const isSaving = computed(() => menuTableSettingsStore.isSaving)

const canManageGlobal = computed(() =>
  Boolean(isSuperAdmin.value || canAccess('users-management.access-level') || canAccess('access-level-management'))
)

const targetScope = computed(() => (canManageGlobal.value && editScope.value === 'global' ? 'global' : 'user'))

// const effectiveConfig = computed(() =>
//   menuTableSettingsStore.getFormFieldConfig({
//     endpoint: props.endpoint,
//     routePath: props.routePath,
//     allFields: props.fields
//   })
// )
//
// const globalOnlyConfig = computed(() =>
//   resolveEffectiveFormFieldConfig({
//     tableKey: effectiveConfig.value.tableKey,
//     endpoint: props.endpoint,
//     routePath: props.routePath,
//     allFields: props.fields,
//     defaultArchivedSet: effectiveConfig.value.defaultArchivedSet,
//     globalMap: menuTableSettingsStore.formGlobalMap,
//     userMap: {},
//     overrideMap: {}
//   })
// )
// Gene - Dec, 15, 2026: pass requiredFields so active required fields stay locked to Show
const effectiveConfig = computed(() =>
  menuTableSettingsStore.getFormFieldConfig({
    endpoint: props.endpoint,
    routePath: props.routePath,
    allFields: props.fields,
    requiredFields: props.requiredFields
  })
)

const globalOnlyConfig = computed(() =>
  resolveEffectiveFormFieldConfig({
    tableKey: effectiveConfig.value.tableKey,
    endpoint: props.endpoint,
    routePath: props.routePath,
    allFields: props.fields,
    requiredFields: props.requiredFields,
    defaultArchivedSet: effectiveConfig.value.defaultArchivedSet,
    globalMap: menuTableSettingsStore.formGlobalMap,
    userMap: {},
    overrideMap: {}
  })
)

const activeConfig = computed(() => (targetScope.value === 'global' ? globalOnlyConfig.value : effectiveConfig.value))

const isLocked = computed(() => !canManageGlobal.value && effectiveConfig.value.isLockedByAdmin)

const activeSourceLabel = computed(() => activeConfig.value.source)

const hasSavedRuleInScope = computed(() => {
  const tableKey = effectiveConfig.value.tableKey
  if (!tableKey) return false
  if (targetScope.value === 'global') {
    return hasFormRuleEntries(menuTableSettingsStore.formGlobalMap[tableKey])
  }
  const uid = authStore.user?.id
  const scopedKey = buildScopedFieldKey(uid, tableKey)
  return scopedKey ? hasFormRuleEntries(menuTableSettingsStore.formUserMap[scopedKey]) : false
})

const requiredNormSet = computed(() => new Set((props.requiredFields || []).map(normalizeFieldKey)))

const resolveFieldLabel = (col) => {
  if (typeof props.formatLabel === 'function') return props.formatLabel(col)
  return String(col || '')
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase())
}

const isFieldReq = (col) => requiredNormSet.value.has(normalizeFieldKey(col))

// Gene - Dec, 15, 2026: block Archive/Hide on active required fields
const isRequiredLocked = (col) => Boolean(effectiveConfig.value.lockedRequiredSet?.has(normalizeFieldKey(col)))

const isDefaultArchived = (col) => effectiveConfig.value.defaultArchivedSet.has(normalizeFieldKey(col))

const fieldStateOf = (col) => activeConfig.value.stateByField[col] || 'active'

const summaryCounts = computed(() => ({
  all: props.fields.length,
  active: activeConfig.value.activeFields.length,
  archived: activeConfig.value.archivedFields.length,
  hidden: activeConfig.value.hiddenFields.length
}))

const customizedCount = computed(() => effectiveConfig.value.archivedFields.length + effectiveConfig.value.hiddenFields.length)

const stateFilterPills = computed(() => [
  { value: 'all', label: 'All', count: summaryCounts.value.all },
  { value: 'active', label: 'Active', count: summaryCounts.value.active },
  { value: 'archived', label: 'Archived', count: summaryCounts.value.archived },
  { value: 'hidden', label: 'Hidden', count: summaryCounts.value.hidden }
])

const filteredFields = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return (props.fields || []).filter((col) => {
    if (stateFilter.value !== 'all' && fieldStateOf(col) !== stateFilter.value) return false
    if (!q) return true
    return col.toLowerCase().includes(q) || resolveFieldLabel(col).toLowerCase().includes(q)
  })
})

const togglePopover = (event) => {
  popoverRef.value?.toggle(event)
}

// const persistStateMap = async (nextStates) => {
//   const tableKey = effectiveConfig.value.tableKey
//   if (!tableKey) return
//   const preserveDefaultOverride =
//     targetScope.value === 'user' && hasFormRuleEntries(menuTableSettingsStore.formGlobalMap[tableKey])
//   const diff = buildFormFieldRuleDiff(nextStates, effectiveConfig.value.defaultArchivedSet, {
//     preserveDefaultOverride
//   })
//
//   try {
//     await menuTableSettingsStore.saveFormFieldConfig({
//       scope: targetScope.value,
//       tableKey,
//       endpoint: props.endpoint,
//       routePath: props.routePath,
//       archived: diff.a,
//       unarchived: diff.u,
//       hidden: diff.h,
//       lockDefaults: diff.l
//     })
//   } catch (err) {
//     toast.add({
//       severity: 'error',
//       summary: 'Save Failed',
//       detail: err?.message || 'Unable to save form field settings.',
//       life: 4000
//     })
//   }
// }
//
// const setFieldState = async (field, nextState) => {
//   if (isLocked.value || isSaving.value) return
//   const nextStates = { ...activeConfig.value.stateByField, [field]: nextState }
//   const activeCount = (props.fields || []).filter((col) => (nextStates[col] || 'active') === 'active').length
//   if (activeCount === 0) {
//     toast.add({
//       severity: 'warn',
//       summary: 'Active Field Required',
//       detail: 'At least one form field must stay active.',
//       life: 2500
//     })
//     return
//   }
//   await persistStateMap(nextStates)
// }
//
// const showAllActive = async () => {
//   if (isLocked.value || isSaving.value) return
//   const nextStates = {}
//   for (const col of props.fields || []) {
//     nextStates[col] = 'active'
//   }
//   await persistStateMap(nextStates)
//   toast.add({
//     severity: 'success',
//     summary: 'Form Fields Updated',
//     detail: 'All fields are now active on this form.',
//     life: 2500
//   })
// }
//
// const resetScope = async () => {
//   if (isLocked.value || isSaving.value) return
//   const tableKey = effectiveConfig.value.tableKey
//   if (!tableKey) return
//   try {
//     await menuTableSettingsStore.clearFormFieldConfig({
//       scope: targetScope.value,
//       tableKey,
//       endpoint: props.endpoint,
//       routePath: props.routePath
//     })
//     toast.add({
//       severity: 'info',
//       summary: 'Form Fields Reset',
//       detail: `Cleared custom ${targetScope.value} form field rules.`,
//       life: 2500
//     })
//   } catch (err) {
//     toast.add({
//       severity: 'error',
//       summary: 'Reset Failed',
//       detail: err?.message || 'Unable to reset form field settings.',
//       life: 4000
//     })
//   }
// }

// Gene - Dec, 15, 2026: return save status, block required-field hiding, and report local-only saves
const persistStateMap = async (nextStates) => {
  const tableKey = effectiveConfig.value.tableKey
  if (!tableKey) return false
  const preserveDefaultOverride =
    targetScope.value === 'user' && hasFormRuleEntries(menuTableSettingsStore.formGlobalMap[tableKey])
  const diff = buildFormFieldRuleDiff(nextStates, effectiveConfig.value.defaultArchivedSet, {
    preserveDefaultOverride
  })

  try {
    await menuTableSettingsStore.saveFormFieldConfig({
      scope: targetScope.value,
      tableKey,
      endpoint: props.endpoint,
      routePath: props.routePath,
      archived: diff.a,
      unarchived: diff.u,
      hidden: diff.h,
      lockDefaults: diff.l
    })
    return true
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Save Failed',
      detail: err?.message || 'Unable to save form field settings.',
      life: 4000
    })
    return false
  }
}

const setFieldState = async (field, nextState) => {
  if (isLocked.value || isSaving.value) return
  if (isRequiredLocked(field) && nextState !== 'active') {
    toast.add({
      severity: 'warn',
      summary: 'Required Field Locked',
      detail: 'Active required fields must remain visible.',
      life: 2500
    })
    return
  }
  const nextStates = { ...activeConfig.value.stateByField, [field]: nextState }
  const activeCount = (props.fields || []).filter((col) => (nextStates[col] || 'active') === 'active').length
  if (activeCount === 0) {
    toast.add({
      severity: 'warn',
      summary: 'Active Field Required',
      detail: 'At least one form field must stay active.',
      life: 2500
    })
    return
  }
  await persistStateMap(nextStates)
}

const showAllActive = async () => {
  if (isLocked.value || isSaving.value) return
  const nextStates = {}
  for (const col of props.fields || []) {
    nextStates[col] = 'active'
  }
  const ok = await persistStateMap(nextStates)
  if (!ok) return
  if (menuTableSettingsStore.lastSaveWasLocalOnly) {
    toast.add({
      severity: 'info',
      summary: 'Saved Locally (This Browser)',
      detail: 'API save is restricted for this account. Form fields are saved in local storage.',
      life: 3500
    })
    return
  }
  toast.add({
    severity: 'success',
    summary: 'Form Fields Updated',
    detail: 'All fields are now active on this form.',
    life: 2500
  })
}

const resetScope = async () => {
  if (isLocked.value || isSaving.value) return
  const tableKey = effectiveConfig.value.tableKey
  if (!tableKey) return
  try {
    await menuTableSettingsStore.clearFormFieldConfig({
      scope: targetScope.value,
      tableKey,
      endpoint: props.endpoint,
      routePath: props.routePath
    })
    if (menuTableSettingsStore.lastSaveWasLocalOnly) {
      toast.add({
        severity: 'info',
        summary: 'Saved Locally (This Browser)',
        detail: 'API save is restricted for this account. Form rules were cleared locally.',
        life: 3500
      })
      return
    }
    toast.add({
      severity: 'info',
      summary: 'Form Fields Reset',
      detail: `Cleared custom ${targetScope.value} form field rules.`,
      life: 2500
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Reset Failed',
      detail: err?.message || 'Unable to reset form field settings.',
      life: 4000
    })
  }
}
</script>
