<template>
  <Dialog
    class="sfa-tracker-dialog-send-sms"
    :visible="visible"
    modal
    :header="dialogHeader"
    :closable="!sending"
    :closeOnEscape="!sending"
    :style="{ width: '94vw', maxWidth: '680px' }"
    @update:visible="onVisibleChange"
  >
    <form class="d-flex flex-column gap-3 py-1" novalidate @submit.prevent="handleSubmit">
      <!-- Target Record Context Strip -->
      <div class="p-2.5 rounded-3 border bg-body-tertiary d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="min-w-0">
          <div class="fw-semibold small text-body text-truncate">
            {{ customerDisplayName }}
          </div>
          <div class="text-secondary d-flex flex-wrap align-items-center gap-2" style="font-size: 0.76rem;">
            <span v-if="accountNumber">Acct: <strong class="text-body">{{ accountNumber }}</strong></span>
            <span v-if="entityType === 'SERVICE_ORDER' && entityId">SO #{{ entityId }}</span>
            <span v-if="recordConcern">{{ recordConcern }}</span>
            <span v-if="recordVisitStatus" class="badge rounded-pill bg-primary bg-opacity-10 text-primary">
              {{ recordVisitStatus }}
            </span>
          </div>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-1.5 flex-shrink-0">
          <span
            v-if="gatewayStatus"
            class="badge rounded-pill border"
            :class="gatewayStatus.dryRun
              ? 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
              : (gatewayStatus.enabled
                ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
                : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25')"
          >
            {{ gatewayModeLabel }}
          </span>
          <span v-if="gatewayStatus?.senderName" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
            Sender: {{ gatewayStatus.senderName }}
          </span>
        </div>
      </div>

      <!-- Gateway Environment / Readiness Notices -->
      <div v-if="loadingContext" class="small text-secondary py-1">
        <i class="pi pi-spin pi-spinner me-1.5" aria-hidden="true"></i>
        Loading SMS templates and history...
      </div>

      <div
        v-if="gatewayStatus && !gatewayStatus.schemaReady"
        class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>SMS database tables are not initialized yet. Run <code>Sql/008_sms_messaging.sql</code> on the database first.</span>
      </div>

      <div
        v-else-if="gatewayStatus && !gatewayStatus.enabled"
        class="alert alert-warning py-2 px-3 mb-0 small d-flex flex-wrap align-items-center justify-content-between gap-2"
        role="alert"
      >
        <div class="d-flex align-items-start gap-2">
          <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>
            Text / SMS sending is currently turned off. Turn it on and configure iTexMo, Semaphore, or M360 under
            <strong>Settings &rarr; Text / SMS Settings</strong>. You can still compose and preview messages below.
          </span>
        </div>
        <Button
          v-if="canManageIntegrations"
          type="button"
          label="Open Text / SMS Settings"
          icon="pi pi-cog"
          size="small"
          severity="warning"
          outlined
          @click="openSmsSettings"
        />
      </div>

      <div
        v-else-if="gatewayStatus && gatewayStatus.dryRun"
        class="alert alert-info py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="status"
      >
        <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>
          <strong>Dry-Run mode is active ({{ gatewayStatus.provider }}).</strong>
          Messages will be validated and logged in SMS History without sending real carrier texts.
          <template v-if="gatewayStatus.hasRedirectOverride"> Redirect override is also enabled.</template>
        </span>
      </div>

      <div
        v-else-if="gatewayStatus?.hasRedirectOverride"
        class="alert alert-warning py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="status"
      >
        <i class="pi pi-directions mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span><strong>Staging Redirect Active:</strong> All live SMS messages are redirected to the configured test number.</span>
      </div>

      <div
        v-if="submitError"
        class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>{{ submitError }}</span>
      </div>

      <!-- Recipients Section -->
      <fieldset class="border rounded-3 p-3 mb-0">
        <legend class="float-none w-auto px-2 mb-1 small fw-semibold text-body">
          Recipient Number(s) <span class="text-danger" aria-hidden="true">*</span>
        </legend>

        <div v-if="extractedRecipients.length > 0" class="d-flex flex-column gap-2 mb-2.5">
          <div
            v-for="item in extractedRecipients"
            :key="item.key"
            class="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded-3 border bg-body-tertiary"
          >
            <div class="form-check mb-0 d-flex align-items-center gap-2">
              <input
                :id="`sms-recip-${item.key}`"
                v-model="selectedRecipientKeys"
                type="checkbox"
                class="form-check-input mt-0"
                :value="item.key"
                :disabled="!item.valid || sending"
                @change="clearRecipientError"
              />
              <label :for="`sms-recip-${item.key}`" class="form-check-label small mb-0 d-flex flex-wrap align-items-center gap-2">
                <span class="fw-semibold">{{ item.label }}:</span>
                <span class="font-monospace">{{ item.formatted }}</span>
              </label>
            </div>
            <span
              v-if="!item.valid"
              class="badge bg-danger bg-opacity-10 text-danger"
              style="font-size: 0.7rem;"
            >
              Invalid PH format ({{ item.raw }})
            </span>
          </div>
        </div>

        <div v-else class="small text-secondary mb-2">
          No valid mobile number is saved on this record. Enter a mobile number below.
        </div>

        <div class="d-flex flex-column gap-1">
          <label :for="customNumberInputId" class="form-label small fw-semibold text-body mb-0">
            {{ extractedRecipients.length > 0 ? 'Additional / Override Mobile Number (Optional)' : 'Mobile Number' }}
          </label>
          <span :id="customNumberHintId" class="text-secondary" style="font-size: 0.74rem;">
            Accepts 09XXXXXXXXX or +639XXXXXXXXX.
          </span>
          <InputText
            :id="customNumberInputId"
            ref="recipientInputRef"
            v-model="customNumber"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            placeholder="e.g. 09171234567"
            class="w-100 p-inputtext-sm font-monospace"
            :disabled="sending"
            :invalid="Boolean(recipientError)"
            :aria-invalid="recipientError ? 'true' : 'false'"
            :aria-describedby="recipientError ? `${customNumberHintId} ${customNumberErrorId}` : customNumberHintId"
            @input="onCustomNumberInput"
            @blur="onCustomNumberBlur"
          />
          <small
            v-if="recipientError"
            :id="customNumberErrorId"
            class="text-danger d-flex align-items-center gap-1"
          >
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
            <span>{{ recipientError }}</span>
          </small>
        </div>
      </fieldset>

      <!-- Template Picker -->
      <div class="d-flex flex-column gap-1.5">
        <div class="d-flex align-items-center justify-content-between gap-2">
          <label :for="templateSelectId" class="form-label small fw-semibold text-body mb-0">
            Message Template
          </label>
          <Button
            v-if="selectedTemplateObj"
            type="button"
            label="Re-apply Template"
            icon="pi pi-refresh"
            size="small"
            text
            class="p-0 px-1"
            :disabled="sending"
            @click="reapplySelectedTemplate"
          />
        </div>
        <Select
          :input-id="templateSelectId"
          v-model="selectedTemplateCode"
          :options="templateSelectOptions"
          option-label="label"
          option-value="value"
          filter
          :disabled="sending"
          placeholder="Select a template..."
          class="w-100 p-inputtext-sm"
          @update:model-value="onTemplateChange"
        />
      </div>

      <!-- Editable Message Composer -->
      <div class="d-flex flex-column gap-1.5">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <label :for="messageTextareaId" class="form-label small fw-semibold text-body mb-0">
            Message Text (Editable) <span class="text-danger" aria-hidden="true">*</span>
          </label>
          <Button
            v-if="segmentStats.hasNonGsm7"
            type="button"
            label="Clean Smart Quotes"
            icon="pi pi-sparkles"
            size="small"
            severity="warning"
            outlined
            class="py-0 px-2"
            :disabled="sending"
            @click="cleanSmartQuotes"
          />
        </div>

        <!-- Quick Value Chips -->
        <div class="d-flex flex-wrap align-items-center gap-1">
          <span class="text-secondary me-1" style="font-size: 0.72rem;">Insert value:</span>
          <button
            v-for="chip in quickInsertChips"
            :key="chip.key"
            type="button"
            class="btn btn-sm btn-outline-secondary py-0 px-2 rounded-pill"
            style="font-size: 0.72rem;"
            :disabled="sending"
            @click="insertVariableValue(chip)"
          >
            + {{ chip.label }}
          </button>
        </div>

        <Textarea
          :id="messageTextareaId"
          ref="messageInputRef"
          v-model="messageText"
          rows="4"
          auto-resize
          :maxlength="maxMessageLength"
          required
          :disabled="sending"
          placeholder="Type your SMS message or choose a template above..."
          class="w-100 p-inputtext-sm"
          :invalid="Boolean(messageError)"
          :aria-invalid="messageError ? 'true' : 'false'"
          :aria-describedby="messageError ? `${messageStatsId} ${messageErrorId}` : messageStatsId"
          @input="onMessageInput"
          @blur="onMessageBlur"
        />

        <!-- Live Character & Segment Counter -->
        <div
          :id="messageStatsId"
          role="status"
          aria-live="polite"
          class="d-flex flex-wrap align-items-center justify-content-between gap-2"
          style="font-size: 0.75rem;"
        >
          <div class="d-flex flex-wrap align-items-center gap-2 text-secondary">
            <span>
              <strong class="text-body">{{ segmentStats.characterCount }}</strong> / {{ maxMessageLength }} chars
            </span>
            <span>|</span>
            <span>
              Encoding:
              <strong :class="segmentStats.hasNonGsm7 ? 'text-warning-emphasis' : 'text-body'">
                {{ segmentStats.encoding }}
              </strong>
            </span>
            <span>|</span>
            <span>
              Est. credits: <strong class="text-body">{{ segmentStats.segmentCount }}</strong> SMS
              <span v-if="segmentStats.segmentCount > 0">({{ segmentStats.remainingInSegment }} left in segment)</span>
            </span>
          </div>
        </div>

        <div
          v-if="segmentStats.hasNonGsm7"
          class="small text-warning-emphasis d-flex align-items-start gap-1.5"
        >
          <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>
            Contains special/Unicode character(s) ({{ segmentStats.nonGsm7Samples.join(' ') }}), reducing SMS limit from 160 to 70 chars per credit.
          </span>
        </div>

        <div
          v-if="startsWithTestWord"
          class="small text-warning-emphasis d-flex align-items-start gap-1.5"
        >
          <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>
            Semaphore silently drops messages starting with the word "TEST". Change the first word before live sending.
          </span>
        </div>

        <small
          v-if="messageError"
          :id="messageErrorId"
          class="text-danger d-flex align-items-center gap-1"
        >
          <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
          <span>{{ messageError }}</span>
        </small>
      </div>

      <!-- Optional Duplicate Cooldown Override -->
      <div class="form-check mb-0">
        <input
          :id="allowDupCheckboxId"
          v-model="allowDuplicate"
          type="checkbox"
          class="form-check-input"
          :disabled="sending"
        />
        <label :for="allowDupCheckboxId" class="form-check-label small text-secondary">
          Allow duplicate resend (bypass 5-minute duplicate guard if resending intentionally)
        </label>
      </div>

      <!-- Recent SMS History -->
      <div class="border rounded-3 p-2.5 bg-body-tertiary">
        <div class="d-flex align-items-center justify-content-between gap-2 mb-2">
          <span class="small fw-semibold text-body">Recent SMS History</span>
          <Button
            type="button"
            icon="pi pi-refresh"
            size="small"
            text
            rounded
            class="p-0"
            style="width: 1.5rem; height: 1.5rem;"
            aria-label="Refresh recent SMS history"
            :loading="loadingLogs"
            @click="loadRecentLogs"
          />
        </div>

        <div v-if="loadingLogs && recentLogs.length === 0" class="small text-secondary py-1">
          Loading recent SMS logs...
        </div>
        <div v-else-if="recentLogs.length === 0" class="small text-secondary fst-italic py-1">
          No SMS logged yet for this record.
        </div>
        <div v-else class="d-flex flex-column gap-1.5" style="max-height: 150px; overflow-y: auto;">
          <div
            v-for="log in recentLogs"
            :key="log.id"
            class="p-2 rounded-2 border bg-body d-flex flex-column gap-1"
            :class="['border-start border-3', getDeliveryStatusMeta(log.status).borderClass]"
          >
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span
                  class="badge rounded-pill d-inline-flex align-items-center gap-1"
                  :class="getDeliveryStatusMeta(log.status).badgeClass"
                  :title="getDeliveryStatusMeta(log.status).summary"
                >
                  <i :class="['pi', getDeliveryStatusMeta(log.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                  <span>{{ getDeliveryStatusMeta(log.status).label }}</span>
                </span>
                <span class="font-monospace small text-body">{{ log.recipientNumber }}</span>
                <span
                  v-if="log.effectiveRecipient && log.effectiveRecipient !== log.recipientNumber"
                  class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis font-monospace"
                  style="font-size: 0.68rem;"
                >
                  -> {{ log.effectiveRecipient }}
                </span>
                <span v-if="log.templateCode" class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.68rem;">
                  {{ log.templateCode }}
                </span>
              </div>
              <span class="text-secondary" style="font-size: 0.72rem;">
                {{ formatSmsTimestamp(log.sentAtUtc) }}
              </span>
            </div>
            <div class="small text-secondary text-truncate" :title="log.messageBody">
              {{ log.messageBody }}
            </div>
            <div
              v-if="log.errorMessage"
              :class="getDeliveryStatusMeta(log.status).outcome === 'not_sent' ? 'text-warning-emphasis' : 'text-danger'"
              style="font-size: 0.72rem;"
            >
              Reason: {{ log.errorMessage }}
            </div>
            <div
              v-else-if="getDeliveryStatusMeta(log.status).outcome !== 'sent'"
              class="text-secondary"
              style="font-size: 0.72rem;"
            >
              {{ getDeliveryStatusMeta(log.status).summary }}
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="d-flex justify-content-end gap-2 pt-2 border-top">
        <Button
          type="button"
          label="Cancel"
          icon="pi pi-times"
          severity="secondary"
          outlined
          size="small"
          :disabled="sending"
          @click="close"
        />
        <Button
          type="submit"
          :label="submitButtonLabel"
          icon="pi pi-send"
          size="small"
          :loading="sending"
          :disabled="isGatewayBlocked"
        />
      </div>
    </form>
  </Dialog>
</template>

<script setup>
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import { useToast } from 'primevue/usetoast'
import { usePermissions } from '../composables/usePermissions'
import { SmsService } from '../services/sms'
import { getDeliveryStatusMeta } from '../utils/messageStatus'
import {
  SMS_PLACEHOLDER_REFERENCE,
  analyzeSmsText,
  buildSmsTemplateVariables,
  extractEntityRecipients,
  normalizePhilippineMobile,
  renderSmsTemplate,
  replaceSmartPunctuation,
  selectRecommendedSmsTemplate
} from '../utils/smsHelpers'

const props = defineProps({
  visible: { type: Boolean, default: false },
  entityType: { type: String, default: 'SERVICE_ORDER' },
  record: { type: Object, default: null }
})

const emit = defineEmits(['update:visible', 'sent'])

const router = useRouter()
const { canManageIntegrations } = usePermissions()
const toast = useToast()

const customNumberInputId = useId()
const customNumberHintId = useId()
const customNumberErrorId = useId()
const templateSelectId = useId()
const messageTextareaId = useId()
const messageStatsId = useId()
const messageErrorId = useId()
const allowDupCheckboxId = useId()

const recipientInputRef = ref(null)
const messageInputRef = ref(null)

const loadingContext = ref(false)
const loadingLogs = ref(false)
const sending = ref(false)

const gatewayStatus = ref(null)
const templates = ref([])
const recentLogs = ref([])

const selectedRecipientKeys = ref([])
const customNumber = ref('')
const customNumberBlurred = ref(false)
const recipientError = ref('')

const selectedTemplateCode = ref('__CUSTOM__')
const messageText = ref('')
const messageBlurred = ref(false)
const messageError = ref('')
const allowDuplicate = ref(false)
const submitError = ref('')

const normalizedEntityType = computed(() =>
  String(props.entityType || 'SERVICE_ORDER').toUpperCase() === 'SUBSCRIBER'
    ? 'SUBSCRIBER'
    : 'SERVICE_ORDER'
)

const entityId = computed(() => {
  const row = props.record
  if (!row || typeof row !== 'object') return ''
  return String(row.id ?? row.Id ?? row.ID ?? row.accountNo ?? '').trim()
})

const accountNumber = computed(() => {
  const row = props.record
  if (!row || typeof row !== 'object') return ''
  return String(row.accountNumber ?? row.accountNo ?? row.AccountNumber ?? row.AccountNo ?? '').trim()
})

const customerDisplayName = computed(() => {
  const row = props.record
  if (!row || typeof row !== 'object') return 'Customer'
  return String(row.fullName ?? row.FullName ?? row.name ?? row.username ?? 'Customer').trim() || 'Customer'
})

const recordConcern = computed(() => {
  const row = props.record
  if (!row || typeof row !== 'object') return ''
  return String(row.concern ?? row.Concern ?? row.plan ?? row.Plan ?? '').trim()
})

const recordVisitStatus = computed(() => {
  const row = props.record
  if (!row || typeof row !== 'object') return ''
  if (normalizedEntityType.value === 'SERVICE_ORDER') {
    return String(row.visitStatus ?? row.VisitStatus ?? row.supportStatus ?? '').trim()
  }
  return String(row.billingStatus ?? row.BillingStatus ?? row.group ?? '').trim()
})

const dialogHeader = computed(() => {
  if (normalizedEntityType.value === 'SERVICE_ORDER') {
    return entityId.value ? `Send SMS — Service Order #${entityId.value}` : 'Send SMS — Service Order'
  }
  return accountNumber.value ? `Send SMS — Subscriber (${accountNumber.value})` : 'Send SMS — Subscriber'
})

const extractedRecipients = computed(() =>
  extractEntityRecipients(normalizedEntityType.value, props.record)
)

const templateVariables = computed(() =>
  buildSmsTemplateVariables(normalizedEntityType.value, props.record)
)

const templateSelectOptions = computed(() => {
  const items = templates.value
    .filter(t => t && t.isActive !== false)
    .map(t => ({
      label: t.matchVisitStatus || t.matchSupportStatus
        ? `${t.name} (${t.matchVisitStatus || t.matchSupportStatus})`
        : t.name,
      value: t.code
    }))
  return [
    ...items,
    { label: 'Custom Message (Blank)', value: '__CUSTOM__' }
  ]
})

const selectedTemplateObj = computed(() => {
  if (!selectedTemplateCode.value || selectedTemplateCode.value === '__CUSTOM__') return null
  return templates.value.find(t => t.code === selectedTemplateCode.value) || null
})

const quickInsertChips = computed(() =>
  SMS_PLACEHOLDER_REFERENCE.filter(item =>
    item.scope === 'ALL' || item.scope === normalizedEntityType.value
  ).slice(0, 8)
)

const maxMessageLength = computed(() => {
  const raw = Number(gatewayStatus.value?.maxMessageLength)
  return Number.isFinite(raw) && raw >= 160 ? raw : 640
})

const segmentStats = computed(() => analyzeSmsText(messageText.value))

const startsWithTestWord = computed(() => {
  const isSemaphore = String(gatewayStatus.value?.provider || '').toLowerCase() === 'semaphore'
  return isSemaphore && /^\s*test\b/i.test(messageText.value)
})

const gatewayModeLabel = computed(() => {
  if (!gatewayStatus.value) return ''
  if (!gatewayStatus.value.enabled) return 'Disabled'
  if (gatewayStatus.value.dryRun) return `Dry-Run (${gatewayStatus.value.provider})`
  return `Live (${gatewayStatus.value.provider})`
})

const isGatewayBlocked = computed(() => {
  if (!gatewayStatus.value) return false
  return !gatewayStatus.value.schemaReady || !gatewayStatus.value.enabled
})

const submitButtonLabel = computed(() => {
  if (sending.value) return 'Sending...'
  if (gatewayStatus.value?.dryRun) return 'Send Test (Dry-Run)'
  return 'Send SMS'
})

const applyTemplateByCode = (code) => {
  if (!code || code === '__CUSTOM__') {
    return
  }
  const tpl = templates.value.find(t => t.code === code)
  if (!tpl) return
  messageText.value = renderSmsTemplate(tpl.bodyTemplate, templateVariables.value)
  messageError.value = ''
}

const onTemplateChange = (code) => {
  submitError.value = ''
  if (code === '__CUSTOM__') {
    messageText.value = ''
    messageError.value = ''
    return
  }
  applyTemplateByCode(code)
}

const reapplySelectedTemplate = () => {
  applyTemplateByCode(selectedTemplateCode.value)
}

const cleanSmartQuotes = () => {
  messageText.value = replaceSmartPunctuation(messageText.value)
}

const insertVariableValue = async (chip) => {
  const rawValue = templateVariables.value[chip.key]
  const insertText = rawValue ? String(rawValue) : chip.sample
  const rootEl = messageInputRef.value?.$el
  const textareaEl = rootEl?.tagName === 'TEXTAREA' ? rootEl : rootEl?.querySelector('textarea')

  if (textareaEl && typeof textareaEl.selectionStart === 'number') {
    const start = textareaEl.selectionStart
    const end = textareaEl.selectionEnd ?? start
    const current = messageText.value
    const before = current.slice(0, start)
    const after = current.slice(end)
    const padBefore = before && !/\s$/.test(before) ? ' ' : ''
    const padAfter = after && !/^\s/.test(after) ? ' ' : ''
    const inserted = `${padBefore}${insertText}${padAfter}`
    messageText.value = `${before}${inserted}${after}`
    await nextTick()
    const nextCursor = start + inserted.length
    textareaEl.focus()
    textareaEl.setSelectionRange(nextCursor, nextCursor)
  } else {
    messageText.value = messageText.value
      ? `${messageText.value.trimEnd()} ${insertText}`
      : insertText
  }
  messageError.value = ''
}

const validateRecipients = ({ showErrors = true } = {}) => {
  const selectedNumbers = []
  for (const item of extractedRecipients.value) {
    if (selectedRecipientKeys.value.includes(item.key) && item.valid && item.normalized) {
      selectedNumbers.push(item.normalized)
    }
  }

  const trimmedCustom = customNumber.value.trim()
  if (trimmedCustom) {
    const parsed = normalizePhilippineMobile(trimmedCustom)
    if (!parsed.valid) {
      if (showErrors) recipientError.value = parsed.reason
      return { valid: false, numbers: [], focusTarget: 'recipient' }
    }
    if (!selectedNumbers.includes(parsed.normalized)) {
      selectedNumbers.push(parsed.normalized)
    }
  }

  if (selectedNumbers.length === 0) {
    if (showErrors) {
      recipientError.value = extractedRecipients.value.length > 0
        ? 'Select at least one valid mobile number or enter a number below.'
        : 'Enter a valid Philippine mobile number (09XXXXXXXXX or +639XXXXXXXXX).'
    }
    return { valid: false, numbers: [], focusTarget: 'recipient' }
  }

  recipientError.value = ''
  return { valid: true, numbers: selectedNumbers, focusTarget: null }
}

const validateMessage = ({ showErrors = true } = {}) => {
  const trimmed = messageText.value.trim()
  if (!trimmed) {
    if (showErrors) messageError.value = 'Enter an SMS message to send.'
    return false
  }
  if (trimmed.length > maxMessageLength.value) {
    if (showErrors) messageError.value = `Message must not exceed ${maxMessageLength.value} characters.`
    return false
  }
  messageError.value = ''
  return true
}

const clearRecipientError = () => {
  if (recipientError.value) {
    validateRecipients({ showErrors: false })
  }
}

const onCustomNumberInput = () => {
  if (recipientError.value || customNumberBlurred.value) {
    const trimmed = customNumber.value.trim()
    if (!trimmed) {
      recipientError.value = ''
      return
    }
    const parsed = normalizePhilippineMobile(trimmed)
    if (parsed.valid) {
      recipientError.value = ''
    }
  }
}

const onCustomNumberBlur = () => {
  customNumberBlurred.value = true
  if (customNumber.value.trim()) {
    validateRecipients({ showErrors: true })
  }
}

const onMessageInput = () => {
  if (messageError.value && validateMessage({ showErrors: false })) {
    messageError.value = ''
  }
}

const onMessageBlur = () => {
  messageBlurred.value = true
  if (messageText.value.length > 0) {
    validateMessage({ showErrors: true })
  }
}

const focusControl = (targetRef) => {
  const rootEl = targetRef.value?.$el || targetRef.value
  const inputEl = rootEl?.matches?.('input, textarea')
    ? rootEl
    : rootEl?.querySelector?.('input, textarea')
  if (inputEl && typeof inputEl.focus === 'function') {
    inputEl.focus()
  }
}

const loadRecentLogs = async () => {
  const scope = normalizedEntityType.value
  const params = scope === 'SERVICE_ORDER'
    ? (entityId.value ? { entityType: 'SERVICE_ORDER', entityId: entityId.value, pageSize: 5 } : null)
    : (accountNumber.value
      ? { accountNumber: accountNumber.value, pageSize: 5 }
      : (entityId.value ? { entityType: 'SUBSCRIBER', entityId: entityId.value, pageSize: 5 } : null))

  if (!params) {
    recentLogs.value = []
    return
  }

  loadingLogs.value = true
  try {
    const res = await SmsService.getLogs(params)
    recentLogs.value = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
  } catch {
    recentLogs.value = []
  } finally {
    loadingLogs.value = false
  }
}

const initializeDialog = async () => {
  submitError.value = ''
  recipientError.value = ''
  messageError.value = ''
  customNumber.value = ''
  customNumberBlurred.value = false
  messageBlurred.value = false
  allowDuplicate.value = false
  selectedTemplateCode.value = '__CUSTOM__'
  messageText.value = ''
  recentLogs.value = []

  const firstValid = extractedRecipients.value.find(r => r.valid)
  selectedRecipientKeys.value = firstValid ? [firstValid.key] : []

  loadingContext.value = true
  try {
    const scope = normalizedEntityType.value
    const [statusRes, templatesRes] = await Promise.allSettled([
      SmsService.getStatus(),
      SmsService.getTemplates({ scope }),
      loadRecentLogs()
    ])

    if (statusRes.status === 'fulfilled') {
      gatewayStatus.value = statusRes.value
    }

    if (templatesRes.status === 'fulfilled' && Array.isArray(templatesRes.value)) {
      templates.value = templatesRes.value
      const recommended = selectRecommendedSmsTemplate(templates.value, scope, props.record)
      if (recommended) {
        selectedTemplateCode.value = recommended.code
        messageText.value = renderSmsTemplate(recommended.bodyTemplate, templateVariables.value)
      }
    } else {
      templates.value = []
    }
  } finally {
    loadingContext.value = false
  }
}

watch(
  () => [props.visible, props.record, props.entityType],
  ([isVisible]) => {
    if (isVisible && props.record) {
      initializeDialog()
    }
  },
  { immediate: true }
)

const handleSubmit = async () => {
  submitError.value = ''
  const recipCheck = validateRecipients({ showErrors: true })
  const msgValid = validateMessage({ showErrors: true })

  if (!recipCheck.valid) {
    await nextTick()
    focusControl(recipientInputRef)
    return
  }
  if (!msgValid) {
    await nextTick()
    focusControl(messageInputRef)
    return
  }

  sending.value = true
  try {
    const payload = {
      entityType: normalizedEntityType.value,
      entityId: entityId.value || null,
      accountNumber: accountNumber.value || null,
      recipientName: customerDisplayName.value,
      recipients: recipCheck.numbers,
      templateCode: selectedTemplateCode.value === '__CUSTOM__' ? null : selectedTemplateCode.value,
      message: messageText.value.trim(),
      allowDuplicate: allowDuplicate.value
    }

    const res = await SmsService.sendSms(payload)
    await loadRecentLogs()

    if (res?.sentCount > 0 && res?.failedCount === 0) {
      toast.add({
        severity: res.dryRun ? 'info' : 'success',
        summary: res.dryRun ? 'SMS Logged (Dry-Run)' : 'SMS Sent',
        detail: res.dryRun
          ? `Dry-run logged for ${res.sentCount} recipient(s) via ${res.provider}.`
          : `Sent SMS to ${res.sentCount} recipient(s) via ${res.provider}.`,
        life: 4000
      })
      emit('sent', res)
      close()
      return
    }

    if (res?.sentCount > 0 && res?.failedCount > 0) {
      const firstErr = res.results?.find(r => !r.sent)?.error || 'One recipient failed.'
      submitError.value = `Partial delivery (${res.sentCount} sent, ${res.failedCount} failed): ${firstErr}`
      toast.add({
        severity: 'warn',
        summary: 'Partial SMS Delivery',
        detail: submitError.value,
        life: 5000
      })
      emit('sent', res)
      return
    }

    const failureDetail = res?.results?.[0]?.error || 'SMS gateway failed to send message.'
    submitError.value = failureDetail
    toast.add({
      severity: 'error',
      summary: 'SMS Failed',
      detail: failureDetail,
      life: 5000
    })
  } catch (err) {
    const detail = err?.message || 'Unable to send SMS.'
    submitError.value = detail
    toast.add({
      severity: 'error',
      summary: 'SMS Request Failed',
      detail,
      life: 5000
    })
  } finally {
    sending.value = false
  }
}

const formatSmsTimestamp = (utcValue) => {
  if (!utcValue) return ''
  const raw = String(utcValue)
  const parsed = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}Z`)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

const onVisibleChange = (nextVal) => {
  if (!sending.value) {
    emit('update:visible', Boolean(nextVal))
  }
}

const close = () => {
  emit('update:visible', false)
}

const openSmsSettings = () => {
  close()
  router.push('/settings?section=sms')
}
</script>
