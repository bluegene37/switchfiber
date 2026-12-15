<!-- Gene - Dec, 15, 2026: prompt for Visited By and Onsite Remarks when a Service Order is Rescheduled or Failed -->
<template>
  <Dialog
    class="sfa-tracker-dialog-so-visit-remarks"
    :visible="visible"
    modal
    :header="dialogHeader"
    :closable="!saving"
    :closeOnEscape="!saving"
    :style="{ width: '92vw', maxWidth: '520px' }"
    @update:visible="onDialogVisibleChange"
  >
    <div class="d-flex flex-column gap-3 py-1">
      <div v-if="recordSubtitle" class="small fw-semibold text-secondary">
        {{ recordSubtitle }}
      </div>

      <div v-if="errorMessage" class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2">
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>{{ errorMessage }}</span>
      </div>

      <div class="small text-secondary">
        <strong class="text-body">{{ fieldLabel || 'Visit Status' }}</strong> is set to
        <span
          class="badge rounded-pill ms-1"
          :class="statusBadgeClass"
        >
          {{ statusValue || 'Updated' }}
        </span>
        . Enter who visited and onsite remarks before saving.
      </div>

      <div class="d-flex flex-column gap-1.5">
        <label for="so-visit-by-input" class="form-label small fw-semibold text-body mb-0">
          Visited By <span class="text-danger">*</span>
        </label>
        <Select
          id="so-visit-by-input"
          v-model="visitByText"
          :options="mergedVisitorOptions"
          :editable="true"
          :filter="true"
          :showClear="true"
          :disabled="saving"
          placeholder="Select or type who visited..."
          class="w-100 p-inputtext-sm"
        />
      </div>

      <div class="d-flex flex-column gap-1.5">
        <label for="so-onsite-remarks-input" class="form-label small fw-semibold text-body mb-0">
          Onsite Remarks <span class="text-danger">*</span>
        </label>
        <Textarea
          id="so-onsite-remarks-input"
          v-model="onsiteRemarksText"
          rows="3"
          autoResize
          maxlength="1000"
          :disabled="saving"
          placeholder="Enter onsite remarks..."
          class="w-100 p-inputtext-sm"
        />
        <span v-if="isMissingRequired" class="small text-secondary">
          Visited By and Onsite Remarks are required when marking a Service Order Rescheduled or Failed.
        </span>
      </div>
    </div>

    <template #footer>
      <div class="d-flex justify-content-end gap-2 mt-2 sfa-tracker-dialog-so-visit-remarks-footer">
        <Button
          label="Cancel"
          icon="pi pi-times"
          class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3"
          :disabled="saving"
          @click="handleCancel"
        />
        <Button
          label="Save Details"
          icon="pi pi-check"
          class="p-button-primary p-button-sm rounded-3 px-3.5 shadow-xs"
          :loading="saving"
          :disabled="!canConfirm"
          @click="handleConfirm"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import Button from 'primevue/button'

const props = defineProps({
  visible: { type: Boolean, default: false },
  statusValue: { type: String, default: '' },
  fieldLabel: { type: String, default: 'Visit Status' },
  recordSubtitle: { type: String, default: '' },
  initialVisitBy: { type: String, default: '' },
  initialOnsiteRemarks: { type: String, default: '' },
  visitorOptions: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' }
})

const emit = defineEmits(['update:visible', 'confirm', 'cancel'])

const visitByText = ref('')
const onsiteRemarksText = ref('')

watch(
  () => props.visible,
  (open) => {
    if (open) {
      visitByText.value = String(props.initialVisitBy || '').trim()
      onsiteRemarksText.value = String(props.initialOnsiteRemarks || '').trim()
    }
  },
  { immediate: true }
)

const mergedVisitorOptions = computed(() => {
  const seen = new Set()
  const out = []
  const add = (val) => {
    const clean = String(val ?? '').trim()
    if (!clean) return
    const key = clean.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(clean)
  }

  for (const item of Array.isArray(props.visitorOptions) ? props.visitorOptions : []) {
    add(item)
  }
  add(props.initialVisitBy)
  return out
})

const dialogHeader = computed(() => (
  props.statusValue ? `Visit Details (${props.statusValue})` : 'Visit Details'
))

const statusBadgeClass = computed(() => (
  String(props.statusValue || '').trim().toLowerCase() === 'failed'
    ? 'bg-danger bg-opacity-15 text-danger border border-danger border-opacity-25'
    : 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
))

const normalizedVisitBy = computed(() => String(visitByText.value ?? '').trim().slice(0, 100))
const normalizedOnsiteRemarks = computed(() => String(onsiteRemarksText.value ?? '').trim().slice(0, 1000))
const isMissingRequired = computed(() => (
  normalizedVisitBy.value.length === 0 || normalizedOnsiteRemarks.value.length === 0
))
const canConfirm = computed(() => !isMissingRequired.value && !props.saving)

const handleCancel = () => {
  if (props.saving) return
  emit('cancel')
  emit('update:visible', false)
}

const handleConfirm = () => {
  if (!canConfirm.value) return
  emit('confirm', {
    visitBy: normalizedVisitBy.value,
    visitRemarks: normalizedOnsiteRemarks.value
  })
}

const onDialogVisibleChange = (nextVisible) => {
  if (!nextVisible) {
    handleCancel()
  } else {
    emit('update:visible', true)
  }
}
</script>
