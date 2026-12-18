<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-settings-panel-integrations">
    <!-- Locked View: Password Confirmation Gate -->
    <div v-if="!isUnlocked" class="card shadow-sm border-0 rounded-4 p-4 bg-body">
      <div class="d-flex align-items-center justify-content-between gap-3 mb-4 pb-3 border-bottom flex-wrap">
        <div class="d-flex align-items-center gap-3">
          <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
            <i class="pi pi-key fs-4" aria-hidden="true"></i>
          </div>
          <div>
            <h4 class="fw-bold mb-1">Email &amp; SMS Integrations</h4>
            <p class="text-secondary small mb-0">
              Manage Email (Gmail SMTP, Azure Email, Resend) and Text / SMS (iTexMo, Semaphore, M360, Dry-Run) providers, API keys, and connection health.
            </p>
          </div>
        </div>
        <span class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25 px-3 py-1.5">
          <i class="pi pi-lock me-1" aria-hidden="true"></i>
          Locked
        </span>
      </div>

      <div class="alert alert-info border-0 bg-info bg-opacity-10 text-body small mb-4 d-flex align-items-start gap-2">
        <i class="pi pi-shield mt-0.5 text-info-emphasis flex-shrink-0" aria-hidden="true"></i>
        <div>
          <div class="fw-semibold mb-1">Admin Password Confirmation Required</div>
          <div class="text-secondary">
            Only <strong>Super Admin</strong> and <strong>Admin</strong> accounts can unlock and edit integration keys. Unlocking opens an in-memory 20-minute session scoped strictly to this server environment.
          </div>
        </div>
      </div>

      <form class="row g-3" style="max-width: 520px;" @submit.prevent="handleUnlock">
        <div class="col-12">
          <label :for="unlockIdInputId" class="form-label small fw-semibold text-body mb-1">
            Admin Email or Username
          </label>
          <InputText
            :id="unlockIdInputId"
            v-model="unlockIdentifier"
            type="text"
            autocomplete="username"
            placeholder="admin@switchfiber.ph"
            class="w-100 p-inputtext-sm"
            :disabled="unlocking"
          />
        </div>

        <div class="col-12">
          <label :for="unlockPwdInputId" class="form-label small fw-semibold text-body mb-1">
            Confirm Password
          </label>
          <Password
            :id="unlockPwdInputId"
            v-model="unlockPassword"
            :feedback="false"
            toggleMask
            autocomplete="current-password"
            placeholder="Enter your password to unlock"
            class="w-100"
            inputClass="w-100 p-inputtext-sm"
            :disabled="unlocking"
          />
        </div>

        <div v-if="unlockError" class="col-12">
          <div class="alert alert-danger py-2 px-3 mb-0 small d-flex align-items-start gap-2" role="alert">
            <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
            <span>{{ unlockError }}</span>
          </div>
        </div>

        <div class="col-12 pt-1 d-flex align-items-center gap-2">
          <Button
            type="submit"
            :label="unlockButtonLabel"
            icon="pi pi-unlock"
            size="small"
            :loading="unlocking"
            :disabled="unlockDisabled"
          />
        </div>
      </form>
    </div>

    <!-- Unlocked View -->
    <template v-else-if="state && draft">
      <!-- Top Control & Environment Bar -->
      <div class="card shadow-sm border-0 rounded-4 p-4 bg-body">
        <div class="d-flex flex-wrap align-items-start justify-content-between gap-3 pb-3 mb-3 border-bottom">
          <div class="d-flex align-items-center gap-3">
            <div class="p-3 bg-primary bg-opacity-10 text-primary rounded-3">
              <i class="pi pi-sliders-h fs-4" aria-hidden="true"></i>
            </div>
            <div>
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h4 class="fw-bold mb-0">Email &amp; SMS Integrations</h4>
                <span class="badge rounded-pill px-2.5 py-1 fw-semibold" :class="environmentBadgeClass">
                  {{ environmentLabel }}
                </span>
              </div>
              <p class="text-secondary small mb-0">
                Unlocked as <strong class="text-body">{{ actorSummaryLabel }}</strong>
                &bull; Session expires in <code class="fw-semibold">{{ sessionCountdown }}</code>
              </p>
            </div>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2">
            <Button
              type="button"
              label="Refresh"
              icon="pi pi-refresh"
              severity="secondary"
              outlined
              size="small"
              :loading="loadingState"
              :disabled="saving || importing"
              @click="reloadState"
            />
            <Button
              type="button"
              label="Import from Server Config"
              icon="pi pi-download"
              :severity="state.hasImportableServerConfig ? 'warning' : 'secondary'"
              :outlined="!state.hasImportableServerConfig"
              size="small"
              :disabled="loadingState || saving || importing || !state.schemaReady || !state.encryptionReady"
              @click="openImportDialog"
            />
            <Button
              type="button"
              label="Lock Now"
              icon="pi pi-lock"
              severity="secondary"
              outlined
              size="small"
              :disabled="locking"
              @click="handleLock"
            />
          </div>
        </div>

        <!-- Readiness & Import Alerts -->
        <div v-if="!state.schemaReady" class="alert alert-danger py-2 px-3 mb-3 small d-flex align-items-start gap-2" role="alert">
          <i class="pi pi-database mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>
            Integration settings tables are not initialized on this database yet. Apply <code>Sql/010_integration_settings.sql</code> before saving changes.
          </span>
        </div>

        <div v-if="!state.encryptionReady" class="alert alert-danger py-2 px-3 mb-3 small d-flex align-items-start gap-2" role="alert">
          <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>
            <code>Security:ConfigEncryptionKey</code> is not configured on the API server. Encrypted secrets cannot be saved or read.
          </span>
        </div>

        <div
          v-if="state.hasImportableServerConfig && state.schemaReady"
          class="alert alert-info py-2 px-3 mb-3 small d-flex flex-wrap align-items-center justify-content-between gap-2"
        >
          <div class="d-flex align-items-start gap-2">
            <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
            <span>
              Some values are currently loaded from server config files. Click <strong>Import from Server Config</strong> to copy them into the encrypted database tables so they can be managed directly here.
            </span>
          </div>
        </div>

        <div v-if="panelError" class="alert alert-danger py-2 px-3 mb-3 small d-flex align-items-start gap-2" role="alert">
          <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
          <span>{{ panelError }}</span>
        </div>

        <!-- Live Overview Summary Cards -->
        <div class="row g-3">
          <div class="col-md-6">
            <button
              type="button"
              class="w-100 text-start p-3 rounded-3 border bg-body-tertiary h-100 d-flex flex-column gap-2"
              :class="{ 'border-primary': activeChannel === 'email' }"
              @click="selectChannel('email')"
            >
              <div class="d-flex align-items-center justify-content-between gap-2 w-100">
                <div class="d-flex align-items-center gap-2">
                  <i class="pi pi-envelope text-primary" aria-hidden="true"></i>
                  <span class="fw-semibold small text-body">Email Gateway</span>
                </div>
                <span
                  class="badge rounded-pill px-2 py-1"
                  :class="state.email.enabled ? 'bg-success bg-opacity-10 text-success' : 'bg-secondary bg-opacity-15 text-secondary'"
                >
                  {{ state.email.enabled ? 'Enabled' : 'Disabled' }}
                </span>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span class="fw-bold text-body">{{ formatEmailProviderLabel(state.email.provider) }}</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="activeEmailStatusMeta.badgeClass">
                  <i class="pi me-1" :class="activeEmailStatusMeta.icon" aria-hidden="true"></i>
                  {{ activeEmailStatusMeta.label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="activeEmailSourceMeta.badgeClass">
                  {{ activeEmailSourceMeta.label }}
                </span>
              </div>
              <div class="text-secondary" style="font-size: 0.76rem;">
                Active Sender: <strong class="text-body">{{ activeEmailSenderDisplay }}</strong>
              </div>
            </button>
          </div>

          <div class="col-md-6">
            <button
              type="button"
              class="w-100 text-start p-3 rounded-3 border bg-body-tertiary h-100 d-flex flex-column gap-2"
              :class="{ 'border-primary': activeChannel === 'sms' }"
              @click="selectChannel('sms')"
            >
              <div class="d-flex align-items-center justify-content-between gap-2 w-100">
                <div class="d-flex align-items-center gap-2">
                  <i class="pi pi-mobile text-primary" aria-hidden="true"></i>
                  <span class="fw-semibold small text-body">Text / SMS Gateway</span>
                </div>
                <div class="d-flex align-items-center gap-1">
                  <span
                    class="badge rounded-pill px-2 py-1"
                    :class="state.sms.enabled ? 'bg-success bg-opacity-10 text-success' : 'bg-secondary bg-opacity-15 text-secondary'"
                  >
                    {{ state.sms.enabled ? 'Enabled' : 'Disabled' }}
                  </span>
                  <span
                    class="badge rounded-pill px-2 py-1"
                    :class="state.sms.dryRun ? 'bg-warning bg-opacity-15 text-warning-emphasis' : 'bg-primary bg-opacity-10 text-primary'"
                  >
                    {{ state.sms.dryRun ? 'Dry-Run' : 'Live' }}
                  </span>
                </div>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span class="fw-bold text-body">{{ formatSmsProviderLabel(state.sms.provider) }}</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="activeSmsStatusMeta.badgeClass">
                  <i class="pi me-1" :class="activeSmsStatusMeta.icon" aria-hidden="true"></i>
                  {{ activeSmsStatusMeta.label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="activeSmsSourceMeta.badgeClass">
                  {{ activeSmsSourceMeta.label }}
                </span>
              </div>
              <div class="text-secondary" style="font-size: 0.76rem;">
                Default Mask: <strong class="text-body">{{ activeSmsSenderDisplay }}</strong>
              </div>
            </button>
          </div>
        </div>
      </div>

      <!-- Channel Sub-Tabs -->
      <div class="card shadow-sm border-0 rounded-4 p-4 bg-body">
        <ul class="nav nav-pills nav-fill bg-body-tertiary p-1 rounded-3 border mb-4" role="tablist">
          <li class="nav-item" role="presentation">
            <button
              type="button"
              role="tab"
              class="nav-link py-2 px-3 small fw-semibold d-flex align-items-center justify-content-center gap-2"
              :class="{ active: activeChannel === 'email' }"
              :aria-selected="activeChannel === 'email' ? 'true' : 'false'"
              @click="selectChannel('email')"
            >
              <i class="pi pi-envelope" aria-hidden="true"></i>
              <span>Email Providers</span>
            </button>
          </li>
          <li class="nav-item" role="presentation">
            <button
              type="button"
              role="tab"
              class="nav-link py-2 px-3 small fw-semibold d-flex align-items-center justify-content-center gap-2"
              :class="{ active: activeChannel === 'sms' }"
              :aria-selected="activeChannel === 'sms' ? 'true' : 'false'"
              @click="selectChannel('sms')"
            >
              <i class="pi pi-mobile" aria-hidden="true"></i>
              <span>Text / SMS Providers</span>
            </button>
          </li>
        </ul>

        <!-- EMAIL TAB -->
        <div v-if="activeChannel === 'email'" class="d-flex flex-column gap-4">
          <!-- Email Master Switch & Shared Guardrails -->
          <div class="p-3.5 rounded-3 border bg-body-tertiary d-flex flex-column gap-3">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div>
                <h6 class="fw-bold mb-0">Active Email Provider &amp; Shared Settings</h6>
                <small class="text-secondary">Applies immediately to all API v2 transactional, contract PDF, and admin popup emails.</small>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span class="small fw-semibold">{{ draft.email.enabled ? 'Enabled' : 'Disabled' }}</span>
                <ToggleSwitch v-model="draft.email.enabled" aria-label="Enable Email sending" />
              </div>
            </div>

            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">Active Email Provider</label>
                <Select
                  v-model="draft.email.provider"
                  :options="emailProviderOptions"
                  optionLabel="label"
                  optionValue="value"
                  class="w-100"
                />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">Default From Email</label>
                <InputText v-model="draft.email.fromEmail" class="w-100 p-inputtext-sm" placeholder="contactus@switchfiber.ph" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">From Display Name</label>
                <InputText v-model="draft.email.fromName" class="w-100 p-inputtext-sm" placeholder="SwitchFiber Support" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Reply-To Email</label>
                <InputText v-model="draft.email.replyToEmail" class="w-100 p-inputtext-sm" placeholder="contactus@switchfiber.ph" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Request Timeout in Seconds</label>
                <InputText v-model.number="draft.email.timeoutSeconds" type="number" min="5" max="120" class="w-100 p-inputtext-sm" />
              </div>
            </div>

            <div class="pt-2 border-top">
              <div class="small fw-semibold text-body mb-2">Environment Guardrails &amp; Security</div>
              <div class="row g-3">
                <div class="col-md-4">
                  <label class="form-label small fw-semibold mb-1">Subject Prefix</label>
                  <InputText v-model="draft.email.subjectPrefix" class="w-100 p-inputtext-sm" placeholder="[STAGING] " />
                </div>
                <div class="col-md-8">
                  <label class="form-label small fw-semibold mb-1">Allowed Recipients (comma-separated allowlist)</label>
                  <InputText v-model="draft.email.allowedRecipients" class="w-100 p-inputtext-sm" placeholder="admin@switchfiber.ph, test@gmail.com" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Redirect All Outgoing Emails To</label>
                  <InputText v-model="draft.email.redirectAllTo" class="w-100 p-inputtext-sm" placeholder="Leave blank for direct send" />
                </div>
                <div class="col-md-6 d-flex flex-column justify-content-end gap-2">
                  <div class="d-flex align-items-center justify-content-between p-2 rounded-2 bg-body border">
                    <div>
                      <div class="small fw-semibold">Allow Manual Popup Recipients</div>
                      <div class="text-secondary" style="font-size: 0.72rem;">Allows comma-separated test addresses in the Send Email popup only.</div>
                    </div>
                    <ToggleSwitch v-model="draft.email.allowManualRecipientOverride" aria-label="Allow manual popup recipients" />
                  </div>
                </div>
                <div class="col-md-6">
                  <div class="d-flex align-items-center justify-content-between p-2 rounded-2 bg-body border">
                    <div>
                      <div class="small fw-semibold">Require Active Admin Actor</div>
                      <div class="text-secondary" style="font-size: 0.72rem;">Verify active user on manual email send endpoints.</div>
                    </div>
                    <ToggleSwitch v-model="draft.email.requireActiveActor" aria-label="Require active actor for email" />
                  </div>
                </div>
              </div>
            </div>

            <div class="small text-secondary d-flex align-items-start gap-2 pt-1">
              <i class="pi pi-info-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
              <span>Note: These settings apply to Job Order emails (auto-send on Completed/Activated and Email &amp; Contract popup) and the Subscriber email popup. Service Order emails (v2), legacy API v1 emails, and host email services still read the server file configuration.</span>
            </div>
          </div>

          <!-- Email Provider Card: Gmail / SMTP -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.email.provider === 'Smtp' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-google text-danger" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">Gmail / SMTP</h6>
                <span v-if="draft.email.provider === 'Smtp'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('EMAIL', 'Smtp').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('EMAIL', 'Smtp').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('EMAIL', 'Smtp').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('EMAIL', 'Smtp').badgeClass">
                  {{ providerSourceMeta('EMAIL', 'Smtp').label }}
                </span>
              </div>
              <Button
                type="button"
                label="Test Connection"
                icon="pi pi-bolt"
                size="small"
                outlined
                :loading="isTesting('EMAIL', 'Smtp')"
                @click="handleTestConnection('EMAIL', 'Smtp')"
              />
            </div>

            <div v-if="providerSummary('EMAIL', 'Smtp')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5">
              Missing: {{ providerSummary('EMAIL', 'Smtp').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('EMAIL', 'Smtp')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('EMAIL', 'Smtp')">
              {{ providerHealthMessage('EMAIL', 'Smtp') }}
            </div>

            <div class="row g-3">
              <div class="col-md-5">
                <label class="form-label small fw-semibold mb-1">SMTP Host</label>
                <InputText v-model="draft.email.smtp.host" class="w-100 p-inputtext-sm" placeholder="smtp.gmail.com" />
              </div>
              <div class="col-md-3">
                <label class="form-label small fw-semibold mb-1">Port</label>
                <InputText v-model.number="draft.email.smtp.port" type="number" min="1" max="65535" class="w-100 p-inputtext-sm" placeholder="587" />
              </div>
              <div class="col-md-4 d-flex align-items-end">
                <div class="d-flex align-items-center justify-content-between w-100 p-2 rounded-2 bg-body-tertiary border">
                  <span class="small fw-semibold">Use SSL / STARTTLS</span>
                  <ToggleSwitch v-model="draft.email.smtp.useSsl" aria-label="SMTP Use SSL" />
                </div>
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">SMTP Username</label>
                <InputText v-model="draft.email.smtp.username" class="w-100 p-inputtext-sm" placeholder="contactus@switchfiber.ph" />
              </div>
              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">Gmail App Password</label>
                  <button
                    v-if="state.email.smtp.password.hasValue || draft.email.smtp.password.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.email.smtp.password)"
                  >
                    {{ draft.email.smtp.password.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.email.smtp.password.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.email.smtp.password, draft.email.smtp.password, 'Enter 16-char Gmail App Password')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.email.smtp.password.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.email.smtp.password, draft.email.smtp.password) }}
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <InputText
                v-model="testEmailRecipients.Smtp"
                type="email"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 320px;"
                placeholder="admin@switchfiber.ph"
              />
              <Button
                type="button"
                label="Send Test Email"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('EMAIL', 'Smtp')"
                @click="handleSendTest('EMAIL', 'Smtp')"
              />
              <small v-if="diff.isDirty" class="text-secondary">Save changes first for Send Test to use edited fields.</small>
            </div>
          </div>

          <!-- Email Provider Card: Azure Email -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.email.provider === 'AzureEmail' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-cloud text-primary" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">Azure Communication Services Email</h6>
                <span v-if="draft.email.provider === 'AzureEmail'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('EMAIL', 'AzureEmail').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('EMAIL', 'AzureEmail').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('EMAIL', 'AzureEmail').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('EMAIL', 'AzureEmail').badgeClass">
                  {{ providerSourceMeta('EMAIL', 'AzureEmail').label }}
                </span>
              </div>
              <Button
                type="button"
                label="Test Connection"
                icon="pi pi-bolt"
                size="small"
                outlined
                :loading="isTesting('EMAIL', 'AzureEmail')"
                @click="handleTestConnection('EMAIL', 'AzureEmail')"
              />
            </div>

            <div v-if="providerSummary('EMAIL', 'AzureEmail')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5">
              Missing: {{ providerSummary('EMAIL', 'AzureEmail').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('EMAIL', 'AzureEmail')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('EMAIL', 'AzureEmail')">
              {{ providerHealthMessage('EMAIL', 'AzureEmail') }}
            </div>

            <div class="row g-3">
              <div class="col-md-7">
                <label class="form-label small fw-semibold mb-1">Verified Sender Address</label>
                <InputText
                  v-model="draft.email.azure.senderAddress"
                  class="w-100 p-inputtext-sm"
                  placeholder="DoNotReply@your-domain.azurecomm.net or contactus@switchfiber.ph"
                />
              </div>
              <div class="col-md-5 d-flex align-items-end">
                <div class="d-flex align-items-center justify-content-between w-100 p-2 rounded-2 bg-body-tertiary border">
                  <span class="small fw-semibold">Wait for Delivery Status</span>
                  <ToggleSwitch v-model="draft.email.azure.waitForCompletion" aria-label="Azure Email Wait for Completion" />
                </div>
              </div>
              <div class="col-12">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">ACS Connection String</label>
                  <button
                    v-if="state.email.azure.connectionString.hasValue || draft.email.azure.connectionString.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.email.azure.connectionString)"
                  >
                    {{ draft.email.azure.connectionString.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.email.azure.connectionString.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.email.azure.connectionString, draft.email.azure.connectionString, 'endpoint=https://...;accesskey=...')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.email.azure.connectionString.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.email.azure.connectionString, draft.email.azure.connectionString) }}
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <InputText
                v-model="testEmailRecipients.AzureEmail"
                type="email"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 320px;"
                placeholder="admin@switchfiber.ph"
              />
              <Button
                type="button"
                label="Send Test Email"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('EMAIL', 'AzureEmail')"
                @click="handleSendTest('EMAIL', 'AzureEmail')"
              />
              <small v-if="diff.isDirty" class="text-secondary">Save changes first for Send Test to use edited fields.</small>
            </div>
          </div>

          <!-- Email Provider Card: Resend -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.email.provider === 'Resend' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-send text-info-emphasis" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">Resend API</h6>
                <span v-if="draft.email.provider === 'Resend'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('EMAIL', 'Resend').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('EMAIL', 'Resend').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('EMAIL', 'Resend').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('EMAIL', 'Resend').badgeClass">
                  {{ providerSourceMeta('EMAIL', 'Resend').label }}
                </span>
              </div>
              <Button
                type="button"
                label="Test Connection"
                icon="pi pi-bolt"
                size="small"
                outlined
                :loading="isTesting('EMAIL', 'Resend')"
                @click="handleTestConnection('EMAIL', 'Resend')"
              />
            </div>

            <div v-if="providerSummary('EMAIL', 'Resend')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5">
              Missing: {{ providerSummary('EMAIL', 'Resend').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('EMAIL', 'Resend')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('EMAIL', 'Resend')">
              {{ providerHealthMessage('EMAIL', 'Resend') }}
            </div>

            <div class="row g-3">
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">Base URL</label>
                <InputText v-model="draft.email.resend.baseUrl" class="w-100 p-inputtext-sm" placeholder="https://api.resend.com" />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">From Email Override</label>
                <InputText v-model="draft.email.resend.fromEmail" class="w-100 p-inputtext-sm" placeholder="noreply@switchfiber.ph" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">From Name Override</label>
                <InputText v-model="draft.email.resend.fromName" class="w-100 p-inputtext-sm" placeholder="SwitchFiber Support" />
              </div>
              <div class="col-md-2">
                <label class="form-label small fw-semibold mb-1">Timeout</label>
                <InputText v-model.number="draft.email.resend.timeoutSeconds" type="number" min="2" max="60" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">Resend API Key</label>
                  <button
                    v-if="state.email.resend.apiKey.hasValue || draft.email.resend.apiKey.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.email.resend.apiKey)"
                  >
                    {{ draft.email.resend.apiKey.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.email.resend.apiKey.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.email.resend.apiKey, draft.email.resend.apiKey, 're_...')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.email.resend.apiKey.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.email.resend.apiKey, draft.email.resend.apiKey) }}
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <InputText
                v-model="testEmailRecipients.Resend"
                type="email"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 320px;"
                placeholder="admin@switchfiber.ph"
              />
              <Button
                type="button"
                label="Send Test Email"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('EMAIL', 'Resend')"
                @click="handleSendTest('EMAIL', 'Resend')"
              />
              <small v-if="diff.isDirty" class="text-secondary">Save changes first for Send Test to use edited fields.</small>
            </div>
          </div>
        </div>

        <!-- SMS TAB -->
        <div v-else class="d-flex flex-column gap-4">
          <!-- SMS Master Switch, Limits & Security -->
          <div class="p-3.5 rounded-3 border bg-body-tertiary d-flex flex-column gap-3">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div>
                <h6 class="fw-bold mb-0">Active SMS Provider &amp; Rate Limits</h6>
                <small class="text-secondary">Controls live carrier routing, Dry-Run safety, and anti-spam limits across API v2.</small>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-3">
                <div class="d-flex align-items-center gap-2">
                  <span class="small fw-semibold">Dry-Run</span>
                  <ToggleSwitch v-model="draft.sms.dryRun" aria-label="SMS Dry-Run mode" />
                </div>
                <div class="d-flex align-items-center gap-2">
                  <span class="small fw-semibold">{{ draft.sms.enabled ? 'Enabled' : 'Disabled' }}</span>
                  <ToggleSwitch v-model="draft.sms.enabled" aria-label="Enable SMS sending" />
                </div>
              </div>
            </div>

            <div
              class="alert py-2 px-3 mb-0 small d-flex align-items-start gap-2"
              :class="smsModeBannerClass"
              role="status"
            >
              <i class="pi mt-0.5 flex-shrink-0" :class="smsModeBannerIcon" aria-hidden="true"></i>
              <span>{{ smsModeBannerText }}</span>
            </div>

            <div class="row g-3">
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Active SMS Provider</label>
                <Select
                  v-model="draft.sms.provider"
                  :options="smsProviderOptions"
                  optionLabel="label"
                  optionValue="value"
                  class="w-100"
                />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Default Sender Name</label>
                <InputText v-model="draft.sms.senderName" class="w-100 p-inputtext-sm" placeholder="SwitchFiber" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Message Prefix</label>
                <InputText v-model="draft.sms.messagePrefix" class="w-100 p-inputtext-sm" placeholder="[STAGING] " />
              </div>
              <div class="col-md-6">
                <label class="form-label small fw-semibold mb-1">Redirect All SMS To (PH mobile)</label>
                <InputText v-model="draft.sms.redirectAllTo" class="w-100 p-inputtext-sm" placeholder="Leave blank for normal delivery" />
              </div>
              <div class="col-md-6 d-flex align-items-end">
                <div class="d-flex align-items-center justify-content-between w-100 p-2 rounded-2 bg-body border">
                  <div>
                    <div class="small fw-semibold">Require Active Admin Actor</div>
                    <div class="text-secondary" style="font-size: 0.72rem;">Verify active user on SMS writes.</div>
                  </div>
                  <ToggleSwitch v-model="draft.sms.requireActiveActor" aria-label="Require active actor for SMS" />
                </div>
              </div>

              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Timeout s</label>
                <InputText v-model.number="draft.sms.timeoutSeconds" type="number" min="5" max="60" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Max Length</label>
                <InputText v-model.number="draft.sms.maxMessageLength" type="number" min="160" max="1600" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Cooldown s</label>
                <InputText v-model.number="draft.sms.duplicateCooldownSeconds" type="number" min="0" max="86400" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Hourly / Num</label>
                <InputText v-model.number="draft.sms.perRecipientHourlyLimit" type="number" min="0" max="1000" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Daily Limit</label>
                <InputText v-model.number="draft.sms.dailyGlobalLimit" type="number" min="0" max="100000" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-6 col-md-4 col-lg-2">
                <label class="form-label small fw-semibold mb-1">Balance TTL s</label>
                <InputText v-model.number="draft.sms.balanceCacheSeconds" type="number" min="30" max="3600" class="w-100 p-inputtext-sm" />
              </div>

              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">Internal Proxy API Key</label>
                  <button
                    v-if="state.sms.internalApiKey.hasValue || draft.sms.internalApiKey.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.internalApiKey)"
                  >
                    {{ draft.sms.internalApiKey.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.sms.internalApiKey.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.sms.internalApiKey, draft.sms.internalApiKey, 'Optional X-Sms-Api-Key')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.internalApiKey.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.internalApiKey, draft.sms.internalApiKey) }}
                </div>
              </div>

              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">M360 DLR Webhook Secret</label>
                  <button
                    v-if="state.sms.m360WebhookSecret.hasValue || draft.sms.m360WebhookSecret.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.m360WebhookSecret)"
                  >
                    {{ draft.sms.m360WebhookSecret.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.sms.m360WebhookSecret.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.sms.m360WebhookSecret, draft.sms.m360WebhookSecret, 'Optional X-Webhook-Secret')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.m360WebhookSecret.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.m360WebhookSecret, draft.sms.m360WebhookSecret) }}
                </div>
              </div>
            </div>
          </div>

          <!-- SMS Provider Card: iTexMo -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.sms.provider === 'Itexmo' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-bolt text-primary" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">iTexMo SMS</h6>
                <span v-if="draft.sms.provider === 'Itexmo'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('SMS', 'Itexmo').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('SMS', 'Itexmo').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('SMS', 'Itexmo').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('SMS', 'Itexmo').badgeClass">
                  {{ providerSourceMeta('SMS', 'Itexmo').label }}
                </span>
              </div>
              <div class="d-flex flex-wrap align-items-center gap-2">
                <Button
                  v-if="draft.sms.provider !== 'Itexmo' || !draft.sms.enabled"
                  type="button"
                  label="Use & Enable iTexMo"
                  icon="pi pi-check-circle"
                  size="small"
                  severity="success"
                  outlined
                  @click="handleQuickSelectItexmo"
                />
                <Button
                  type="button"
                  label="Test Connection"
                  icon="pi pi-bolt"
                  size="small"
                  outlined
                  :loading="isTesting('SMS', 'Itexmo')"
                  @click="handleTestConnection('SMS', 'Itexmo')"
                />
              </div>
            </div>

            <div v-if="providerSummary('SMS', 'Itexmo')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5" role="status">
              Missing: {{ providerSummary('SMS', 'Itexmo').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('SMS', 'Itexmo')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('SMS', 'Itexmo')" role="status">
              {{ providerHealthMessage('SMS', 'Itexmo') }}
            </div>

            <div class="row g-3">
              <div class="col-md-6">
                <label :for="itexmoEmailId" class="form-label small fw-semibold mb-1">
                  iTexMo Account Email <span class="text-danger" aria-hidden="true">*</span>
                </label>
                <InputText
                  :id="itexmoEmailId"
                  v-model="draft.sms.itexmo.email"
                  name="itexmo_email"
                  type="email"
                  autocomplete="username"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  class="w-100 p-inputtext-sm"
                  placeholder="account@switchfiber.ph"
                />
              </div>

              <div class="col-md-6">
                <label :for="itexmoSenderId" class="form-label small fw-semibold mb-1">
                  Sender ID / AlphaMask (Optional)
                </label>
                <InputText
                  :id="itexmoSenderId"
                  v-model="draft.sms.itexmo.senderId"
                  name="itexmo_sender_id"
                  maxlength="11"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  :aria-describedby="itexmoSenderHintId"
                  class="w-100 p-inputtext-sm"
                  placeholder="Leave blank unless approved"
                />
                <div :id="itexmoSenderHintId" class="text-secondary mt-1" style="font-size: 0.72rem;">
                  Optional (max 11 chars). Leave blank unless your custom Sender ID is approved in iTexMo.
                </div>
              </div>

              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label :for="itexmoPasswordId" class="form-label small fw-semibold mb-0">
                    iTexMo Account Password <span class="text-danger" aria-hidden="true">*</span>
                  </label>
                  <button
                    v-if="state.sms.itexmo.password.hasValue || draft.sms.itexmo.password.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.itexmo.password)"
                  >
                    {{ draft.sms.itexmo.password.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  :inputId="itexmoPasswordId"
                  v-model="draft.sms.itexmo.password.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :aria-describedby="itexmoPasswordHintId"
                  :placeholder="secretInputPlaceholder(state.sms.itexmo.password, draft.sms.itexmo.password, 'Enter iTexMo account password')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.itexmo.password.clear"
                />
                <div :id="itexmoPasswordHintId" class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.itexmo.password, draft.sms.itexmo.password) }}
                </div>
              </div>

              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label :for="itexmoApiCodeId" class="form-label small fw-semibold mb-0">
                    iTexMo API Code <span class="text-danger" aria-hidden="true">*</span>
                  </label>
                  <button
                    v-if="state.sms.itexmo.apiCode.hasValue || draft.sms.itexmo.apiCode.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.itexmo.apiCode)"
                  >
                    {{ draft.sms.itexmo.apiCode.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  :inputId="itexmoApiCodeId"
                  v-model="draft.sms.itexmo.apiCode.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :aria-describedby="itexmoApiCodeHintId"
                  :placeholder="secretInputPlaceholder(state.sms.itexmo.apiCode, draft.sms.itexmo.apiCode, 'PR-XXXXX123456_ABCDE or ST-...')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.itexmo.apiCode.clear"
                />
                <div :id="itexmoApiCodeHintId" class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.itexmo.apiCode, draft.sms.itexmo.apiCode) }}
                </div>
              </div>

              <div class="col-12">
                <label :for="itexmoBaseUrlId" class="form-label small fw-semibold mb-1">
                  API Base URL
                </label>
                <InputText
                  :id="itexmoBaseUrlId"
                  v-model="draft.sms.itexmo.baseUrl"
                  name="itexmo_base_url"
                  type="url"
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  :aria-describedby="itexmoBaseUrlHintId"
                  class="w-100 p-inputtext-sm"
                  placeholder="https://api.itexmo.com/api"
                />
                <div :id="itexmoBaseUrlHintId" class="text-secondary mt-1" style="font-size: 0.72rem;">
                  Calls <code>/broadcast</code> for sending and <code>/query</code> for connection &amp; balance checks.
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <label :for="itexmoTestRecipientId" class="visually-hidden">Test recipient mobile number for iTexMo</label>
              <InputText
                :id="itexmoTestRecipientId"
                v-model="testSmsRecipients.Itexmo"
                type="tel"
                inputmode="tel"
                autocomplete="tel"
                :aria-describedby="itexmoTestHintId"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 240px;"
                placeholder="09171234567"
              />
              <Button
                type="button"
                label="Send Test SMS"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('SMS', 'Itexmo')"
                @click="handleSendTest('SMS', 'Itexmo')"
              />
              <small :id="itexmoTestHintId" class="text-secondary">
                <template v-if="state.sms.dryRun">Dry-Run is ON: Send Test logs locally without sending to iTexMo. Turn Dry-Run OFF above and save to test live delivery.</template>
                <template v-else-if="diff.isDirty">Save changes first for Send Test to use edited fields.</template>
              </small>
            </div>
          </div>

          <!-- SMS Provider Card: Semaphore -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.sms.provider === 'Semaphore' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-comments text-success" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">Semaphore SMS</h6>
                <span v-if="draft.sms.provider === 'Semaphore'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('SMS', 'Semaphore').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('SMS', 'Semaphore').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('SMS', 'Semaphore').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('SMS', 'Semaphore').badgeClass">
                  {{ providerSourceMeta('SMS', 'Semaphore').label }}
                </span>
              </div>
              <Button
                type="button"
                label="Test Connection"
                icon="pi pi-bolt"
                size="small"
                outlined
                :loading="isTesting('SMS', 'Semaphore')"
                @click="handleTestConnection('SMS', 'Semaphore')"
              />
            </div>

            <div v-if="providerSummary('SMS', 'Semaphore')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5">
              Missing: {{ providerSummary('SMS', 'Semaphore').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('SMS', 'Semaphore')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('SMS', 'Semaphore')">
              {{ providerHealthMessage('SMS', 'Semaphore') }}
            </div>

            <div class="row g-3">
              <div class="col-md-5">
                <label class="form-label small fw-semibold mb-1">Base URL</label>
                <InputText v-model="draft.sms.semaphore.baseUrl" class="w-100 p-inputtext-sm" placeholder="https://api.semaphore.co/api/v4" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Sender Name Override</label>
                <InputText v-model="draft.sms.semaphore.senderName" class="w-100 p-inputtext-sm" placeholder="SwitchFiber" />
              </div>
              <div class="col-md-3 d-flex align-items-end">
                <div class="d-flex align-items-center justify-content-between w-100 p-2 rounded-2 bg-body-tertiary border">
                  <span class="small fw-semibold">Priority Route</span>
                  <ToggleSwitch v-model="draft.sms.semaphore.usePriorityEndpoint" aria-label="Semaphore priority endpoint" />
                </div>
              </div>
              <div class="col-12">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">Semaphore API Key</label>
                  <button
                    v-if="state.sms.semaphore.apiKey.hasValue || draft.sms.semaphore.apiKey.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.semaphore.apiKey)"
                  >
                    {{ draft.sms.semaphore.apiKey.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.sms.semaphore.apiKey.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.sms.semaphore.apiKey, draft.sms.semaphore.apiKey, 'Enter Semaphore API key')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.semaphore.apiKey.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.semaphore.apiKey, draft.sms.semaphore.apiKey) }}
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <InputText
                v-model="testSmsRecipients.Semaphore"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 240px;"
                placeholder="09171234567"
              />
              <Button
                type="button"
                label="Send Test SMS"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('SMS', 'Semaphore')"
                @click="handleSendTest('SMS', 'Semaphore')"
              />
              <small v-if="diff.isDirty" class="text-secondary">Save changes first for Send Test to use edited fields.</small>
            </div>
          </div>

          <!-- SMS Provider Card: M360 -->
          <div class="p-3.5 rounded-3 border bg-body d-flex flex-column gap-3" :class="{ 'border-primary': draft.sms.provider === 'M360' }">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 border-bottom">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <i class="pi pi-globe text-info-emphasis" aria-hidden="true"></i>
                <h6 class="fw-bold mb-0">M360 Enterprise SMS</h6>
                <span v-if="draft.sms.provider === 'M360'" class="badge rounded-pill bg-primary text-white">Selected</span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerStatusMeta('SMS', 'M360').badgeClass">
                  <i class="pi me-1" :class="providerStatusMeta('SMS', 'M360').icon" aria-hidden="true"></i>
                  {{ providerStatusMeta('SMS', 'M360').label }}
                </span>
                <span class="badge rounded-pill px-2 py-0.5" :class="providerSourceMeta('SMS', 'M360').badgeClass">
                  {{ providerSourceMeta('SMS', 'M360').label }}
                </span>
              </div>
              <Button
                type="button"
                label="Test Connection"
                icon="pi pi-bolt"
                size="small"
                outlined
                :loading="isTesting('SMS', 'M360')"
                @click="handleTestConnection('SMS', 'M360')"
              />
            </div>

            <div v-if="providerSummary('SMS', 'M360')?.missingFields?.length" class="small text-warning-emphasis bg-warning bg-opacity-10 rounded-2 px-2.5 py-1.5">
              Missing: {{ providerSummary('SMS', 'M360').missingFields.join(', ') }}
            </div>

            <div v-if="providerHealthMessage('SMS', 'M360')" class="small rounded-2 px-2.5 py-1.5 border" :class="providerHealthAlertClass('SMS', 'M360')">
              {{ providerHealthMessage('SMS', 'M360') }}
            </div>

            <div class="row g-3">
              <div class="col-md-5">
                <label class="form-label small fw-semibold mb-1">Base URL</label>
                <InputText v-model="draft.sms.m360.baseUrl" class="w-100 p-inputtext-sm" placeholder="https://api.m360.com.ph/v3/api" />
              </div>
              <div class="col-md-4">
                <label class="form-label small fw-semibold mb-1">Shortcode Mask</label>
                <InputText v-model="draft.sms.m360.shortcodeMask" class="w-100 p-inputtext-sm" placeholder="SwitchFiber" />
              </div>
              <div class="col-md-3 d-flex align-items-end">
                <div class="d-flex align-items-center justify-content-between w-100 p-2 rounded-2 bg-body-tertiary border">
                  <span class="small fw-semibold">International</span>
                  <ToggleSwitch v-model="draft.sms.m360.isIntl" aria-label="M360 international mode" />
                </div>
              </div>
              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">M360 App Key</label>
                  <button
                    v-if="state.sms.m360.appKey.hasValue || draft.sms.m360.appKey.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.m360.appKey)"
                  >
                    {{ draft.sms.m360.appKey.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.sms.m360.appKey.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.sms.m360.appKey, draft.sms.m360.appKey, 'Enter M360 App Key')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.m360.appKey.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.m360.appKey, draft.sms.m360.appKey) }}
                </div>
              </div>
              <div class="col-md-6">
                <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                  <label class="form-label small fw-semibold mb-0">M360 App Secret</label>
                  <button
                    v-if="state.sms.m360.appSecret.hasValue || draft.sms.m360.appSecret.clear"
                    type="button"
                    class="btn btn-link btn-sm p-0 text-decoration-none"
                    @click="toggleClearSecret(draft.sms.m360.appSecret)"
                  >
                    {{ draft.sms.m360.appSecret.clear ? 'Keep Existing' : 'Clear Secret' }}
                  </button>
                </div>
                <Password
                  v-model="draft.sms.m360.appSecret.value"
                  :feedback="false"
                  toggleMask
                  autocomplete="new-password"
                  :placeholder="secretInputPlaceholder(state.sms.m360.appSecret, draft.sms.m360.appSecret, 'Enter M360 App Secret')"
                  class="w-100"
                  inputClass="w-100 p-inputtext-sm"
                  :disabled="draft.sms.m360.appSecret.clear"
                />
                <div class="text-secondary mt-1" style="font-size: 0.72rem;">
                  {{ secretHintFooter(state.sms.m360.appSecret, draft.sms.m360.appSecret) }}
                </div>
              </div>
            </div>

            <div class="pt-2 border-top d-flex flex-wrap align-items-center gap-2">
              <InputText
                v-model="testSmsRecipients.M360"
                class="p-inputtext-sm flex-grow-1"
                style="max-width: 240px;"
                placeholder="09171234567"
              />
              <Button
                type="button"
                label="Send Test SMS"
                icon="pi pi-send"
                severity="secondary"
                size="small"
                outlined
                :loading="isSendingTest('SMS', 'M360')"
                @click="handleSendTest('SMS', 'M360')"
              />
              <small v-if="diff.isDirty" class="text-secondary">Save changes first for Send Test to use edited fields.</small>
            </div>
          </div>
        </div>
      </div>

      <!-- Sticky Unsaved Changes Bar -->
      <div
        v-if="diff.isDirty"
        class="card shadow border-primary border-opacity-50 rounded-4 p-3 bg-body position-sticky bottom-0"
        style="z-index: 10;"
      >
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div class="min-w-0">
            <div class="fw-bold small text-body">
              {{ unsavedCountLabel }}
            </div>
            <div class="text-secondary text-truncate" style="font-size: 0.76rem; max-width: 520px;">
              {{ diff.changedSummary.join(', ') }}
            </div>
          </div>
          <div class="d-flex align-items-center gap-2 flex-shrink-0">
            <Button
              type="button"
              label="Discard"
              severity="secondary"
              outlined
              size="small"
              :disabled="saving"
              @click="discardChanges"
            />
            <Button
              type="button"
              :label="saveButtonLabel"
              icon="pi pi-check"
              size="small"
              :loading="saving"
              :disabled="!state.schemaReady || !state.encryptionReady"
              @click="requestSave"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- Save Confirmation Dialog -->
    <Dialog
      v-model:visible="showSaveConfirm"
      modal
      header="Confirm Integration Switch / Save"
      :style="{ width: '92vw', maxWidth: '480px' }"
    >
      <div class="d-flex flex-column gap-3 py-1">
        <div class="small text-body">
          You are about to apply high-impact changes on <strong>{{ environmentLabel }}</strong>:
        </div>
        <ul class="small mb-0 ps-3 d-flex flex-column gap-1">
          <li v-for="(reason, idx) in diff.confirmationReasons" :key="idx">
            {{ reason }}
          </li>
        </ul>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button type="button" label="Cancel" severity="secondary" outlined size="small" @click="showSaveConfirm = false" />
          <Button type="button" label="Confirm & Save" icon="pi pi-check" size="small" :loading="saving" @click="executeSave" />
        </div>
      </div>
    </Dialog>

    <!-- Import Confirmation Dialog -->
    <Dialog
      v-model:visible="showImportConfirm"
      modal
      header="Import Settings from Server Config"
      :style="{ width: '92vw', maxWidth: '480px' }"
    >
      <div class="d-flex flex-column gap-3 py-1">
        <div class="small text-body">
          Copy non-empty Email and SMS values from server <code>appsettings.{{ state?.environmentName }}.json</code> into encrypted database tables for <strong>{{ state?.environmentName }}</strong>.
        </div>
        <div class="form-check mb-0">
          <input id="import-overwrite-chk" v-model="importOverwriteExisting" type="checkbox" class="form-check-input" />
          <label for="import-overwrite-chk" class="form-check-label small">
            Overwrite keys already saved in the database
          </label>
        </div>
        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button type="button" label="Cancel" severity="secondary" outlined size="small" @click="showImportConfirm = false" />
          <Button type="button" label="Import Now" icon="pi pi-download" size="small" :loading="importing" @click="executeImport" />
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, useId, watch } from 'vue'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Password from 'primevue/password'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { useAuthStore } from '../stores/auth'
import {
  SettingsService,
  clearSettingsToken,
  getSettingsToken,
  setSettingsToken
} from '../services/settings'
import { unwrapApiPayload, formatEmailProviderLabel } from '../utils/emailHelpers'
import {
  applyItexmoQuickActivation,
  buildCommunicationDraft,
  buildProviderDraftTestOverrides,
  computeCommunicationDiff,
  formatSessionCountdown,
  formatSmsProviderLabel,
  getIntegrationSourceMeta,
  getIntegrationStatusMeta
} from '../utils/integrationSettingsHelpers'

const props = defineProps({
  initialChannel: {
    type: String,
    default: 'email'
  }
})

const emit = defineEmits(['update:channel'])

const authStore = useAuthStore()
const toast = useToast()

const unlockIdInputId = useId()
const unlockPwdInputId = useId()
const itexmoEmailId = useId()
const itexmoPasswordId = useId()
const itexmoPasswordHintId = useId()
const itexmoApiCodeId = useId()
const itexmoApiCodeHintId = useId()
const itexmoSenderId = useId()
const itexmoSenderHintId = useId()
const itexmoBaseUrlId = useId()
const itexmoBaseUrlHintId = useId()
const itexmoTestRecipientId = useId()
const itexmoTestHintId = useId()

const isUnlocked = ref(false)
const unlocking = ref(false)
const locking = ref(false)
const loadingState = ref(false)
const saving = ref(false)
const importing = ref(false)

const unlockIdentifier = ref(authStore.user?.email || authStore.user?.username || '')
const unlockPassword = ref('')
const unlockError = ref('')
const panelError = ref('')

const state = ref(null)
const draft = ref(null)
const activeChannel = ref(props.initialChannel === 'sms' ? 'sms' : 'email')
const nowMs = ref(Date.now())
let countdownTimer = null

watch(
  () => props.initialChannel,
  (nextChannel) => {
    activeChannel.value = nextChannel === 'sms' ? 'sms' : 'email'
  }
)

const selectChannel = (channel) => {
  const normalized = channel === 'sms' ? 'sms' : 'email'
  activeChannel.value = normalized
  emit('update:channel', normalized)
}

const showSaveConfirm = ref(false)
const showImportConfirm = ref(false)
const importOverwriteExisting = ref(false)

const testingKey = ref('')
const sendingTestKey = ref('')
const inlineTests = reactive({})

const testEmailRecipients = reactive({
  Smtp: authStore.user?.email || '',
  AzureEmail: authStore.user?.email || '',
  Resend: authStore.user?.email || ''
})

const testSmsRecipients = reactive({
  Itexmo: '',
  Semaphore: '',
  M360: ''
})

const emailProviderOptions = [
  { label: 'Gmail / SMTP', value: 'Smtp' },
  { label: 'Azure Communication Services Email', value: 'AzureEmail' },
  { label: 'Resend API', value: 'Resend' }
]

const smsProviderOptions = [
  { label: 'iTexMo SMS (Philippines)', value: 'Itexmo' },
  { label: 'Semaphore SMS', value: 'Semaphore' },
  { label: 'M360 Enterprise SMS', value: 'M360' },
  { label: 'Dry-Run (Safe Logging Only)', value: 'DryRun' }
]

const unlockDisabled = computed(() =>
  unlocking.value || !unlockIdentifier.value.trim() || !unlockPassword.value
)

const unlockButtonLabel = computed(() =>
  unlocking.value ? 'Verifying...' : 'Unlock Integrations'
)

const environmentLabel = computed(() =>
  String(state.value?.environmentName || 'Staging').toUpperCase()
)

const environmentBadgeClass = computed(() =>
  environmentLabel.value === 'PRODUCTION'
    ? 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25'
    : 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
)

const actorSummaryLabel = computed(() => {
  const actor = state.value?.actor
  if (!actor) return 'Admin'
  const role = actor.roleCode || actor.roleName || ''
  return role ? `${actor.name} [${role}]` : actor.name
})

const sessionCountdown = computed(() =>
  formatSessionCountdown(state.value?.sessionExpiresAtUtc, nowMs.value)
)

const diff = computed(() =>
  computeCommunicationDiff(state.value, draft.value)
)

const unsavedCountLabel = computed(() =>
  `${diff.value.changeCount} unsaved change${diff.value.changeCount === 1 ? '' : 's'}`
)

const saveButtonLabel = computed(() =>
  saving.value ? 'Saving...' : 'Save Changes'
)

const providerSummary = (category, provider) => {
  const list = category === 'EMAIL'
    ? state.value?.email?.providers
    : state.value?.sms?.providers
  if (!Array.isArray(list)) return null
  return list.find(p => String(p.provider || '').toLowerCase() === String(provider || '').toLowerCase()) || null
}

const providerStatusMeta = (category, provider) => {
  const summary = providerSummary(category, provider)
  return getIntegrationStatusMeta(summary?.status || 'NOT_CONFIGURED')
}

const providerSourceMeta = (category, provider) => {
  const summary = providerSummary(category, provider)
  return getIntegrationSourceMeta(summary?.source || 'NotConfigured')
}

const activeEmailSummary = computed(() =>
  providerSummary('EMAIL', state.value?.email?.provider)
)

const activeSmsSummary = computed(() =>
  providerSummary('SMS', state.value?.sms?.provider)
)

const activeEmailStatusMeta = computed(() =>
  getIntegrationStatusMeta(activeEmailSummary.value?.status || 'NOT_CONFIGURED')
)

const activeEmailSourceMeta = computed(() =>
  getIntegrationSourceMeta(activeEmailSummary.value?.source || 'NotConfigured')
)

const activeSmsStatusMeta = computed(() =>
  getIntegrationStatusMeta(activeSmsSummary.value?.status || 'NOT_CONFIGURED')
)

const activeSmsSourceMeta = computed(() =>
  getIntegrationSourceMeta(activeSmsSummary.value?.source || 'NotConfigured')
)

const activeEmailSenderDisplay = computed(() => {
  const e = state.value?.email
  if (!e) return 'Not set'
  if (e.provider === 'AzureEmail' && e.azure?.senderAddress) return e.azure.senderAddress
  if (e.provider === 'Resend' && e.resend?.fromEmail) return e.resend.fromEmail
  return e.fromEmail || 'Not set'
})

const activeSmsSenderDisplay = computed(() => {
  const s = state.value?.sms
  if (!s) return 'Not set'
  if (String(s.provider || '').toLowerCase() === 'itexmo') {
    return s.itexmo?.senderId || 'Account Default'
  }
  return s.senderName || 'Not set'
})

const smsModeBannerClass = computed(() => {
  if (!draft.value?.sms?.enabled) {
    return 'alert-secondary border-0 bg-secondary bg-opacity-10 text-body'
  }
  if (draft.value?.sms?.dryRun) {
    return 'alert-info border-0 bg-info bg-opacity-10 text-body'
  }
  return 'alert-success border-0 bg-success bg-opacity-10 text-body'
})

const smsModeBannerIcon = computed(() => {
  if (!draft.value?.sms?.enabled) return 'pi-power-off text-secondary'
  if (draft.value?.sms?.dryRun) return 'pi-info-circle text-info-emphasis'
  return 'pi-check-circle text-success'
})

const smsModeBannerText = computed(() => {
  if (!draft.value?.sms?.enabled) {
    return 'SMS is currently turned off. Switch Enabled ON to activate outbound Text / SMS sending.'
  }
  if (draft.value?.sms?.dryRun) {
    return 'SMS is enabled in Dry-Run safe logging mode. Messages are validated and recorded without calling iTexMo or carrier APIs. Switch Dry-Run OFF above and save to send live carrier texts.'
  }
  return 'Live Carrier Mode is active. Outbound Text / SMS messages will be dispatched through your selected SMS provider and use live credits.'
})

const handleQuickSelectItexmo = () => {
  if (!draft.value) return
  applyItexmoQuickActivation(draft.value, { enableLive: false })
  toast.add({
    severity: 'info',
    summary: 'iTexMo Selected',
    detail: 'iTexMo SMS is staged and Enabled. Enter your Account Email, Password, and API Code, adjust Dry-Run if ready for live texts, then click Save Changes.',
    life: 5500
  })
}

const secretInputPlaceholder = (secretState, secretDraft, defaultHint) => {
  if (secretDraft?.clear) return 'Secret will be cleared on Save'
  if (secretState?.hasValue) {
    return `Leave blank to keep ${secretState.maskedHint || 'existing secret'}`
  }
  return defaultHint
}

const secretHintFooter = (secretState, secretDraft) => {
  if (secretDraft?.clear) return 'Marked for deletion when you click Save Changes.'
  if (secretDraft?.value?.trim()) return 'New value staged — will be encrypted and saved on Save Changes.'
  if (secretState?.hasKeyError) return 'Key decryption error — enter a new value and save.'
  if (secretState?.hasValue) {
    const srcLabel = secretState.source === 'Database' ? 'Encrypted in DB' : 'Server config'
    return `Saved [${srcLabel}]: ${secretState.maskedHint || 'set'}`
  }
  return 'Not configured yet.'
}

const toggleClearSecret = (secretDraft) => {
  if (!secretDraft) return
  secretDraft.clear = !secretDraft.clear
  if (secretDraft.clear) {
    secretDraft.value = ''
  }
}

const isTesting = (category, provider) => testingKey.value === `${category}:${provider}`
const isSendingTest = (category, provider) => sendingTestKey.value === `${category}:${provider}`

const providerHealthMessage = (category, provider) => {
  const key = `${category}:${provider}`
  const inline = inlineTests[key]
  if (inline) {
    const draftNote = inline.persisted === false ? ' [Unsaved draft test]' : ''
    return `${inline.message} (${inline.latencyMs} ms)${draftNote}`
  }
  const check = providerSummary(category, provider)?.lastCheck
  if (!check?.message) return ''
  const ms = check.latencyMs ? ` (${check.latencyMs} ms)` : ''
  return `${check.message}${ms}`
}

const providerHealthAlertClass = (category, provider) => {
  const key = `${category}:${provider}`
  const st = inlineTests[key]?.status || providerSummary(category, provider)?.lastCheck?.status || 'NOT_CONFIGURED'
  if (st === 'WORKING') return 'bg-success bg-opacity-10 border-success border-opacity-25 text-success'
  if (st === 'FAILED' || st === 'KEY_ERROR') return 'bg-danger bg-opacity-10 border-danger border-opacity-25 text-danger'
  return 'bg-body-tertiary border-secondary border-opacity-25 text-secondary'
}

const handleLockedSessionError = (err, fallbackMessage) => {
  if (err?.status === 401) {
    clearSettingsToken()
    isUnlocked.value = false
    state.value = null
    draft.value = null
    unlockError.value = err?.message || 'Settings session expired. Confirm your password to continue.'
    return true
  }
  panelError.value = err?.message || fallbackMessage
  return false
}

const applyLoadedState = (loaded) => {
  state.value = loaded
  draft.value = buildCommunicationDraft(loaded)
  panelError.value = ''
  Object.keys(inlineTests).forEach(k => { delete inlineTests[k] })
}

const stopCountdown = () => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
}

const startCountdown = () => {
  stopCountdown()
  nowMs.value = Date.now()
  countdownTimer = setInterval(() => {
    nowMs.value = Date.now()
    if (isUnlocked.value && formatSessionCountdown(state.value?.sessionExpiresAtUtc, nowMs.value) === 'Expired') {
      clearSettingsToken()
      isUnlocked.value = false
      state.value = null
      draft.value = null
      unlockError.value = 'Settings session expired. Confirm your password to unlock again.'
      stopCountdown()
    }
  }, 1000)
}

const reloadState = async () => {
  loadingState.value = true
  panelError.value = ''
  try {
    const raw = await SettingsService.getCommunications()
    const payload = unwrapApiPayload(raw)
    applyLoadedState(payload)
    isUnlocked.value = true
    startCountdown()
  } catch (err) {
    handleLockedSessionError(err, 'Unable to load integration settings.')
  } finally {
    loadingState.value = false
  }
}

const handleUnlock = async () => {
  unlockError.value = ''
  unlocking.value = true
  try {
    const raw = await SettingsService.unlock(unlockIdentifier.value.trim(), unlockPassword.value)
    const res = unwrapApiPayload(raw)
    if (!res?.token) {
      throw new Error('Server did not return an unlock token.')
    }
    setSettingsToken(res.token)
    unlockPassword.value = ''
    await reloadState()
    toast.add({
      severity: 'success',
      summary: 'Settings Unlocked',
      detail: 'Email & SMS configuration session active for 20 minutes.',
      life: 4000
    })
  } catch (err) {
    clearSettingsToken()
    unlockError.value = err?.message || 'Unable to unlock integration settings.'
  } finally {
    unlocking.value = false
  }
}

const handleLock = async () => {
  locking.value = true
  try {
    if (getSettingsToken()) {
      await SettingsService.lock().catch(() => {})
    }
  } finally {
    clearSettingsToken()
    stopCountdown()
    isUnlocked.value = false
    state.value = null
    draft.value = null
    unlockError.value = ''
    locking.value = false
  }
}

const discardChanges = () => {
  if (!state.value) return
  draft.value = buildCommunicationDraft(state.value)
  panelError.value = ''
}

const requestSave = () => {
  if (!diff.value.isDirty) return
  if (diff.value.requiresConfirmation) {
    showSaveConfirm.value = true
    return
  }
  executeSave()
}

const executeSave = async () => {
  showSaveConfirm.value = false
  if (!diff.value.isDirty) return
  saving.value = true
  panelError.value = ''
  try {
    const raw = await SettingsService.updateCommunications(diff.value.payload)
    const updated = unwrapApiPayload(raw)
    applyLoadedState(updated)
    toast.add({
      severity: 'success',
      summary: 'Integrations Saved',
      detail: 'Updated settings are active immediately with zero server restart.',
      life: 5000
    })
  } catch (err) {
    if (!handleLockedSessionError(err, 'Failed to save integration settings.')) {
      toast.add({
        severity: 'error',
        summary: 'Save Failed',
        detail: panelError.value,
        life: 6000
      })
    }
  } finally {
    saving.value = false
  }
}

const handleTestConnection = async (category, provider) => {
  const key = `${category}:${provider}`
  testingKey.value = key
  panelError.value = ''
  try {
    const { draftSettings, draftSecrets, hasOverrides } = buildProviderDraftTestOverrides(
      state.value,
      draft.value,
      category,
      provider
    )
    const raw = await SettingsService.testProvider({
      category,
      provider,
      draftSettings: hasOverrides ? draftSettings : null,
      draftSecrets: hasOverrides ? draftSecrets : null
    })
    const res = unwrapApiPayload(raw)
    inlineTests[key] = res
    if (res?.persisted) {
      const freshRaw = await SettingsService.getCommunications()
      const freshState = unwrapApiPayload(freshRaw)
      state.value = freshState
    }
    toast.add({
      severity: res?.status === 'WORKING' ? 'success' : 'warn',
      summary: `${provider} Connection Test`,
      detail: res?.message || 'Test completed.',
      life: 5000
    })
  } catch (err) {
    handleLockedSessionError(err, `Connection test failed for ${provider}.`)
  } finally {
    testingKey.value = ''
  }
}

const handleSendTest = async (category, provider) => {
  const recipient = category === 'EMAIL'
    ? String(testEmailRecipients[provider] || '').trim()
    : String(testSmsRecipients[provider] || '').trim()

  if (!recipient) {
    toast.add({
      severity: 'warn',
      summary: 'Recipient Required',
      detail: category === 'EMAIL'
        ? 'Enter a recipient email address to send a test email.'
        : 'Enter a Philippine mobile number (e.g. 09171234567) to send a test SMS.',
      life: 4000
    })
    return
  }

  const key = `${category}:${provider}`
  sendingTestKey.value = key
  panelError.value = ''
  try {
    const raw = await SettingsService.sendTest({
      category,
      provider,
      recipient
    })
    const res = unwrapApiPayload(raw)
    inlineTests[key] = {
      status: res?.sent ? 'WORKING' : 'FAILED',
      message: res?.message || res?.error || 'Test completed.',
      latencyMs: res?.latencyMs || 0,
      persisted: !res?.isDryRun
    }
    if (!res?.isDryRun) {
      const freshRaw = await SettingsService.getCommunications()
      state.value = unwrapApiPayload(freshRaw)
    }
    toast.add({
      severity: res?.sent ? 'success' : 'error',
      summary: res?.sent ? `${provider} Test Sent` : `${provider} Test Failed`,
      detail: res?.message || res?.error || 'Completed.',
      life: 6000
    })
  } catch (err) {
    handleLockedSessionError(err, `Failed to send test message via ${provider}.`)
  } finally {
    sendingTestKey.value = ''
  }
}

const openImportDialog = () => {
  importOverwriteExisting.value = false
  showImportConfirm.value = true
}

const executeImport = async () => {
  showImportConfirm.value = false
  importing.value = true
  panelError.value = ''
  try {
    const raw = await SettingsService.importFromServer(importOverwriteExisting.value)
    const res = unwrapApiPayload(raw)
    if (res?.state) {
      applyLoadedState(res.state)
    }
    toast.add({
      severity: 'success',
      summary: 'Imported Server Config',
      detail: `Imported ${res?.importedSettings ?? 0} settings and ${res?.importedSecrets ?? 0} encrypted secrets.`,
      life: 5000
    })
  } catch (err) {
    handleLockedSessionError(err, 'Failed to import settings from server config.')
  } finally {
    importing.value = false
  }
}

onMounted(() => {
  if (getSettingsToken()) {
    reloadState()
  }
})

onUnmounted(() => {
  stopCountdown()
})
</script>
