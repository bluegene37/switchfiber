<!-- Gene - Dec, 15, 2026: prompt for Status Remarks when a Job Order is set to Rescheduled or Failed -->
<template>
  <Dialog
    class="sfa-tracker-dialog-jo-status-remarks"
    :visible="visible"
    modal
    :header="dialogHeader"
    :style="{ width: '92vw', maxWidth: '520px' }"
    @update:visible="onDialogVisibleChange"
  >
    <div class="d-flex flex-column gap-3 py-1">
      <div class="small text-secondary">
        <strong class="text-body">{{ fieldLabel || 'Status' }}</strong> is set to
        <span
          class="badge rounded-pill ms-1"
          :class="statusBadgeClass"
        >
          {{ statusValue || 'Updated' }}
        </span>
        . Pick a reason below or enter custom remarks before saving.
      </div>

      <div v-if="reasonOptions.length > 0" class="d-flex flex-column gap-1.5">
        <span class="small fw-semibold text-body">Common Reasons</span>
        <div class="d-flex flex-wrap gap-1.5">
          <button
            v-for="reason in reasonOptions"
            :key="reason"
            type="button"
            class="btn btn-sm rounded-pill px-2.5 py-1 fw-medium"
            :class="isReasonSelected(reason) ? 'btn-primary shadow-xs' : 'btn-outline-secondary'"
            @click="selectReason(reason)"
          >
            {{ reason }}
          </button>
        </div>
      </div>

      <div class="d-flex flex-column gap-1.5">
        <label for="jo-status-remarks-input" class="form-label small fw-semibold text-body mb-0">
          Status Remarks <span class="text-danger">*</span>
        </label>
        <Textarea
          id="jo-status-remarks-input"
          v-model="remarksText"
          rows="3"
          autoResize
          placeholder="Select a reason above or type status remarks..."
          class="w-100 p-inputtext-sm"
        />
        <span v-if="!canConfirm" class="small text-secondary">
          Remarks are required when marking a Job Order Rescheduled or Failed.
        </span>
      </div>
    </div>

    <template #footer>
      <div class="d-flex justify-content-end gap-2 mt-2 sfa-tracker-dialog-jo-status-remarks-footer">
        <Button
          label="Cancel"
          icon="pi pi-times"
          class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3"
          @click="handleCancel"
        />
        <Button
          label="Save Remarks"
          icon="pi pi-check"
          class="p-button-primary p-button-sm rounded-3 px-3.5 shadow-xs"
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
import Textarea from 'primevue/textarea'
import Button from 'primevue/button'
import { JOB_ORDER_STATUS_REMARK_REASONS } from '../utils/jobOrderWorkflow'

const props = defineProps({
  visible: { type: Boolean, default: false },
  statusValue: { type: String, default: '' },
  fieldLabel: { type: String, default: 'Status' },
  initialRemarks: { type: String, default: '' },
  reasons: { type: Array, default: () => JOB_ORDER_STATUS_REMARK_REASONS }
})

const emit = defineEmits(['update:visible', 'confirm', 'cancel'])

const remarksText = ref('')

watch(
  () => props.visible,
  (open) => {
    if (open) {
      remarksText.value = String(props.initialRemarks || '').trim()
    }
  },
  { immediate: true }
)

const reasonOptions = computed(() => (
  Array.isArray(props.reasons) && props.reasons.length > 0
    ? props.reasons
    : JOB_ORDER_STATUS_REMARK_REASONS
))

const dialogHeader = computed(() => (
  props.statusValue ? `Status Remarks (${props.statusValue})` : 'Status Remarks'
))

const statusBadgeClass = computed(() => (
  String(props.statusValue || '').trim().toLowerCase() === 'failed'
    ? 'bg-danger bg-opacity-15 text-danger border border-danger border-opacity-25'
    : 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
))

const normalizedRemarks = computed(() => remarksText.value.trim())
const canConfirm = computed(() => normalizedRemarks.value.length > 0)

const selectReason = (reason) => {
  remarksText.value = String(reason || '').trim()
}

const isReasonSelected = (reason) => (
  normalizedRemarks.value.toLowerCase() === String(reason || '').trim().toLowerCase()
)

const handleCancel = () => {
  emit('cancel')
  emit('update:visible', false)
}

const handleConfirm = () => {
  if (!canConfirm.value) return
  emit('confirm', normalizedRemarks.value)
}

const onDialogVisibleChange = (nextVisible) => {
  if (!nextVisible) {
    handleCancel()
  } else {
    emit('update:visible', true)
  }
}
</script>
