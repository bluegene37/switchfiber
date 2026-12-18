<!-- Gene - Dec, 18, 2026: confirmation modal before forcing a status change on a clocked-in JO or SO -->
<template>
  <Dialog
    class="sfa-tracker-dialog-work-clock-force-status"
    :visible="visible"
    modal
    header="Force Status Change"
    :closable="!busy"
    :closeOnEscape="!busy"
    :style="{ width: '92vw', maxWidth: '540px' }"
    @update:visible="onDialogVisibleChange"
  >
    <div class="d-flex flex-column gap-3 py-1">
      <div v-if="displaySubtitle" class="small fw-semibold text-secondary">
        {{ displaySubtitle }}
      </div>

      <div
        v-if="errorMessage"
        class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>{{ errorMessage }}</span>
      </div>

      <div
        class="alert alert-warning py-2.5 px-3 mb-0 small rounded-3 d-flex flex-column gap-2"
        role="status"
      >
        <div class="d-flex align-items-start gap-2">
          <i class="pi pi-lock mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <div class="flex-grow-1">
            <strong>{{ liveSummary.usersSummary || 'A technician' }}</strong>
            {{ usersVerb }} currently clocked in on this {{ entityLabel }}.
            Changing the status while field work is active can conflict with mobile updates.
          </div>
        </div>

        <div v-if="liveSummary.sessions.length > 0" class="d-flex flex-column gap-1.5 pt-1 border-top border-warning border-opacity-25">
          <div
            v-for="sess in liveSummary.sessions"
            :key="sess.sessionUid || sess.id || sess.userId"
            class="d-flex align-items-center justify-content-between gap-2 flex-wrap bg-body rounded-2 px-2.5 py-1.5 border border-warning border-opacity-25"
          >
            <div class="d-flex flex-column min-w-0">
              <span class="fw-semibold text-body text-truncate">
                {{ sessionDisplayName(sess) }}
              </span>
              <span class="text-secondary" style="font-size: 0.74rem;">
                Started {{ formatStartedTime(sess.startedAtUtc) }}
                <template v-if="sess.source">
                  ({{ formatWorkClockSource(sess.source) }})
                </template>
              </span>
            </div>
            <span class="badge bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25 font-monospace fw-semibold">
              {{ formatClockTimer(computeLiveElapsedSeconds(sess, nowMs)) }}
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="statusChanges.length > 0"
        class="border rounded-3 p-2.5 bg-body-tertiary d-flex flex-column gap-1.5 small"
      >
        <div class="fw-semibold text-body">Pending Status Change</div>
        <div
          v-for="item in statusChanges"
          :key="item.label"
          class="d-flex align-items-center justify-content-between gap-2 flex-wrap"
        >
          <span class="text-secondary">{{ item.label }}:</span>
          <span class="fw-semibold text-body">
            <span>{{ item.from || 'None' }}</span>
            <i class="pi pi-arrow-right mx-1.5 text-secondary" style="font-size: 0.7rem;" aria-hidden="true"></i>
            <span class="text-danger">{{ item.to }}</span>
          </span>
        </div>
      </div>

      <div
        v-if="canStopClock && liveSummary.isClockedIn"
        class="border rounded-3 p-2.5 bg-body-tertiary d-flex flex-column gap-2"
      >
        <div class="form-check small mb-0">
          <input
            id="work-clock-force-stop-checkbox"
            v-model="stopActiveClocks"
            type="checkbox"
            class="form-check-input"
            :disabled="busy"
          />
          <label for="work-clock-force-stop-checkbox" class="form-check-label fw-medium text-body">
            Stop active running clock(s) first (recommended if the technician forgot to clock out)
          </label>
        </div>

        <div v-if="stopActiveClocks" class="d-flex flex-column gap-1">
          <label for="work-clock-force-stop-notes" class="form-label small text-secondary mb-0">
            Stop Clock Note (optional)
          </label>
          <input
            id="work-clock-force-stop-notes"
            v-model="stopNotes"
            type="text"
            maxlength="500"
            class="form-control form-control-sm"
            :disabled="busy"
            :placeholder="DEFAULT_FORCE_STOP_CLOCK_NOTE"
          />
        </div>
      </div>

      <div class="form-check small px-3 py-2 rounded-3 bg-body-tertiary border border-danger border-opacity-25 sfa-tracker-form-guard-ack mb-0">
        <input
          id="work-clock-force-ack-checkbox"
          v-model="acknowledged"
          type="checkbox"
          class="form-check-input ms-0 me-2"
          :disabled="busy"
        />
        <label for="work-clock-force-ack-checkbox" class="form-check-label fw-medium text-body">
          I understand this order is currently clocked in and want to force the status change.
        </label>
      </div>
    </div>

    <template #footer>
      <div class="d-flex align-items-center justify-content-between gap-2 w-100 mt-2 sfa-tracker-dialog-work-clock-force-status-footer">
        <div>
          <Button
            v-if="canOpenStopClock"
            label="Open Stop Clock"
            icon="pi pi-stopwatch"
            text
            size="small"
            severity="secondary"
            :disabled="busy"
            @click="emit('open-stop-clock')"
          />
        </div>
        <div class="d-flex align-items-center gap-2 ms-auto">
          <Button
            label="Cancel"
            icon="pi pi-times"
            class="p-button-outlined p-button-secondary p-button-sm rounded-3 px-3"
            :disabled="busy"
            @click="handleCancel"
          />
          <Button
            :label="confirmButtonLabel"
            icon="pi pi-exclamation-triangle"
            severity="danger"
            class="p-button-danger p-button-sm rounded-3 px-3.5 shadow-xs"
            :loading="busy"
            :disabled="!acknowledged || busy"
            @click="handleConfirm"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import Dialog from 'primevue/dialog'
import Button from 'primevue/button'
import {
  computeLiveElapsedSeconds,
  formatClockTimer,
  formatClockTimestamp,
  formatWorkClockSource
} from '../utils/workClocks'
import {
  DEFAULT_FORCE_STOP_CLOCK_NOTE,
  formatActiveClockSummary,
  formatClockedInUsersVerb
} from '../utils/workClockStatusGuard'

const props = defineProps({
  visible: { type: Boolean, default: false },
  entityLabel: { type: String, default: 'Order' },
  recordId: { type: [String, Number], default: '' },
  recordSubtitle: { type: String, default: '' },
  clockSummary: { type: Object, default: null },
  mode: { type: String, default: 'unlock-edit' },
  statusChanges: { type: Array, default: () => [] },
  canStopClock: { type: Boolean, default: false },
  canOpenStopClock: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' }
})

const emit = defineEmits(['update:visible', 'confirm', 'cancel', 'open-stop-clock'])

const acknowledged = ref(false)
const stopActiveClocks = ref(false)
const stopNotes = ref('')
const nowMs = ref(Date.now())
let tickerTimer = null

const stopTicker = () => {
  if (tickerTimer) {
    clearInterval(tickerTimer)
    tickerTimer = null
  }
}

const startTicker = () => {
  if (tickerTimer || typeof window === 'undefined') return
  nowMs.value = Date.now()
  tickerTimer = setInterval(() => {
    nowMs.value = Date.now()
  }, 1000)
}

watch(
  () => props.visible,
  (open) => {
    if (open) {
      acknowledged.value = false
      stopActiveClocks.value = false
      stopNotes.value = ''
      startTicker()
    } else {
      stopTicker()
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  stopTicker()
})

const liveSummary = computed(() => (
  formatActiveClockSummary(props.clockSummary, { nowMs: nowMs.value })
))

const usersVerb = computed(() => formatClockedInUsersVerb(liveSummary.value))

const displaySubtitle = computed(() => {
  const sub = String(props.recordSubtitle || '').trim()
  if (sub) return sub
  const idStr = String(props.recordId ?? '').trim()
  return idStr ? `${props.entityLabel} #${idStr}` : ''
})

const isSaveMode = computed(() => String(props.mode || '').startsWith('save-'))

const confirmButtonLabel = computed(() => {
  if (isSaveMode.value) {
    return stopActiveClocks.value ? 'Stop Clock & Save' : 'Force Save Status'
  }
  return stopActiveClocks.value ? 'Stop Clock & Unlock' : 'Force Unlock Status'
})

const sessionDisplayName = (sess) => (
  sess?.userFullName ||
  sess?.userEmail ||
  sess?.username ||
  (sess?.userId ? `User #${sess.userId}` : 'Technician')
)

const formatStartedTime = (isoUtc) => {
  const formatted = formatClockTimestamp(isoUtc)
  return formatted && formatted !== '—' ? formatted : 'recently'
}

const handleCancel = () => {
  if (props.busy) return
  emit('cancel')
  emit('update:visible', false)
}

const handleConfirm = () => {
  if (!acknowledged.value || props.busy) return
  emit('confirm', {
    stopActiveClocks: Boolean(stopActiveClocks.value),
    stopNotes: stopNotes.value.trim()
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
