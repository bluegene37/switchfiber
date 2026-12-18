<template>
  <Dialog
    class="sfa-tracker-dialog-send-email"
    :visible="visible"
    modal
    :header="dialogHeader"
    :dismissableMask="!sending"
    :closable="!sending"
    :closeOnEscape="!sending"
    :style="{ width: '94vw', maxWidth: '720px' }"
    @update:visible="onVisibleChange"
  >
    <div class="d-flex flex-column gap-3 py-1">
      <!-- Target Subscriber Context Strip -->
      <div class="p-2.5 rounded-3 border bg-body-tertiary d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="min-w-0">
          <div class="fw-semibold small text-body text-truncate">
            {{ customerDisplayName }}
          </div>
          <div class="text-secondary d-flex flex-wrap align-items-center gap-2" style="font-size: 0.76rem;">
            <span v-if="accountNumber">Acct: <strong class="text-body">{{ accountNumber }}</strong></span>
            <span v-if="recordPlan">{{ recordPlan }}</span>
            <span v-if="recordBillingStatus" class="badge rounded-pill bg-primary bg-opacity-10 text-primary">
              {{ recordBillingStatus }}
            </span>
            <span
              v-if="loadingJobOrder"
              class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary"
            >
              <i class="pi pi-spin pi-spinner me-1" aria-hidden="true"></i>
              Looking up JO...
            </span>
            <span
              v-else-if="linkedJobOrder"
              class="badge rounded-pill bg-info bg-opacity-10 text-info-emphasis"
            >
              JO #{{ linkedJobOrder.id }}<template v-if="linkedJobOrder.status"> • {{ linkedJobOrder.status }}</template>
            </span>
            <span
              v-else
              class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary"
            >
              No linked JO
            </span>
          </div>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-1.5 flex-shrink-0">
          <span
            v-if="emailStatus"
            class="badge rounded-pill border"
            :class="emailStatus.enabled
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'"
          >
            {{ gatewayModeLabel }}
          </span>
          <span v-if="emailStatus?.fromEmail" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
            From: {{ emailStatus.fromEmail }}
          </span>
        </div>
      </div>

      <!-- Loading & Gateway Readiness Notices -->
      <div v-if="loadingContext" class="small text-secondary py-1">
        <i class="pi pi-spin pi-spinner me-1.5" aria-hidden="true"></i>
        Loading email settings and {{ isJobOrderMode ? 'job order' : 'subscriber' }} history...
      </div>

      <div
        v-if="emailStatus && !emailStatus.enabled"
        class="alert alert-warning py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>Email sending is currently disabled in server settings (<code>Email:Enabled = false</code>). You can still preview PDFs and review email history.</span>
      </div>

      <div
        v-else-if="emailStatus?.hasRedirectOverride"
        class="alert alert-info py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="status"
      >
        <i class="pi pi-directions mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>
          <strong>Staging Redirect Active:</strong>
          <template v-if="allowedRecipients.length > 0">
            Unlisted recipients are redirected to the configured test recipient(s); allowed test addresses ({{ allowedRecipients.join(', ') }}) send directly.
          </template>
          <template v-else>
            All outgoing emails are redirected to the configured test recipient(s).
          </template>
        </span>
      </div>

      <div
        v-else-if="hasStagingAllowlistOnly || hasStagingManualOverride"
        class="alert alert-warning py-2 px-3 mb-0 small d-flex flex-column gap-1.5"
        role="status"
      >
        <div class="d-flex align-items-start gap-2">
          <i class="pi pi-shield mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span v-if="hasStagingManualOverride">
            <strong>Staging Test Mode:</strong> Automatic emails and one-click sends still block unlisted customer addresses. In this popup, type any email address(es) separated by commas (up to {{ maxManualRecipients }}) to test, or click to add a preset test email (never saved to the {{ isJobOrderMode ? 'job order' : 'subscriber' }} record):
          </span>
          <span v-else-if="allowedRecipients.length > 0">
            <strong>Staging Allowlist Active:</strong> Original customer emails are blocked from sending. Enter an allowed test email below:
          </span>
          <span v-else>
            <strong>Staging Allowlist Active:</strong> <code>Email:AllowedRecipients</code> has no valid entries, so all outgoing emails are currently blocked.
          </span>
        </div>
        <div v-if="allowedRecipients.length > 0" class="d-flex flex-wrap align-items-center gap-1.5 ps-4">
          <button
            v-for="addr in allowedRecipients"
            :key="addr"
            type="button"
            class="btn btn-sm py-0.5 px-2 rounded-pill fw-semibold"
            :class="isCandidateSelected(addr) ? 'btn-primary' : 'btn-outline-secondary'"
            style="font-size: 0.73rem;"
            :disabled="sending"
            @click="selectRecipientCandidate(addr)"
          >
            {{ addr }}
          </button>
        </div>
      </div>

      <div
        v-if="emailStatus && !emailStatus.schemaReady"
        class="alert alert-info py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="status"
      >
        <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>Email history table is not initialized yet. Run <code>Sql/009_email_logs.sql</code> on the database to record and view email history.</span>
      </div>

      <div
        v-if="joLookupError"
        class="alert alert-warning py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="status"
      >
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>Job Order lookup warning: {{ joLookupError }}</span>
      </div>

      <div
        v-if="submitError"
        class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>{{ submitError }}</span>
      </div>

      <!-- Mode Switcher Tabs -->
      <ul
        class="nav nav-pills nav-fill bg-body-tertiary p-1 rounded-3 border mb-0"
        role="tablist"
        aria-label="Email action mode"
      >
        <li class="nav-item" role="presentation">
          <button
            :id="contractTabId"
            type="button"
            role="tab"
            class="nav-link py-1.5 px-3 small fw-semibold d-flex align-items-center justify-content-center gap-2"
            :class="{ active: activeTab === 'contract' }"
            :aria-selected="activeTab === 'contract' ? 'true' : 'false'"
            :aria-controls="contractPanelId"
            :disabled="sending"
            @click="switchTab('contract')"
          >
            <i class="pi pi-file-pdf" aria-hidden="true"></i>
            <span>Contract</span>
          </button>
        </li>
        <li class="nav-item" role="presentation">
          <button
            :id="customerTabId"
            type="button"
            role="tab"
            class="nav-link py-1.5 px-3 small fw-semibold d-flex align-items-center justify-content-center gap-2"
            :class="{ active: activeTab === 'customer' }"
            :aria-selected="activeTab === 'customer' ? 'true' : 'false'"
            :aria-controls="customerPanelId"
            :disabled="sending"
            @click="switchTab('customer')"
          >
            <i class="pi pi-envelope" aria-hidden="true"></i>
            <span>Customer Email</span>
          </button>
        </li>
      </ul>

      <!-- Tab 1: Contract -->
      <form
        v-if="activeTab === 'contract'"
        :id="contractPanelId"
        role="tabpanel"
        :aria-labelledby="contractTabId"
        class="d-flex flex-column gap-3"
        novalidate
        @submit.prevent="handleSendContract"
      >
        <div v-if="loadingJobOrder" class="p-3 rounded-3 border bg-body-tertiary small text-secondary">
          <i class="pi pi-spin pi-spinner me-1.5" aria-hidden="true"></i>
          Checking linked Job Order and contract status...
        </div>

        <div
          v-else-if="!linkedJobOrder"
          class="p-3 rounded-3 border border-warning border-opacity-50 bg-warning bg-opacity-10 d-flex flex-column gap-2"
        >
          <div class="small fw-semibold text-body d-flex align-items-center gap-2">
            <i class="pi pi-exclamation-triangle text-warning-emphasis" aria-hidden="true"></i>
            <span>No Linked Job Order Found</span>
          </div>
          <p class="small text-secondary mb-0">
            A linked Job Order record is required to generate the Subscription Agreement PDF for this subscriber. You can still send a direct message from the Customer Email tab.
          </p>
          <div>
            <Button
              type="button"
              label="Switch to Customer Email"
              icon="pi pi-envelope"
              size="small"
              outlined
              @click="switchTab('customer')"
            />
          </div>
        </div>

        <template v-else>
          <!-- Linked JO & Contract Status Card -->
          <div class="p-3 rounded-3 border bg-body-tertiary d-flex flex-column gap-2.5">
            <div class="d-flex flex-wrap align-items-start justify-content-between gap-2">
              <div class="d-flex flex-column gap-1">
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <span class="fw-semibold small text-body">Job Order #{{ linkedJobOrder.id }}</span>
                  <span v-if="linkedJobOrder.applicationId" class="text-secondary" style="font-size: 0.75rem;">
                    App ID: {{ linkedJobOrder.applicationId }}
                  </span>
                  <span class="badge rounded-pill bg-primary bg-opacity-10 text-primary">
                    {{ linkedJobOrder.status || 'Unknown' }}
                  </span>
                </div>
                <div class="d-flex flex-wrap align-items-center gap-2" style="font-size: 0.76rem;">
                  <span class="badge rounded-pill" :class="contractDeliveryBadge.cls">
                    {{ contractDeliveryBadge.label }}
                  </span>
                  <span v-if="contractDeliveryBadge.detail" class="text-secondary">
                    {{ contractDeliveryBadge.detail }}
                  </span>
                  <span v-if="joInstalledDateLabel" class="text-secondary">
                    • Installed: {{ joInstalledDateLabel }}
                  </span>
                </div>
              </div>

              <div class="d-flex flex-wrap align-items-center gap-2">
                <Button
                  type="button"
                  label="Preview PDF"
                  icon="pi pi-eye"
                  severity="secondary"
                  outlined
                  size="small"
                  :loading="openingPdf"
                  :disabled="openingPdf || downloadingPdf || sending"
                  @click="openContractPdf(false)"
                />
                <Button
                  type="button"
                  label="Download PDF"
                  icon="pi pi-download"
                  severity="secondary"
                  outlined
                  size="small"
                  :loading="downloadingPdf"
                  :disabled="openingPdf || downloadingPdf || sending"
                  @click="openContractPdf(true)"
                />
              </div>
            </div>

            <div
              v-if="!isJoContractEligible"
              class="small text-warning-emphasis bg-warning bg-opacity-10 border border-warning border-opacity-25 rounded-2 px-2.5 py-1.5 d-flex align-items-start gap-2"
            >
              <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
              <span>
                Job Order status is currently <strong>{{ linkedJobOrder.status || 'Unknown' }}</strong> (automatic sending triggers on Activated). Sending from here will manually email the Subscription Agreement PDF anyway.
              </span>
            </div>
          </div>

          <!-- Shared Recipient Email Field -->
          <div class="d-flex flex-column gap-1.5">
            <label :for="recipientInputId" class="form-label small fw-semibold text-body mb-0">
              Recipient Email <span class="text-danger" aria-hidden="true">*</span>
            </label>
            <span :id="recipientHintId" class="text-secondary" style="font-size: 0.74rem;">
              <template v-if="allowMultipleRecipients">
                Separate multiple test emails with commas (e.g. you@example.com, team@example.com). Customer emails are not auto-filled in Staging.
              </template>
              <template v-else>
                Format: you@example.com. Select a detected email chip or type another address.
              </template>
            </span>

            <div v-if="emailCandidates.length > 0" class="d-flex flex-wrap align-items-center gap-1.5">
              <button
                v-for="cand in emailCandidates"
                :key="cand.key"
                type="button"
                class="btn btn-sm py-0.5 px-2 rounded-pill d-inline-flex align-items-center gap-1"
                :class="[
                  isCandidateSelected(cand.email)
                    ? 'btn-primary'
                    : (cand.isInternal ? 'btn-outline-warning' : 'btn-outline-secondary'),
                  { 'opacity-75': isOnFileCandidateDisabled(cand.email) }
                ]"
                style="font-size: 0.73rem;"
                :disabled="sending || isOnFileCandidateDisabled(cand.email)"
                :title="isOnFileCandidateDisabled(cand.email) ? 'Customer email on file — disabled for one-click selection in Staging' : undefined"
                @click="!isOnFileCandidateDisabled(cand.email) && selectRecipientCandidate(cand.email)"
              >
                <span>{{ cand.label }}:</span>
                <span class="fw-semibold">{{ cand.email }}</span>
              </button>
            </div>

            <InputText
              :id="recipientInputId"
              ref="recipientInputRef"
              v-model="recipientEmail"
              :type="allowMultipleRecipients ? 'text' : 'email'"
              inputmode="email"
              autocomplete="email"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              required
              :placeholder="allowMultipleRecipients ? 'admin1@example.com, admin2@example.com' : 'customer@example.com'"
              class="w-100 p-inputtext-sm"
              :disabled="sending"
              :invalid="Boolean(recipientError || isRecipientBlockedByAllowlist)"
              :aria-invalid="(recipientError || isRecipientBlockedByAllowlist) ? 'true' : 'false'"
              :aria-describedby="recipientError ? `${recipientHintId} ${recipientErrorId}` : recipientHintId"
              @input="onRecipientInput"
              @blur="onRecipientBlur"
            />

            <div
              v-if="isInternalRecipientSelected"
              class="small text-warning-emphasis d-flex align-items-start gap-1.5"
            >
              <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
              <span>This is an internal <code>@switchfiber.ph</code> address (staff/agent). Verify before sending to a customer.</span>
            </div>

            <div
              v-if="matchedOnFileRecipients.length > 0 && !recipientError"
              class="small text-warning-emphasis d-flex align-items-start gap-1.5"
              role="status"
            >
              <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
              <span>Staging notice: {{ matchedOnFileRecipients.join(', ') }} matches the customer email on file. Make sure you only send to your own test inbox.</span>
            </div>

            <div
              v-if="isRecipientBlockedByAllowlist && !recipientError"
              class="small text-danger d-flex align-items-start gap-1.5"
              role="alert"
            >
              <i class="pi pi-ban mt-0.5 flex-shrink-0" aria-hidden="true"></i>
              <span>This email is blocked in Staging so original customer addresses are never emailed. Enter or pick an allowed test email above to send.</span>
            </div>

            <small
              v-if="recipientError"
              :id="recipientErrorId"
              class="text-danger d-flex align-items-center gap-1"
            >
              <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
              <span>Error: {{ recipientError }}</span>
            </small>
          </div>

          <!-- Optional Note -->
          <div class="d-flex flex-column gap-1">
            <label :for="contractNoteId" class="form-label small fw-semibold text-body mb-0">
              Optional Note (Included above the contract email message)
            </label>
            <span :id="contractNoteHintId" class="text-secondary" style="font-size: 0.74rem;">
              Optional short note for the recipient (max 1,000 characters).
            </span>
            <Textarea
              :id="contractNoteId"
              ref="contractNoteRef"
              v-model="contractNote"
              rows="2"
              auto-resize
              :maxlength="1000"
              placeholder="e.g. Here is another copy of your SwitchFiber Subscription Agreement per your request."
              class="w-100 p-inputtext-sm"
              :disabled="sending"
              :invalid="Boolean(contractNoteError)"
              :aria-invalid="contractNoteError ? 'true' : 'false'"
              :aria-describedby="contractNoteError ? `${contractNoteHintId} ${contractNoteErrorId}` : contractNoteHintId"
              @input="onContractNoteInput"
            />
            <small
              v-if="contractNoteError"
              :id="contractNoteErrorId"
              class="text-danger d-flex align-items-center gap-1"
            >
              <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
              <span>Error: {{ contractNoteError }}</span>
            </small>
          </div>

          <!-- Contract Footer Actions -->
          <div class="d-flex justify-content-end gap-2 pt-2 border-top">
            <Button
              type="button"
              label="Close"
              icon="pi pi-times"
              severity="secondary"
              outlined
              size="small"
              :disabled="sending"
              @click="close"
            />
            <Button
              type="submit"
              :label="contractSubmitLabel"
              icon="pi pi-send"
              severity="success"
              size="small"
              :loading="sending"
              :disabled="isEmailSendingDisabled"
            />
          </div>
        </template>
      </form>

      <!-- Tab 2: Customer Email -->
      <form
        v-else
        :id="customerPanelId"
        role="tabpanel"
        :aria-labelledby="customerTabId"
        class="d-flex flex-column gap-3"
        novalidate
        @submit.prevent="handleSendCustomerEmail"
      >
        <!-- Shared Recipient Email Field -->
        <div class="d-flex flex-column gap-1.5">
          <label :for="recipientInputId" class="form-label small fw-semibold text-body mb-0">
            Recipient Email <span class="text-danger" aria-hidden="true">*</span>
          </label>
          <span :id="recipientHintId" class="text-secondary" style="font-size: 0.74rem;">
            <template v-if="allowMultipleRecipients">
              Separate multiple test emails with commas (e.g. you@example.com, team@example.com). Customer emails are not auto-filled in Staging.
            </template>
            <template v-else>
              Format: you@example.com. Select a detected email chip or type another address.
            </template>
          </span>

          <div v-if="emailCandidates.length > 0" class="d-flex flex-wrap align-items-center gap-1.5">
            <button
              v-for="cand in emailCandidates"
              :key="cand.key"
              type="button"
              class="btn btn-sm py-0.5 px-2 rounded-pill d-inline-flex align-items-center gap-1"
              :class="[
                isCandidateSelected(cand.email)
                  ? 'btn-primary'
                  : (cand.isInternal ? 'btn-outline-warning' : 'btn-outline-secondary'),
                { 'opacity-75': isOnFileCandidateDisabled(cand.email) }
              ]"
              style="font-size: 0.73rem;"
              :disabled="sending || isOnFileCandidateDisabled(cand.email)"
              :title="isOnFileCandidateDisabled(cand.email) ? 'Customer email on file — disabled for one-click selection in Staging' : undefined"
              @click="!isOnFileCandidateDisabled(cand.email) && selectRecipientCandidate(cand.email)"
            >
              <span>{{ cand.label }}:</span>
              <span class="fw-semibold">{{ cand.email }}</span>
            </button>
          </div>

          <InputText
            :id="recipientInputId"
            ref="recipientInputRef"
            v-model="recipientEmail"
            :type="allowMultipleRecipients ? 'text' : 'email'"
            inputmode="email"
            autocomplete="email"
            autocorrect="off"
            autocapitalize="none"
            spellcheck="false"
            required
            :placeholder="allowMultipleRecipients ? 'admin1@example.com, admin2@example.com' : 'customer@example.com'"
            class="w-100 p-inputtext-sm"
            :disabled="sending"
            :invalid="Boolean(recipientError || isRecipientBlockedByAllowlist)"
            :aria-invalid="(recipientError || isRecipientBlockedByAllowlist) ? 'true' : 'false'"
            :aria-describedby="recipientError ? `${recipientHintId} ${recipientErrorId}` : recipientHintId"
            @input="onRecipientInput"
            @blur="onRecipientBlur"
          />

          <div
            v-if="isInternalRecipientSelected"
            class="small text-warning-emphasis d-flex align-items-start gap-1.5"
          >
            <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
            <span>This is an internal <code>@switchfiber.ph</code> address (staff/agent). Verify before sending to a customer.</span>
          </div>

          <div
            v-if="matchedOnFileRecipients.length > 0 && !recipientError"
            class="small text-warning-emphasis d-flex align-items-start gap-1.5"
            role="status"
          >
            <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
            <span>Staging notice: {{ matchedOnFileRecipients.join(', ') }} matches the customer email on file. Make sure you only send to your own test inbox.</span>
          </div>

          <div
            v-if="isRecipientBlockedByAllowlist && !recipientError"
            class="small text-danger d-flex align-items-start gap-1.5"
            role="alert"
          >
            <i class="pi pi-ban mt-0.5 flex-shrink-0" aria-hidden="true"></i>
            <span>This email is blocked in Staging so original customer addresses are never emailed. Enter or pick an allowed test email above to send.</span>
          </div>

          <small
            v-if="recipientError"
            :id="recipientErrorId"
            class="text-danger d-flex align-items-center gap-1"
          >
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
            <span>Error: {{ recipientError }}</span>
          </small>
        </div>

        <!-- Starter Template Picker -->
        <div class="d-flex flex-column gap-1.5">
          <div class="d-flex align-items-center justify-content-between gap-2">
            <label :for="presetSelectId" class="form-label small fw-semibold text-body mb-0">
              Starter Template
            </label>
            <Button
              v-if="selectedPresetObj"
              type="button"
              label="Re-apply Template"
              icon="pi pi-refresh"
              size="small"
              text
              class="p-0 px-1"
              :disabled="sending"
              @click="applyPresetByCode(selectedPresetCode)"
            />
          </div>
          <Select
            :input-id="presetSelectId"
            v-model="selectedPresetCode"
            :options="presetOptions"
            option-label="label"
            option-value="value"
            :loading="loadingTemplates"
            :disabled="sending"
            placeholder="Choose a starter template..."
            class="w-100 p-inputtext-sm"
            @update:model-value="onPresetChange"
          />
        </div>

        <!-- Subject -->
        <div class="d-flex flex-column gap-1">
          <label :for="subjectInputId" class="form-label small fw-semibold text-body mb-0">
            Subject <span class="text-danger" aria-hidden="true">*</span>
          </label>
          <span :id="subjectHintId" class="text-secondary" style="font-size: 0.74rem;">
            Subject shown in the customer's inbox (max 250 characters).
          </span>
          <InputText
            :id="subjectInputId"
            ref="subjectInputRef"
            v-model="subject"
            type="text"
            required
            :maxlength="250"
            placeholder="Enter email subject..."
            class="w-100 p-inputtext-sm"
            :disabled="sending"
            :invalid="Boolean(subjectError)"
            :aria-invalid="subjectError ? 'true' : 'false'"
            :aria-describedby="subjectError ? `${subjectHintId} ${subjectErrorId}` : subjectHintId"
            @input="onSubjectInput"
            @blur="onSubjectBlur"
          />
          <small
            v-if="subjectError"
            :id="subjectErrorId"
            class="text-danger d-flex align-items-center gap-1"
          >
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
            <span>Error: {{ subjectError }}</span>
          </small>
        </div>

        <!-- Message Body -->
        <div class="d-flex flex-column gap-1.5">
          <label :for="messageTextareaId" class="form-label small fw-semibold text-body mb-0">
            Message <span class="text-danger" aria-hidden="true">*</span>
          </label>
          <span :id="messageHintId" class="text-secondary" style="font-size: 0.74rem;">
            Plain text with line breaks — sent using the SwitchFiber email layout.
          </span>

          <div class="d-flex flex-wrap align-items-center gap-1">
            <span class="text-secondary me-1" style="font-size: 0.72rem;">Insert value:</span>
            <button
              v-for="chip in EMAIL_QUICK_INSERT_CHIPS"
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
            rows="6"
            auto-resize
            required
            :maxlength="10000"
            placeholder="Type your email message to the customer..."
            class="w-100 p-inputtext-sm"
            :disabled="sending"
            :invalid="Boolean(messageError)"
            :aria-invalid="messageError ? 'true' : 'false'"
            :aria-describedby="messageError ? `${messageHintId} ${messageErrorId}` : messageHintId"
            @input="onMessageInput"
            @blur="onMessageBlur"
          />

          <div class="d-flex align-items-center justify-content-between gap-2" style="font-size: 0.74rem;">
            <span class="text-secondary">
              <strong class="text-body">{{ messageText.length }}</strong> / 10,000 chars
            </span>
          </div>

          <small
            v-if="messageError"
            :id="messageErrorId"
            class="text-danger d-flex align-items-center gap-1"
          >
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
            <span>Error: {{ messageError }}</span>
          </small>
        </div>

        <!-- Optional Contract Attachment -->
        <div v-if="linkedJobOrder" class="form-check mb-0">
          <input
            :id="attachContractCheckboxId"
            v-model="attachContract"
            type="checkbox"
            class="form-check-input"
            :disabled="sending"
          />
          <label :for="attachContractCheckboxId" class="form-check-label small text-body">
            Attach Subscription Agreement PDF (JO #{{ linkedJobOrder.id }})
          </label>
        </div>

        <!-- Customer Email Footer Actions -->
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button
            type="button"
            label="Close"
            icon="pi pi-times"
            severity="secondary"
            outlined
            size="small"
            :disabled="sending"
            @click="close"
          />
          <Button
            type="submit"
            :label="sending ? 'Sending...' : 'Send Email'"
            icon="pi pi-send"
            size="small"
            :loading="sending"
            :disabled="isEmailSendingDisabled"
          />
        </div>
      </form>

      <!-- Always-Visible Email History Section -->
      <div class="border rounded-3 p-2.5 bg-body-tertiary">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <div class="d-flex align-items-center gap-2">
            <span class="small fw-semibold text-body">Email History</span>
            <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
              {{ logsTotalCount }}
            </span>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-1">
            <button
              v-for="f in historyFilterOptions"
              :key="f.value"
              type="button"
              class="btn btn-sm py-0 px-2 rounded-pill"
              :class="historyFilter === f.value ? 'btn-primary' : 'btn-outline-secondary'"
              style="font-size: 0.72rem;"
              :disabled="loadingLogs"
              @click="setHistoryFilter(f.value)"
            >
              {{ f.label }}
            </button>
            <Button
              type="button"
              icon="pi pi-refresh"
              size="small"
              text
              rounded
              class="p-0 ms-1"
              style="width: 1.5rem; height: 1.5rem;"
              aria-label="Refresh email history"
              :loading="loadingLogs"
              @click="loadEmailHistory({ reset: true })"
            />
          </div>
        </div>

        <div v-if="emailStatus && !emailStatus.schemaReady" class="small text-secondary fst-italic py-1">
          Email history unavailable until <code>Sql/009_email_logs.sql</code> is applied.
        </div>
        <div v-else-if="historyError" class="small text-danger py-1">
          {{ historyError }}
        </div>
        <div v-else-if="loadingLogs && logs.length === 0" class="small text-secondary py-1">
          Loading email history...
        </div>
        <div v-else-if="logs.length === 0" class="small text-secondary fst-italic py-1">
          No emails logged yet for this {{ isJobOrderMode ? 'job order' : 'subscriber' }}.
        </div>
        <div v-else class="d-flex flex-column gap-1.5" style="max-height: 240px; overflow-y: auto;">
          <div
            v-for="log in logs"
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
                <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.68rem;">
                  {{ EMAIL_CATEGORY_LABELS[log.category] || log.category }}
                </span>
                <span
                  class="badge rounded-pill"
                  :class="log.triggerMode === 'AUTO'
                    ? 'bg-info bg-opacity-10 text-info-emphasis'
                    : 'bg-primary bg-opacity-10 text-primary'"
                  style="font-size: 0.68rem;"
                >
                  {{ log.triggerMode === 'AUTO' ? 'Auto' : 'Manual' }}
                </span>
                <span class="small text-body fw-medium">{{ log.recipientEmail }}</span>
                <span
                  v-if="log.isRedirected"
                  class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis"
                  style="font-size: 0.68rem;"
                >
                  Redirected
                </span>
              </div>
              <span class="text-secondary" style="font-size: 0.72rem;">
                {{ formatEmailTimestamp(log.sentAtUtc) }}
              </span>
            </div>

            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div class="small text-body text-truncate" :title="log.subject">
                {{ log.subject }}
              </div>
              <div class="d-flex align-items-center gap-1.5 flex-shrink-0">
                <span
                  v-if="log.attachmentName"
                  class="badge bg-danger bg-opacity-10 text-danger"
                  style="font-size: 0.68rem;"
                  :title="log.attachmentName"
                >
                  <i class="pi pi-file-pdf me-1" aria-hidden="true"></i>PDF
                </span>
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none"
                  style="font-size: 0.73rem;"
                  :aria-expanded="isLogExpanded(log.id) ? 'true' : 'false'"
                  @click="toggleLogExpanded(log.id)"
                >
                  {{ isLogExpanded(log.id) ? 'Hide' : 'Details' }}
                </button>
              </div>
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

            <div
              v-if="isLogExpanded(log.id)"
              class="mt-1 pt-1.5 border-top d-flex flex-column gap-1 text-secondary"
              style="font-size: 0.74rem;"
            >
              <div class="d-flex flex-wrap gap-3">
                <span v-if="log.fromEmail"><strong>From:</strong> {{ log.fromEmail }}</span>
                <span v-if="log.effectiveRecipient"><strong>Effective To:</strong> {{ log.effectiveRecipient }}</span>
                <span v-if="log.provider"><strong>Provider:</strong> {{ formatEmailProviderLabel(log.provider) }}</span>
                <span><strong>Sent By:</strong> {{ log.sentByName || log.sentByEmail || log.source }}</span>
              </div>
              <div v-if="log.attachmentName">
                <strong>Attachment:</strong> {{ log.attachmentName }}
              </div>
              <div v-if="log.providerMessageId" class="text-break">
                <strong>Message ID:</strong> <code>{{ log.providerMessageId }}</code>
              </div>
              <div class="p-2 rounded-2 bg-body-tertiary border text-body">
                <pre class="mb-0" style="white-space: pre-wrap; font-family: inherit; font-size: 0.74rem;">{{ log.bodyText || log.bodyPreview || '(No body recorded)' }}</pre>
              </div>
            </div>
          </div>

          <div v-if="logs.length < logsTotalCount" class="pt-1 text-center">
            <Button
              type="button"
              label="Load more"
              size="small"
              text
              :loading="loadingLogs"
              @click="loadEmailHistory({ reset: false })"
            />
          </div>
        </div>
      </div>

      <!-- Close footer when No Linked JO is shown on Contract Tab -->
      <div v-if="activeTab === 'contract' && !loadingJobOrder && !linkedJobOrder" class="d-flex justify-content-end pt-2 border-top">
        <Button
          type="button"
          label="Close"
          icon="pi pi-times"
          severity="secondary"
          outlined
          size="small"
          @click="close"
        />
      </div>
    </div>
  </Dialog>

  <Dialog
    v-model:visible="pdfPreviewVisible"
    modal
    maximizable
    :draggable="false"
    :style="{ width: '92vw', maxWidth: '1080px' }"
    :header="pdfPreviewFilename || 'Subscription Agreement PDF Preview'"
    class="sfa-contract-pdf-preview-dialog"
    @hide="clearPdfPreview"
  >
    <div v-if="pdfPreviewUrl" class="w-100">
      <iframe
        :src="pdfPreviewUrl"
        title="Subscription Agreement PDF Preview"
        class="w-100 border rounded-3 bg-body-tertiary"
        style="height: 75vh;"
      ></iframe>
    </div>
    <template #footer>
      <div class="d-flex justify-content-end gap-2 w-100">
        <Button
          type="button"
          label="Open in New Tab"
          icon="pi pi-external-link"
          severity="secondary"
          outlined
          size="small"
          :disabled="!pdfPreviewUrl"
          @click="openPdfPreviewInNewTab"
        />
        <Button
          type="button"
          label="Download PDF"
          icon="pi pi-download"
          severity="primary"
          size="small"
          :disabled="!pdfPreviewUrl"
          @click="downloadPdfPreview"
        />
        <Button
          type="button"
          label="Close"
          icon="pi pi-times"
          severity="secondary"
          outlined
          size="small"
          @click="pdfPreviewVisible = false"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, useId, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import { useToast } from 'primevue/usetoast'
import { EmailService } from '../services/email'
import { JobOrderService } from '../services/jobOrders'
import { getDeliveryStatusMeta } from '../utils/messageStatus'
import { normalizeRadiusUserRow } from '../utils/radiusUserNormalizer'
import { findJobOrderForSubscriber } from '../utils/subscriberJobOrder'
import { isJobOrderContractEligible } from '../utils/jobOrderWorkflow'
import {
  EMAIL_CATEGORY_LABELS,
  EMAIL_QUICK_INSERT_CHIPS,
  SUBSCRIBER_EMAIL_PRESETS,
  buildSubscriberEmailVariables,
  extractSubscriberEmailCandidates,
  filterEmailTemplatesForContext,
  formatEmailProviderLabel,
  formatEmailTimestamp,
  isEmailBlockedByAllowlist,
  isInternalSwitchFiberEmail,
  isValidEmailAddress,
  normalizeAllowedRecipients,
  normalizeEmailTemplateRecord,
  parseContractLinkStatus,
  parseRecipientEmailList,
  pickDefaultSubscriberEmail,
  renderEmailTemplate,
  unwrapApiBlob,
  unwrapApiPayload
} from '../utils/emailHelpers'

const props = defineProps({
  visible: { type: Boolean, default: false },
  entityType: { type: String, default: 'SUBSCRIBER' },
  record: { type: Object, default: null }
})

const emit = defineEmits(['update:visible', 'sent'])

const toast = useToast()

const contractTabId = useId()
const customerTabId = useId()
const contractPanelId = useId()
const customerPanelId = useId()
const recipientInputId = useId()
const recipientHintId = useId()
const recipientErrorId = useId()
const contractNoteId = useId()
const contractNoteHintId = useId()
const contractNoteErrorId = useId()
const presetSelectId = useId()
const subjectInputId = useId()
const subjectHintId = useId()
const subjectErrorId = useId()
const messageTextareaId = useId()
const messageHintId = useId()
const messageErrorId = useId()
const attachContractCheckboxId = useId()

const recipientInputRef = ref(null)
const contractNoteRef = ref(null)
const subjectInputRef = ref(null)
const messageInputRef = ref(null)

let loadSeq = 0

const activeTab = ref('contract')
const loadingContext = ref(false)
const loadingJobOrder = ref(false)
const loadingLogs = ref(false)
const openingPdf = ref(false)
const downloadingPdf = ref(false)
const sending = ref(false)
const pdfPreviewVisible = ref(false)
const pdfPreviewUrl = ref('')
const pdfPreviewFilename = ref('')

const clearPdfPreview = () => {
  if (pdfPreviewUrl.value) {
    try {
      window.URL.revokeObjectURL(pdfPreviewUrl.value)
    } catch {
      // Ignore revoke errors
    }
    pdfPreviewUrl.value = ''
  }
  pdfPreviewFilename.value = ''
}

const triggerBlobDownload = (blobUrl, filename) => {
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

const openPdfPreviewInNewTab = () => {
  if (!pdfPreviewUrl.value) return
  window.open(pdfPreviewUrl.value, '_blank')
}

const downloadPdfPreview = () => {
  if (!pdfPreviewUrl.value) return
  triggerBlobDownload(pdfPreviewUrl.value, pdfPreviewFilename.value || 'SwitchFiber-Subscription-Agreement.pdf')
}

const emailStatus = ref(null)
const linkedJobOrder = ref(null)
const joLookupError = ref('')
const submitError = ref('')
const historyError = ref('')

const recipientEmail = ref('')
const recipientEdited = ref(false)
const recipientBlurred = ref(false)
const recipientError = ref('')

const contractNote = ref('')
const contractNoteError = ref('')

const selectedPresetCode = ref('__CUSTOM__')
const dbTemplates = ref([])
const loadingTemplates = ref(false)
const templatesLoadedFromServer = ref(false)
const usingFallbackTemplates = ref(false)
const subject = ref('')
const subjectBlurred = ref(false)
const subjectError = ref('')
const messageText = ref('')
const messageBlurred = ref(false)
const messageError = ref('')
const attachContract = ref(false)

const historyFilter = ref('ALL')
const logs = ref([])
const logsTotalCount = ref(0)
const logsPageNumber = ref(1)
const expandedLogIds = ref([])

const historyFilterOptions = [
  { label: 'All', value: 'ALL' },
  { label: 'Contract', value: 'CONTRACT' },
  { label: 'Customer', value: 'CUSTOMER' }
]

const isJobOrderMode = computed(() =>
  String(props.entityType || 'SUBSCRIBER').trim().toUpperCase() === 'JOB_ORDER'
)

const resolvedEntityType = computed(() =>
  isJobOrderMode.value ? 'JOB_ORDER' : 'SUBSCRIBER'
)

const cleanOptionalValue = (value) => {
  if (value === null || value === undefined) return ''
  const trimmed = String(value).trim()
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return ''
  }
  return trimmed
}

const normalizeJobOrderForDialog = (rec) => {
  if (!rec || typeof rec !== 'object') return null
  const rawId = rec.id ?? rec.Id ?? rec.ID
  const numId = Number(rawId)
  const resolvedId = Number.isFinite(numId) && numId > 0 ? numId : (cleanOptionalValue(rawId) || null)
  if (!resolvedId) return null

  return {
    ...rec,
    id: resolvedId,
    status: cleanOptionalValue(rec.status ?? rec.Status),
    applicationId: cleanOptionalValue(rec.applicationId ?? rec.ApplicationId),
    accountNo: cleanOptionalValue(rec.accountNo ?? rec.AccountNo ?? rec.accountNumber ?? rec.AccountNumber),
    contractLink: cleanOptionalValue(rec.contractLink ?? rec.ContractLink),
    applicantEmailAddress: cleanOptionalValue(rec.applicantEmailAddress ?? rec.ApplicantEmailAddress),
    emailAddress: cleanOptionalValue(rec.emailAddress ?? rec.EmailAddress),
    firstName: cleanOptionalValue(rec.firstName ?? rec.FirstName),
    middleInitial: cleanOptionalValue(rec.middleInitial ?? rec.MiddleInitial),
    lastName: cleanOptionalValue(rec.lastName ?? rec.LastName),
    choosePlan: cleanOptionalValue(rec.choosePlan ?? rec.ChoosePlan ?? rec.planName ?? rec.PlanName),
    planId: cleanOptionalValue(rec.planId ?? rec.PlanId),
    username: cleanOptionalValue(rec.username ?? rec.Username),
    barangay: cleanOptionalValue(rec.barangay ?? rec.Barangay),
    city: cleanOptionalValue(rec.city ?? rec.City),
    dateInstalled: rec.dateInstalled ?? rec.DateInstalled ?? null,
    installationDate: rec.installationDate ?? rec.InstallationDate ?? null,
    endTimeStamp: rec.endTimeStamp ?? rec.EndTimeStamp ?? null
  }
}

const normalizedRecord = computed(() => {
  const rec = props.record
  if (!rec || typeof rec !== 'object') return {}
  if (isJobOrderMode.value) return rec
  return (rec.radiusUser || rec.billingDetails) ? normalizeRadiusUserRow(rec) : rec
})

const entityId = computed(() => {
  const rec = normalizedRecord.value
  if (isJobOrderMode.value) {
    return String(rec.id ?? rec.Id ?? rec.ID ?? '').trim()
  }
  return String(rec.id ?? rec.Id ?? rec.ID ?? rec.accountNo ?? '').trim()
})

const accountNumber = computed(() => {
  const rec = normalizedRecord.value
  return String(rec.accountNo ?? rec.accountNumber ?? rec.AccountNo ?? '').trim()
})

const customerDisplayName = computed(() => {
  const rec = normalizedRecord.value
  if (isJobOrderMode.value) {
    const joined = [
      cleanOptionalValue(rec.firstName ?? rec.FirstName),
      cleanOptionalValue(rec.middleInitial ?? rec.MiddleInitial),
      cleanOptionalValue(rec.lastName ?? rec.LastName)
    ].filter(Boolean).join(' ')
    if (joined) return joined
    const named = cleanOptionalValue(rec.fullName ?? rec.FullName ?? rec.customerName ?? rec.applicantName)
    if (named) return named
    return entityId.value ? `Job Order #${entityId.value}` : 'Job Order'
  }
  return String(rec.fullName ?? rec.FullName ?? rec.name ?? rec.username ?? 'Subscriber').trim() || 'Subscriber'
})

const recordPlan = computed(() => {
  const rec = normalizedRecord.value
  return cleanOptionalValue(
    rec.plan ?? rec.Plan ?? rec.choosePlan ?? rec.ChoosePlan ?? rec.planName ?? rec.PlanName
  )
})

const recordBillingStatus = computed(() => {
  if (isJobOrderMode.value) return ''
  const rec = normalizedRecord.value
  return String(rec.billingStatus ?? rec.BillingStatus ?? rec.group ?? '').trim()
})

const dialogHeader = computed(() => {
  if (isJobOrderMode.value) {
    return entityId.value ? `Email & Contract — JO #${entityId.value}` : 'Email & Contract — Job Order'
  }
  return accountNumber.value ? `Email & Contract — ${accountNumber.value}` : 'Email & Contract — Subscriber'
})

const gatewayModeLabel = computed(() => {
  if (!emailStatus.value) return ''
  if (!emailStatus.value.enabled) return 'Disabled'
  return `Live (${formatEmailProviderLabel(emailStatus.value.provider)})`
})

const allowedRecipients = computed(() =>
  normalizeAllowedRecipients(emailStatus.value?.allowedRecipients)
)

const hasStagingManualOverride = computed(() =>
  Boolean(emailStatus.value?.allowManualRecipientOverride)
)

const allowMultipleRecipients = computed(() => hasStagingManualOverride.value)

const maxManualRecipients = computed(() =>
  Math.max(1, Number(emailStatus.value?.maxManualRecipients) || 10)
)

const hasStagingAllowlistOnly = computed(() =>
  Boolean(emailStatus.value?.hasRecipientAllowlist && !emailStatus.value?.hasRedirectOverride)
)

const parsedRecipientInfo = computed(() =>
  parseRecipientEmailList(recipientEmail.value, {
    allowMultiple: allowMultipleRecipients.value,
    maxCount: maxManualRecipients.value
  })
)

const isRecipientBlockedByAllowlist = computed(() =>
  hasStagingAllowlistOnly.value &&
  !hasStagingManualOverride.value &&
  Boolean(recipientEmail.value.trim()) &&
  isEmailBlockedByAllowlist(recipientEmail.value, emailStatus.value)
)

const isEmailSendingDisabled = computed(() =>
  Boolean(loadingContext.value || (emailStatus.value && !emailStatus.value.enabled) || isRecipientBlockedByAllowlist.value)
)

const emailCandidates = computed(() =>
  extractSubscriberEmailCandidates(isJobOrderMode.value ? null : normalizedRecord.value, linkedJobOrder.value)
)

const isInternalRecipientSelected = computed(() =>
  parsedRecipientInfo.value.emails.some(isInternalSwitchFiberEmail)
)

const isAllowedPresetEmail = (email) =>
  allowedRecipients.value.some(a => a.toLowerCase() === String(email || '').trim().toLowerCase())

const isOnFileCandidateDisabled = (email) =>
  hasStagingManualOverride.value && !isAllowedPresetEmail(email)

const matchedOnFileRecipients = computed(() => {
  if (!hasStagingManualOverride.value) return []
  const onFile = new Set(
    emailCandidates.value
      .map(c => c.email.toLowerCase())
      .filter(e => !isAllowedPresetEmail(e))
  )
  return parsedRecipientInfo.value.emails.filter(e => onFile.has(e.toLowerCase()))
})

const isJoContractEligible = computed(() =>
  Boolean(linkedJobOrder.value && isJobOrderContractEligible(linkedJobOrder.value))
)

const contractLinkInfo = computed(() =>
  parseContractLinkStatus(linkedJobOrder.value?.contractLink)
)

const latestSentContractLog = computed(() =>
  logs.value.find(l => l && l.category === 'CONTRACT' && l.status === 'SENT') || null
)

const contractDeliveryBadge = computed(() => {
  if (contractLinkInfo.value.isEmailed) {
    return {
      label: 'Contract Emailed',
      detail: formatEmailTimestamp(contractLinkInfo.value.emailedAtUtc),
      cls: 'bg-success bg-opacity-10 text-success'
    }
  }
  if (latestSentContractLog.value) {
    return {
      label: 'Contract Emailed',
      detail: formatEmailTimestamp(latestSentContractLog.value.sentAtUtc),
      cls: 'bg-success bg-opacity-10 text-success'
    }
  }
  if (contractLinkInfo.value.isLegacyLink) {
    return {
      label: 'Legacy Drive Link',
      detail: 'Not emailed via v2 yet',
      cls: 'bg-secondary bg-opacity-10 text-secondary'
    }
  }
  return {
    label: 'Not Emailed Yet',
    detail: '',
    cls: 'bg-secondary bg-opacity-10 text-secondary'
  }
})

const contractSubmitLabel = computed(() => {
  if (sending.value) return 'Sending...'
  return contractLinkInfo.value.isEmailed || latestSentContractLog.value
    ? 'Resend Contract PDF'
    : 'Send Contract PDF'
})

const joInstalledDateLabel = computed(() => {
  const raw = linkedJobOrder.value?.dateInstalled ??
    linkedJobOrder.value?.installationDate ??
    linkedJobOrder.value?.endTimeStamp
  if (!raw) return ''
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return String(raw)
  return parsed.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
})

const fallbackTemplates = computed(() =>
  SUBSCRIBER_EMAIL_PRESETS.map(normalizeEmailTemplateRecord).filter(Boolean)
)

const sourceTemplates = computed(() => {
  if (templatesLoadedFromServer.value && !usingFallbackTemplates.value) {
    return dbTemplates.value
  }
  return fallbackTemplates.value
})

const availableTemplates = computed(() =>
  filterEmailTemplatesForContext(sourceTemplates.value, resolvedEntityType.value)
)

const presetOptions = computed(() => [
  { label: 'Blank / Custom Email', value: '__CUSTOM__' },
  ...availableTemplates.value.map(p => ({
    label: p.isDefault ? `${p.name} (Default)` : p.name,
    value: p.code
  }))
])

const selectedPresetObj = computed(() =>
  availableTemplates.value.find(p => p.code === selectedPresetCode.value) || null
)

const templateVariables = computed(() =>
  buildSubscriberEmailVariables(isJobOrderMode.value ? null : normalizedRecord.value, linkedJobOrder.value)
)

const isCandidateSelected = (email) => {
  const target = String(email || '').trim().toLowerCase()
  if (!target) return false
  if (allowMultipleRecipients.value) {
    return parsedRecipientInfo.value.emails.some(addr => addr.toLowerCase() === target)
  }
  return recipientEmail.value.trim().toLowerCase() === target
}

const selectRecipientCandidate = (email) => {
  recipientEdited.value = true
  if (allowMultipleRecipients.value) {
    const target = String(email || '').trim()
    const targetLower = target.toLowerCase()
    const currentTokens = recipientEmail.value
      .split(',')
      .map(part => part.trim())
      .filter(Boolean)
    const alreadyPresent = currentTokens.some(part => part.toLowerCase() === targetLower)
    if (alreadyPresent) {
      recipientEmail.value = currentTokens
        .filter(part => part.toLowerCase() !== targetLower)
        .join(', ')
    } else {
      if (parsedRecipientInfo.value.emails.length < maxManualRecipients.value) {
        currentTokens.push(target)
      }
      recipientEmail.value = currentTokens.join(', ')
    }
  } else {
    recipientEmail.value = email
  }
  recipientError.value = ''
  submitError.value = ''
}

const validateRecipient = ({ showErrors = true } = {}) => {
  const trimmed = recipientEmail.value.trim()
  if (!trimmed) {
    if (showErrors) {
      recipientError.value = 'Enter a recipient email address (e.g. customer@example.com).'
    }
    return false
  }

  const parsed = parseRecipientEmailList(trimmed, {
    allowMultiple: allowMultipleRecipients.value,
    maxCount: maxManualRecipients.value
  })

  if (parsed.hasDisallowedSeparator) {
    if (showErrors) {
      recipientError.value = allowMultipleRecipients.value
        ? 'Separate multiple email addresses with commas only (no semicolons or line breaks).'
        : 'Enter an email address in the format you@example.com.'
    }
    return false
  }

  if (parsed.emails.length === 0 && parsed.invalid.length === 0) {
    if (showErrors) {
      recipientError.value = 'Enter a recipient email address (e.g. customer@example.com).'
    }
    return false
  }

  if (parsed.invalid.length > 0) {
    if (showErrors) {
      recipientError.value = allowMultipleRecipients.value
        ? `Invalid email address: ${parsed.invalid[0]}. Separate multiple addresses with commas.`
        : 'Enter an email address in the format you@example.com.'
    }
    return false
  }

  if (parsed.tooMany) {
    if (showErrors) {
      recipientError.value = `Enter at most ${maxManualRecipients.value} comma-separated email addresses.`
    }
    return false
  }

  if (hasStagingAllowlistOnly.value && !hasStagingManualOverride.value && isEmailBlockedByAllowlist(trimmed, emailStatus.value)) {
    if (showErrors) {
      recipientError.value = 'Blocked in Staging. Enter or pick an allowed test email address.'
    }
    return false
  }

  recipientError.value = ''
  return true
}

const onRecipientInput = () => {
  recipientEdited.value = true
  submitError.value = ''
  if (recipientError.value && validateRecipient({ showErrors: false })) {
    recipientError.value = ''
  }
}

const onRecipientBlur = () => {
  recipientBlurred.value = true
  if (recipientEmail.value.trim() || recipientBlurred.value) {
    validateRecipient({ showErrors: Boolean(recipientEmail.value.trim()) })
  }
}

const validateContractNote = ({ showErrors = true } = {}) => {
  if (contractNote.value.trim().length > 1000) {
    if (showErrors) contractNoteError.value = 'Optional note must not exceed 1,000 characters.'
    return false
  }
  contractNoteError.value = ''
  return true
}

const onContractNoteInput = () => {
  if (contractNoteError.value && validateContractNote({ showErrors: false })) {
    contractNoteError.value = ''
  }
}

const validateSubject = ({ showErrors = true } = {}) => {
  const trimmed = subject.value.trim()
  if (!trimmed) {
    if (showErrors) subjectError.value = 'Enter an email subject line.'
    return false
  }
  if (/[\r\n]/.test(trimmed)) {
    if (showErrors) subjectError.value = 'Subject cannot contain line breaks.'
    return false
  }
  if (trimmed.length > 250) {
    if (showErrors) subjectError.value = 'Subject must not exceed 250 characters.'
    return false
  }
  subjectError.value = ''
  return true
}

const onSubjectInput = () => {
  submitError.value = ''
  if (subjectError.value && validateSubject({ showErrors: false })) {
    subjectError.value = ''
  }
}

const onSubjectBlur = () => {
  subjectBlurred.value = true
  if (subject.value.trim()) {
    validateSubject({ showErrors: true })
  }
}

const validateMessage = ({ showErrors = true } = {}) => {
  const trimmed = messageText.value.trim()
  if (!trimmed) {
    if (showErrors) messageError.value = 'Enter an email message to send.'
    return false
  }
  if (trimmed.length > 10000) {
    if (showErrors) messageError.value = 'Message must not exceed 10,000 characters.'
    return false
  }
  messageError.value = ''
  return true
}

const onMessageInput = () => {
  submitError.value = ''
  if (messageError.value && validateMessage({ showErrors: false })) {
    messageError.value = ''
  }
}

const onMessageBlur = () => {
  messageBlurred.value = true
  if (messageText.value.trim()) {
    validateMessage({ showErrors: true })
  }
}

const applyPresetByCode = (code) => {
  if (!code || code === '__CUSTOM__') return
  const tpl = availableTemplates.value.find(p => p.code === code)
  if (!tpl) return
  subject.value = renderEmailTemplate(tpl.subjectTemplate, templateVariables.value)
  messageText.value = renderEmailTemplate(tpl.bodyTemplate, templateVariables.value)
  attachContract.value = Boolean(tpl.attachContractDefault && linkedJobOrder.value)
  subjectError.value = ''
  messageError.value = ''
}

const onPresetChange = (code) => {
  submitError.value = ''
  if (code === '__CUSTOM__') {
    subject.value = ''
    messageText.value = ''
    subjectError.value = ''
    messageError.value = ''
    return
  }
  applyPresetByCode(code)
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

const focusControl = (targetRef) => {
  const rootEl = targetRef.value?.$el || targetRef.value
  const inputEl = rootEl?.matches?.('input, textarea')
    ? rootEl
    : rootEl?.querySelector?.('input, textarea')
  if (inputEl && typeof inputEl.focus === 'function') {
    inputEl.focus()
  }
}

const switchTab = (tab) => {
  if (sending.value) return
  activeTab.value = tab === 'customer' ? 'customer' : 'contract'
  submitError.value = ''
}

const isLogExpanded = (id) => expandedLogIds.value.includes(id)

const toggleLogExpanded = (id) => {
  if (expandedLogIds.value.includes(id)) {
    expandedLogIds.value = expandedLogIds.value.filter(x => x !== id)
  } else {
    expandedLogIds.value = [...expandedLogIds.value, id]
  }
}

const loadEmailHistory = async ({ reset = true, seq = loadSeq } = {}) => {
  if (emailStatus.value && emailStatus.value.schemaReady === false) {
    logs.value = []
    logsTotalCount.value = 0
    return
  }

  const nextPage = reset ? 1 : logsPageNumber.value + 1
  const params = {
    matchMode: 'any',
    pageNumber: nextPage,
    pageSize: 20
  }
  if (entityId.value) {
    params.entityType = resolvedEntityType.value
    params.entityId = entityId.value
  }
  if (accountNumber.value) {
    params.accountNumber = accountNumber.value
  }
  if (linkedJobOrder.value?.id) {
    params.jobOrderId = linkedJobOrder.value.id
  }
  if (historyFilter.value !== 'ALL') {
    params.category = historyFilter.value
  }

  if (!params.entityId && !params.accountNumber && !params.jobOrderId) {
    logs.value = []
    logsTotalCount.value = 0
    return
  }

  loadingLogs.value = true
  historyError.value = ''
  try {
    const raw = await EmailService.getLogs(params)
    if (seq !== loadSeq) return
    const res = unwrapApiPayload(raw)
    const items = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
    const total = Number(res?.totalCount ?? items.length) || 0

    if (reset) {
      logs.value = items
    } else {
      const existingIds = new Set(logs.value.map(l => l.id))
      logs.value = [...logs.value, ...items.filter(l => !existingIds.has(l.id))]
    }
    logsPageNumber.value = nextPage
    logsTotalCount.value = total
  } catch (err) {
    if (seq !== loadSeq) return
    if (err?.status === 503) {
      if (emailStatus.value) emailStatus.value = { ...emailStatus.value, schemaReady: false }
      logs.value = []
      logsTotalCount.value = 0
    } else {
      historyError.value = err?.message || 'Unable to load email history.'
    }
  } finally {
    if (seq === loadSeq) {
      loadingLogs.value = false
    }
  }
}

const setHistoryFilter = (nextFilter) => {
  if (historyFilter.value === nextFilter) return
  historyFilter.value = nextFilter
  loadEmailHistory({ reset: true })
}

const initializeDialog = async () => {
  const currentSeq = ++loadSeq

  activeTab.value = 'contract'
  emailStatus.value = null
  linkedJobOrder.value = null
  joLookupError.value = ''
  submitError.value = ''
  historyError.value = ''

  recipientEdited.value = false
  recipientBlurred.value = false
  recipientError.value = ''
  recipientEmail.value = ''

  contractNote.value = ''
  contractNoteError.value = ''

  selectedPresetCode.value = '__CUSTOM__'
  dbTemplates.value = []
  templatesLoadedFromServer.value = false
  usingFallbackTemplates.value = false
  loadingTemplates.value = true
  subject.value = ''
  subjectBlurred.value = false
  subjectError.value = ''
  messageText.value = ''
  messageBlurred.value = false
  messageError.value = ''
  attachContract.value = false

  historyFilter.value = 'ALL'
  logs.value = []
  logsTotalCount.value = 0
  logsPageNumber.value = 1
  expandedLogIds.value = []

  loadingContext.value = true
  loadingJobOrder.value = !isJobOrderMode.value

  const applyTemplatesResult = (templatesRes) => {
    if (templatesRes?.status === 'fulfilled' && emailStatus.value?.templatesSchemaReady !== false) {
      const tplPayload = unwrapApiPayload(templatesRes.value)
      if (Array.isArray(tplPayload)) {
        const normalized = tplPayload.map(normalizeEmailTemplateRecord).filter(Boolean)
        if (normalized.length === 0 && emailStatus.value?.templatesSchemaReady === false) {
          dbTemplates.value = []
          templatesLoadedFromServer.value = false
          usingFallbackTemplates.value = true
        } else {
          dbTemplates.value = normalized
          templatesLoadedFromServer.value = true
          usingFallbackTemplates.value = false
        }
        return
      }
    }
    dbTemplates.value = []
    templatesLoadedFromServer.value = false
    usingFallbackTemplates.value = true
  }

  try {
    if (isJobOrderMode.value) {
      linkedJobOrder.value = normalizeJobOrderForDialog(normalizedRecord.value)
      const [statusRes, templatesRes] = await Promise.allSettled([
        EmailService.getStatus(),
        EmailService.getTemplates({ includeInactive: false })
      ])

      if (currentSeq !== loadSeq) return

      if (statusRes.status === 'fulfilled') {
        emailStatus.value = unwrapApiPayload(statusRes.value)
      }
      applyTemplatesResult(templatesRes)

      if (!recipientEdited.value && !recipientEmail.value && !hasStagingManualOverride.value && statusRes.status === 'fulfilled') {
        recipientEmail.value = pickDefaultSubscriberEmail(emailCandidates.value)
      }
    } else {
      const [statusRes, templatesRes, joRes] = await Promise.allSettled([
        EmailService.getStatus(),
        EmailService.getTemplates({ includeInactive: false }),
        findJobOrderForSubscriber(normalizedRecord.value, {
          fetchJobOrdersPaged: (p) => JobOrderService.getJobOrdersPaged(p, { cancelOnNavigate: false })
        })
      ])

      if (currentSeq !== loadSeq) return

      if (statusRes.status === 'fulfilled') {
        emailStatus.value = unwrapApiPayload(statusRes.value)
      }
      applyTemplatesResult(templatesRes)

      if (joRes.status === 'fulfilled') {
        linkedJobOrder.value = joRes.value?.jobOrder || null
        if (!recipientEdited.value && !recipientEmail.value && !hasStagingManualOverride.value && statusRes.status === 'fulfilled') {
          recipientEmail.value = pickDefaultSubscriberEmail(emailCandidates.value)
        }
      } else {
        joLookupError.value = joRes.reason?.message || 'Unable to look up linked Job Order.'
      }
    }
  } finally {
    if (currentSeq === loadSeq) {
      loadingContext.value = false
      loadingJobOrder.value = false
      loadingTemplates.value = false
    }
  }

  if (currentSeq === loadSeq) {
    await loadEmailHistory({ reset: true, seq: currentSeq })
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

const openContractPdf = async (download = false) => {
  const joId = linkedJobOrder.value?.id
  if (!joId || openingPdf.value || downloadingPdf.value) return

  if (download) downloadingPdf.value = true
  else openingPdf.value = true

  try {
    const res = await JobOrderService.getJobOrderContractPdfBlob(joId, { download }, { cancelOnNavigate: false })
    const blob = unwrapApiBlob(res, 'application/pdf')
    const blobUrl = window.URL.createObjectURL(blob)
    const filename = `SwitchFiber-Subscription-Agreement-${accountNumber.value || `JO-${joId}`}.pdf`

    if (download) {
      triggerBlobDownload(blobUrl, filename)
      setTimeout(() => {
        try {
          window.URL.revokeObjectURL(blobUrl)
        } catch {
          // Ignore revoke errors
        }
      }, 60000)
    } else {
      clearPdfPreview()
      pdfPreviewUrl.value = blobUrl
      pdfPreviewFilename.value = filename
      pdfPreviewVisible.value = true
    }
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Contract PDF failed',
      detail: err?.message || 'Unable to generate Subscription Agreement PDF.',
      life: 5000
    })
  } finally {
    openingPdf.value = false
    downloadingPdf.value = false
  }
}

onUnmounted(() => {
  clearPdfPreview()
})

const handleSendContract = async () => {
  submitError.value = ''
  if (!linkedJobOrder.value?.id) return

  const validEmail = validateRecipient({ showErrors: true })
  const validNote = validateContractNote({ showErrors: true })

  if (!validEmail) {
    await nextTick()
    focusControl(recipientInputRef)
    return
  }
  if (!validNote) {
    await nextTick()
    focusControl(contractNoteRef)
    return
  }

  sending.value = true
  try {
    const raw = await EmailService.sendContract({
      jobOrderId: linkedJobOrder.value.id,
      toEmail: allowMultipleRecipients.value
        ? parsedRecipientInfo.value.emails.join(', ')
        : recipientEmail.value.trim(),
      accountNumber: accountNumber.value || null,
      entityId: entityId.value || null,
      note: contractNote.value.trim() || null,
      force: true
    })
    const res = unwrapApiPayload(raw) || {}

    if (res.sent) {
      if (res.contractLink && linkedJobOrder.value) {
        linkedJobOrder.value = { ...linkedJobOrder.value, contractLink: res.contractLink }
      }
      contractNote.value = ''
      toast.add({
        severity: 'success',
        summary: 'Contract PDF emailed',
        detail: res.isRedirected && res.effectiveRecipient
          ? `Sent (redirected to ${res.effectiveRecipient}; intended: ${res.recipientEmail}).`
          : `Subscription Agreement PDF sent to ${res.recipientEmail || recipientEmail.value.trim()}.`,
        life: 5000
      })
      emit('sent', { ...res, jobOrderId: linkedJobOrder.value?.id ?? null })
    } else if (res.skippedReason) {
      submitError.value = res.skippedReason
      toast.add({
        severity: 'warn',
        summary: 'Contract email skipped',
        detail: res.skippedReason,
        life: 5000
      })
    } else {
      const detail = res.error || 'Unable to email Subscription Agreement PDF.'
      submitError.value = detail
      toast.add({
        severity: 'error',
        summary: 'Contract email failed',
        detail,
        life: 5000
      })
    }

    if (emailStatus.value?.schemaReady !== false) {
      await loadEmailHistory({ reset: true })
    }
  } catch (err) {
    const detail = err?.message || 'Unable to email Subscription Agreement PDF.'
    submitError.value = detail
    toast.add({
      severity: 'error',
      summary: 'Contract email failed',
      detail,
      life: 5000
    })
  } finally {
    sending.value = false
  }
}

const handleSendCustomerEmail = async () => {
  submitError.value = ''
  const validEmail = validateRecipient({ showErrors: true })
  const validSubject = validateSubject({ showErrors: true })
  const validMessage = validateMessage({ showErrors: true })

  if (!validEmail) {
    await nextTick()
    focusControl(recipientInputRef)
    return
  }
  if (!validSubject) {
    await nextTick()
    focusControl(subjectInputRef)
    return
  }
  if (!validMessage) {
    await nextTick()
    focusControl(messageInputRef)
    return
  }

  sending.value = true
  try {
    const raw = await EmailService.sendEmail({
      entityType: resolvedEntityType.value,
      entityId: entityId.value || null,
      accountNumber: accountNumber.value || null,
      jobOrderId: linkedJobOrder.value?.id ?? null,
      recipientName: customerDisplayName.value,
      toEmail: allowMultipleRecipients.value
        ? parsedRecipientInfo.value.emails.join(', ')
        : recipientEmail.value.trim(),
      subject: subject.value.trim(),
      message: messageText.value.trim(),
      attachContract: Boolean(attachContract.value && linkedJobOrder.value?.id),
      category: selectedPresetObj.value?.category || 'CUSTOMER'
    })
    const res = unwrapApiPayload(raw) || {}

    if (res.sent) {
      selectedPresetCode.value = '__CUSTOM__'
      subject.value = ''
      subjectBlurred.value = false
      messageText.value = ''
      messageBlurred.value = false
      attachContract.value = false
      toast.add({
        severity: 'success',
        summary: 'Email Sent',
        detail: res.isRedirected && res.effectiveRecipient
          ? `Sent (redirected to ${res.effectiveRecipient}; intended: ${res.recipientEmail}).`
          : `Email sent to ${res.recipientEmail || recipientEmail.value.trim()}.`,
        life: 5000
      })
      emit('sent', { ...res, jobOrderId: linkedJobOrder.value?.id ?? null })
    } else if (res.skippedReason) {
      submitError.value = res.skippedReason
      toast.add({
        severity: 'warn',
        summary: 'Email Skipped',
        detail: res.skippedReason,
        life: 5000
      })
    } else {
      const detail = res.error || 'Failed to send email.'
      submitError.value = detail
      toast.add({
        severity: 'error',
        summary: 'Email Failed',
        detail,
        life: 5000
      })
    }

    if (emailStatus.value?.schemaReady !== false) {
      await loadEmailHistory({ reset: true })
    }
  } catch (err) {
    const detail = err?.message || 'Unable to send email.'
    submitError.value = detail
    toast.add({
      severity: 'error',
      summary: 'Email Request Failed',
      detail,
      life: 5000
    })
  } finally {
    sending.value = false
  }
}

const onVisibleChange = (nextVal) => {
  if (!sending.value) {
    emit('update:visible', Boolean(nextVal))
  }
}

const close = () => {
  if (!sending.value) {
    emit('update:visible', false)
  }
}
</script>
