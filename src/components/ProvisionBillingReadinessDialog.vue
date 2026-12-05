<!-- Gene - Dec, 5, 2026: readiness check modal before provisioning BillingDetails from an Activated Job Order -->
<template>
  <Dialog
    class="sfa-tracker-dialog-provision-billing"
    :visible="visible"
    modal
    header="Provision Billing Account Check"
    :style="{ width: '90vw', maxWidth: '560px' }"
    :closable="!submitting"
    @update:visible="emit('update:visible', $event)"
  >
    <div v-if="loading" class="py-4 text-center small text-secondary d-flex flex-column align-items-center gap-2">
      <i class="pi pi-spin pi-spinner fs-4 text-primary" aria-hidden="true"></i>
      <span>Checking existing Billing accounts and Job Order fields...</span>
    </div>

    <div v-else class="d-flex flex-column gap-3 py-1">
      <div v-if="subscriberTitle" class="small text-secondary">
        Preparing billing record for <strong class="text-body">{{ subscriberTitle }}</strong>.
      </div>

      <div
        v-if="readiness?.hasDuplicate"
        class="alert alert-danger py-2 px-3 mb-0 small rounded-3 d-flex flex-column gap-2 sfa-tracker-provision-duplicate-alert"
        role="alert"
      >
        <div class="d-flex align-items-start gap-2">
          <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <div>
            <strong>Duplicate Billing Account Detected:</strong>
            {{ duplicateWarningMessage }}
          </div>
        </div>
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-1">
          <button
            type="button"
            class="btn btn-sm btn-outline-danger rounded-3 px-2.5 py-1 fw-semibold"
            @click="emit('open-existing-billing', readiness.existingMatch)"
          >
            <i class="pi pi-external-link me-1" style="font-size: 0.72rem;"></i>
            Open Existing Billing Record
          </button>
        </div>
      </div>

      <FormGuardBanner
        v-if="nonDuplicateWarnings.length > 0"
        :warnings="nonDuplicateWarnings"
        class="mb-0"
      />

      <div v-if="checklistItems.length > 0" class="border rounded-3 overflow-hidden bg-body-tertiary">
        <div class="px-3 py-2 border-bottom small fw-semibold text-body d-flex align-items-center justify-content-between">
          <span>Readiness Checklist</span>
          <span
            class="badge rounded-pill"
            :class="readiness?.missingCount > 0 ? 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25' : 'bg-success bg-opacity-15 text-success border border-success border-opacity-25'"
          >
            {{ readiness?.missingCount > 0 ? `${readiness.missingCount} item(s) need attention` : 'Ready' }}
          </span>
        </div>
        <div class="divide-y">
          <div
            v-for="item in checklistItems"
            :key="item.key"
            class="px-3 py-2 d-flex align-items-start justify-content-between gap-2 border-bottom small bg-body"
          >
            <div class="d-flex align-items-start gap-2 min-w-0">
              <i
                :class="['pi', checklistIconFor(item.status), 'mt-0.5 flex-shrink-0']"
                aria-hidden="true"
              ></i>
              <div class="min-w-0">
                <div class="fw-medium text-body">{{ item.label }}</div>
                <div v-if="item.note" class="text-secondary" style="font-size: 0.75rem;">{{ item.note }}</div>
              </div>
            </div>
            <span
              class="fw-semibold text-end text-break"
              :class="item.status === 'ok' ? 'text-body' : (item.status === 'missing' ? 'text-danger' : 'text-warning-emphasis')"
            >
              {{ item.value }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="readiness?.hasDuplicate"
        class="form-check small px-3 py-2 rounded-3 bg-body-tertiary border border-danger border-opacity-25"
      >
        <input
          id="provision-billing-dup-ack"
          v-model="duplicateAcknowledged"
          type="checkbox"
          class="form-check-input ms-0 me-2"
        />
        <label for="provision-billing-dup-ack" class="form-check-label fw-medium text-body">
          I confirmed this is not a duplicate and want to provision anyway
        </label>
      </div>

      <div class="small text-secondary d-flex align-items-start gap-2">
        <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>
          RADIUS account creation (<code class="text-reset">POST /api/RadiusUser</code>) is handled by the backend if not auto-synced.
        </span>
      </div>
    </div>

    <template #footer>
      <div class="d-flex justify-content-end gap-2 mt-2 sfa-tracker-dialog-provision-billing-footer">
        <Button
          label="Cancel"
          icon="pi pi-times"
          class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3"
          :disabled="submitting"
          @click="emit('update:visible', false)"
        />
        <Button
          label="Confirm Provision Billing"
          icon="pi pi-check"
          class="p-button-success p-button-sm rounded-3 px-3 shadow-xs sfa-tracker-confirm-provision-btn"
          :loading="submitting"
          :disabled="!canConfirmProvision"
          @click="emit('confirm')"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import FormGuardBanner from './FormGuardBanner.vue'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  loading: {
    type: Boolean,
    default: false
  },
  submitting: {
    type: Boolean,
    default: false
  },
  readiness: {
    type: Object,
    default: null
  },
  jobOrder: {
    type: Object,
    default: null
  }
})

const emit = defineEmits(['update:visible', 'confirm', 'open-existing-billing'])

const duplicateAcknowledged = ref(false)

watch(
  [() => props.visible, () => props.readiness],
  ([vis]) => {
    if (vis) duplicateAcknowledged.value = false
  }
)

const subscriberTitle = computed(() => {
  const jo = props.jobOrder
  if (!jo || typeof jo !== 'object') return ''
  const fullName = jo.fullName || [jo.firstName, jo.middleInitial, jo.lastName].filter(Boolean).join(' ').trim()
  const acct = props.readiness?.resolvedAccountNo || jo.accountNo || jo.applicationId || jo.id
  if (fullName && acct) return `${fullName} (#${acct})`
  return fullName || (acct ? `#${acct}` : '')
})

const checklistItems = computed(() => (
  Array.isArray(props.readiness?.checklist) ? props.readiness.checklist : []
))

const nonDuplicateWarnings = computed(() => (
  (Array.isArray(props.readiness?.warnings) ? props.readiness.warnings : [])
    .filter(w => w && w.code !== 'BILLING_ALREADY_EXISTS')
))

const duplicateWarningMessage = computed(() => {
  const match = (Array.isArray(props.readiness?.warnings) ? props.readiness.warnings : [])
    .find(w => w && w.code === 'BILLING_ALREADY_EXISTS')
  return match?.message || 'A billing record already exists for this subscriber.'
})

const canConfirmProvision = computed(() => (
  !props.loading &&
  !props.submitting &&
  Boolean(props.readiness) &&
  (!props.readiness.hasDuplicate || duplicateAcknowledged.value)
))

const checklistIconFor = (status) => {
  if (status === 'ok') return 'pi-check-circle text-success'
  if (status === 'missing') return 'pi-times-circle text-danger'
  return 'pi-exclamation-triangle text-warning'
}
</script>
