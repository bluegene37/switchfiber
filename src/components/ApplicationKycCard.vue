<!-- Gene - Dec, 2, 2026: Automated KYC & Red-Flag Report card rendered inside Application View Details modal -->
<template>
  <div
    class="card border rounded-3 p-3 mb-3 bg-body-tertiary shadow-sm border-start border-4 sfa-tracker-application-kyc-card"
    :class="cardAccentClass"
  >
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-2 border-bottom">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <h6 class="fw-bold mb-0 text-body d-flex align-items-center gap-2">
          <i class="pi pi-shield text-primary" aria-hidden="true"></i>
          <span>Automated KYC &amp; Red-Flag Check</span>
        </h6>
        <span
          class="badge rounded-pill border d-inline-flex align-items-center gap-1 px-2.5 py-1 fw-semibold"
          :class="badgeMeta.badgeClass"
        >
          <i :class="['pi', badgeMeta.icon]" style="font-size: 0.72rem;" aria-hidden="true"></i>
          <span>{{ badgeMeta.label }}</span>
        </span>
        <span
          v-if="evaluation.score > 0"
          class="badge bg-secondary-subtle text-secondary border rounded-pill px-2 py-0.5 small fw-semibold"
        >
          Risk Score: {{ evaluation.score }}/100
        </span>
      </div>

      <div v-if="!readOnly" class="d-flex flex-wrap align-items-center gap-2">
        <Button
          label="Mark as Duplicate"
          icon="pi pi-copy"
          class="p-button-outlined p-button-danger p-button-sm rounded-3 px-2.5 sfa-tracker-kyc-mark-duplicate-btn"
          :loading="savingStatus"
          :disabled="savingStatus || isAlreadyDuplicate"
          @click="onMarkStatus('Duplicate')"
        />
        <Button
          label="Mark as Cancelled"
          icon="pi pi-ban"
          class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-2.5 sfa-tracker-kyc-mark-cancelled-btn"
          :loading="savingStatus"
          :disabled="savingStatus || isAlreadyCancelled"
          @click="onMarkStatus('Cancelled')"
        />
        <!-- Gene - Dec, 5, 2026: note that manual KYC verification is saved per browser -->
        <!--
        <Button
          v-if="evaluation.rawFlagged && !evaluation.isVerifiedOverride"
          label="Mark Verified OK"
          icon="pi pi-check-circle"
          class="p-button-outlined p-button-success p-button-sm rounded-3 px-2.5 sfa-tracker-kyc-verify-btn"
          :disabled="savingStatus"
          @click="onToggleVerified(true)"
        />
        -->
        <Button
          v-if="evaluation.rawFlagged && !evaluation.isVerifiedOverride"
          label="Mark Verified OK"
          icon="pi pi-check-circle"
          class="p-button-outlined p-button-success p-button-sm rounded-3 px-2.5 sfa-tracker-kyc-verify-btn"
          title="Saved in this browser only"
          :disabled="savingStatus"
          @click="onToggleVerified(true)"
        />
        <Button
          v-else-if="evaluation.isVerifiedOverride"
          label="Undo Verification"
          icon="pi pi-undo"
          class="p-button-text p-button-secondary p-button-sm rounded-3 px-2 sfa-tracker-kyc-unverify-btn"
          :disabled="savingStatus"
          @click="onToggleVerified(false)"
        />
      </div>
    </div>

    <div v-if="loadingImages" class="small text-secondary d-flex align-items-center gap-2 mb-2">
      <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
      <span>Syncing uploaded KYC photos…</span>
    </div>

    <div
      v-if="evaluation.isVerifiedOverride"
      class="alert alert-info py-2 px-3 mb-2 small rounded-3 d-flex align-items-start gap-2 sfa-tracker-kyc-verified-banner"
    >
      <i class="pi pi-verified mt-0.5" aria-hidden="true"></i>
      <div>
        <strong>Manually verified OK</strong>
        by {{ evaluation.override?.verifiedBy || 'Admin' }}
        <span v-if="verifiedTimestampText"> on {{ verifiedTimestampText }}</span>
        <!-- Gene - Dec, 5, 2026: clarify local browser persistence -->
        <span class="text-secondary"> (Saved on this browser only)</span>.
        <span v-if="evaluation.flags.length > 0">
          Original automated checks remain listed below for audit visibility.
        </span>
      </div>
    </div>

    <div v-if="evaluation.flags.length > 0" class="d-flex flex-column gap-2">
      <div
        v-for="flag in evaluation.flags"
        :key="flag.code"
        class="p-2 rounded-3 bg-body border d-flex flex-column gap-1.5 sfa-tracker-kyc-flag-row"
      >
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span
              class="badge rounded-pill border px-2 py-0.5 fw-semibold"
              style="font-size: 0.7rem;"
              :class="severityBadgeClass(flag.severity)"
            >
              {{ severityLabel(flag.severity) }}
            </span>
            <span class="fw-semibold text-body small">{{ flag.title }}</span>
          </div>
          <span class="text-secondary" style="font-size: 0.72rem;">+{{ flag.weight }} pts</span>
        </div>

        <div class="small text-secondary">{{ flag.detail }}</div>

        <div
          v-if="Array.isArray(flag.relatedMatches) && flag.relatedMatches.length > 0"
          class="d-flex flex-wrap align-items-center gap-1.5 pt-1"
        >
          <span class="text-secondary fw-medium" style="font-size: 0.72rem;">Matching Applications:</span>
          <button
            v-for="match in flag.relatedMatches"
            :key="`${flag.code}-${match.key}`"
            type="button"
            class="btn btn-sm btn-outline-primary rounded-pill px-2 py-0 d-inline-flex align-items-center gap-1 sfa-tracker-kyc-related-btn"
            style="font-size: 0.72rem; line-height: 1.5;"
            @click="onInspectRelated(match.key)"
          >
            <span>#{{ match.displayId }}</span>
            <!-- <span v-if="match.status" class="opacity-75">&middot; {{ match.status }}</span> -->
            <!-- Gene - Dec, 13, 2026: show related application status using configured Status.color -->
            <StatusBadge v-if="match.status" type="APPLICATION" :value="match.status" size="sm" />
          </button>
        </div>
      </div>
    </div>

    <div v-else class="small text-success d-flex align-items-center gap-2 py-1">
      <i class="pi pi-check-circle" aria-hidden="true"></i>
      <span>No red flags, duplicates, or missing KYC documents detected in this date window.</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import Button from 'primevue/button'
import {
  KYC_RISK_LEVELS,
  getKycBadgeMeta,
  pickApplicationField
} from '../utils/applicationKycChecker'
import { normalizeStatusToken } from '../utils/applicationJobOrderAutomation'
// Gene - Dec, 13, 2026: import StatusBadge for related match status pills
import StatusBadge from './StatusBadge.vue'

const props = defineProps({
  evaluation: {
    type: Object,
    required: true
  },
  record: {
    type: Object,
    default: () => ({})
  },
  savingStatus: {
    type: Boolean,
    default: false
  },
  readOnly: {
    type: Boolean,
    default: false
  },
  loadingImages: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['mark-status', 'toggle-verified', 'inspect-related'])

const badgeMeta = computed(() => getKycBadgeMeta(props.evaluation))

const cardAccentClass = computed(() => {
  const level = props.evaluation?.level || KYC_RISK_LEVELS.CLEAN
  if (level === KYC_RISK_LEVELS.HIGH) return 'border-danger'
  if (level === KYC_RISK_LEVELS.MEDIUM) return 'border-warning'
  if (level === KYC_RISK_LEVELS.VERIFIED) return 'border-info'
  return 'border-success'
})

const currentStatusToken = computed(() => {
  const raw = pickApplicationField(props.record, 'status', 'Status')
  return normalizeStatusToken(raw)
})

const isAlreadyDuplicate = computed(() => currentStatusToken.value === 'duplicate')
const isAlreadyCancelled = computed(() => currentStatusToken.value === 'cancelled' || currentStatusToken.value === 'canceled')

const formatVerifiedDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return d.toLocaleString()
}

const verifiedTimestampText = computed(() => formatVerifiedDate(props.evaluation?.override?.verifiedAt))

const severityBadgeClass = (severity) => {
  if (severity === 'high') return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  if (severity === 'medium') return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  return 'bg-secondary-subtle text-secondary border-secondary border-opacity-25'
}

const severityLabel = (severity) => {
  if (severity === 'high') return 'High Risk'
  if (severity === 'medium') return 'Medium Risk'
  return 'Info'
}

const onMarkStatus = (nextStatus) => emit('mark-status', nextStatus)
const onToggleVerified = (verified) => emit('toggle-verified', verified)
const onInspectRelated = (relatedKey) => emit('inspect-related', relatedKey)
</script>
