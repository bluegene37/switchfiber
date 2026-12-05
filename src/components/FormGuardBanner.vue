<!-- Gene - Dec, 5, 2026: reusable warning/info banner strip for Create, Edit, Delete, and Create-JO dialogs -->
<template>
  <div
    v-if="normalizedWarnings.length > 0"
    class="d-flex flex-column gap-2 mb-3 sfa-tracker-form-guard-banner"
  >
    <div
      v-for="(item, idx) in normalizedWarnings"
      :key="item.code || `guard-${idx}`"
      class="alert py-2 px-3 mb-0 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-form-guard-item"
      :class="alertClassFor(item.severity)"
      role="status"
    >
      <i :class="['pi', iconClassFor(item.severity), 'mt-0.5 flex-shrink-0']" aria-hidden="true"></i>
      <div class="flex-grow-1">
        <strong v-if="item.title" class="me-1">{{ item.title }}:</strong>
        <span>{{ item.message }}</span>
        <button
          v-if="item.actionLabel"
          type="button"
          class="btn btn-sm btn-link p-0 text-decoration-underline fw-semibold text-reset ms-2 align-baseline sfa-tracker-form-guard-action-btn"
          @click="emit('action', item)"
        >
          {{ item.actionLabel }}
        </button>
      </div>
    </div>

    <div
      v-if="requireAcknowledge"
      class="form-check small px-3 py-2 rounded-3 bg-body-tertiary border border-danger border-opacity-25 sfa-tracker-form-guard-ack"
    >
      <input
        :id="checkboxId"
        type="checkbox"
        class="form-check-input ms-0 me-2"
        :checked="acknowledged"
        @change="onAcknowledgeChange"
      />
      <label :for="checkboxId" class="form-check-label fw-medium text-body">
        {{ acknowledgeLabel }}
      </label>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  warnings: {
    type: Array,
    default: () => []
  },
  requireAcknowledge: {
    type: Boolean,
    default: false
  },
  acknowledged: {
    type: Boolean,
    default: false
  },
  acknowledgeLabel: {
    type: String,
    default: 'I understand these warnings and want to continue'
  },
  checkboxId: {
    type: String,
    default: 'form-guard-ack-checkbox'
  }
})

const emit = defineEmits(['action', 'update:acknowledged'])

const normalizedWarnings = computed(() => (
  (Array.isArray(props.warnings) ? props.warnings : [])
    .filter(item => item && typeof item === 'object' && item.message)
))

const alertClassFor = (severity) => {
  if (severity === 'danger') return 'alert-danger'
  if (severity === 'info') return 'alert-info'
  return 'alert-warning'
}

const iconClassFor = (severity) => {
  if (severity === 'danger') return 'pi-exclamation-circle'
  if (severity === 'info') return 'pi-info-circle'
  return 'pi-exclamation-triangle'
}

const onAcknowledgeChange = (event) => {
  emit('update:acknowledged', Boolean(event?.target?.checked))
}
</script>
