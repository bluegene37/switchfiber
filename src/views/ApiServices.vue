<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-api-services pb-5">
    <!-- Header -->
    <div class="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3 sfa-tracker-api-services-header">
      <div>
        <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
          <span
            v-if="overview"
            class="badge rounded-pill bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 px-2.5 py-1"
          >
            {{ overview.environmentName }} · {{ overview.databaseName }}
          </span>
          <span
            class="badge rounded-pill border px-2.5 py-1 d-inline-flex align-items-center gap-1"
            :class="hasSettingsToken
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25'"
          >
            <i :class="['pi', hasSettingsToken ? 'pi-unlock' : 'pi-lock']" style="font-size: 0.7rem;" aria-hidden="true"></i>
            <span>{{ unlockBadgeText }}</span>
          </span>
        </div>

        <h1 class="fs-3 fw-bold text-body mb-0">API Services &amp; Background Workers</h1>
        <p class="small text-secondary mt-1 mb-0">
          Monitor live SwitchFiber APIs, PowerSync containers, Windows background services, and masked JSON settings.
        </p>
      </div>

      <div class="d-flex align-items-center gap-2 flex-wrap">
        <Button
          v-if="!hasSettingsToken"
          type="button"
          icon="pi pi-lock"
          label="Unlock Controls"
          severity="warning"
          outlined
          size="small"
          @click="openUnlockDialog"
        />
        <Button
          v-else
          type="button"
          icon="pi pi-lock"
          label="Lock"
          severity="secondary"
          outlined
          size="small"
          @click="lockAdminSession"
        />

        <Button
          type="button"
          icon="pi pi-refresh"
          label="Refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="loadingOverview"
          @click="loadOverview({ fresh: true })"
        />
      </div>
    </div>

    <!-- Schema / Error Alerts -->
    <div
      v-if="overview && !overview.schemaReady"
      class="alert alert-warning py-2 px-3 mb-0 small d-flex align-items-start gap-2 rounded-3"
      role="alert"
    >
      <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
      <span>
        Service control table is not initialized yet. Apply <code>D:\Switch\SwitchReadApi\Sql\013_service_control_configs.sql</code> to enable DB toggles, actions, and config persistence.
      </span>
    </div>

    <div v-if="overviewError" class="alert alert-danger py-2 px-3 mb-0 small rounded-3" role="alert">
      {{ overviewError }}
    </div>

    <!-- KPI Row -->
    <div v-if="overview" class="row g-3">
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small fw-semibold text-secondary">Total Services</span>
            <i class="pi pi-server text-primary" aria-hidden="true"></i>
          </div>
          <div class="fs-3 fw-bold text-body mt-1">{{ overview.summary?.totalServices ?? servicesList.length }}</div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small fw-semibold text-secondary">Running</span>
            <i class="pi pi-play-circle text-success" aria-hidden="true"></i>
          </div>
          <div class="fs-3 fw-bold text-success mt-1">{{ overview.summary?.runningCount ?? 0 }}</div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small fw-semibold text-secondary">Paused / Stopped</span>
            <i class="pi pi-pause-circle text-secondary" aria-hidden="true"></i>
          </div>
          <div class="fs-3 fw-bold text-body mt-1">{{ overview.summary?.pausedOrStoppedCount ?? 0 }}</div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small fw-semibold text-secondary">Warnings</span>
            <i class="pi pi-exclamation-triangle text-warning" aria-hidden="true"></i>
          </div>
          <div class="fs-3 fw-bold text-warning-emphasis mt-1">{{ overview.summary?.warningCount ?? 0 }}</div>
        </div>
      </div>
    </div>

    <!-- Filter Bar & Services Grid -->
    <div class="card border-0 shadow-sm rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <search aria-label="Filter monitored services">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-1.5" role="group" aria-label="Filter by service category">
            <button
              v-for="tab in SERVICE_CATEGORY_OPTIONS"
              :key="tab.value"
              type="button"
              class="btn btn-sm rounded-pill px-3 py-1"
              :class="categoryFilter === tab.value ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
              :aria-pressed="categoryFilter === tab.value ? 'true' : 'false'"
              @click="categoryFilter = tab.value"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2">
            <Select
              v-model="statusFilter"
              :options="statusFilterOptions"
              option-label="label"
              option-value="value"
              placeholder="All Statuses"
              show-clear
              class="p-inputtext-sm"
              style="min-width: 165px;"
              aria-label="Filter services by live status"
            />

            <div class="input-group input-group-sm" style="width: 260px;">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
              </span>
              <input
                v-model="searchText"
                type="search"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                class="form-control border-start-0 shadow-none"
                placeholder="Search service, key, config..."
                aria-label="Search services"
              />
            </div>
          </div>
        </div>
      </search>

      <div v-if="loadingOverview && servicesList.length === 0" class="text-center text-secondary small py-5">
        Scanning host services, API probes, and masked JSON settings...
      </div>

      <div v-else-if="filteredServices.length === 0" class="text-center text-secondary small py-5">
        No services match the current filters.
      </div>

      <div v-else class="row g-3">
        <div
          v-for="svc in filteredServices"
          :key="svc.serviceKey"
          class="col-12 col-xl-6"
        >
          <div class="card h-100 border rounded-4 bg-body-tertiary p-3 d-flex flex-column gap-2.5">
            <!-- Card Top Row -->
            <div class="d-flex align-items-start justify-content-between gap-2">
              <div class="d-flex flex-column gap-1 min-w-0">
                <div class="d-flex flex-wrap align-items-center gap-2">
                  <h2 class="fs-6 fw-bold text-body mb-0">{{ svc.displayName }}</h2>
                  <span class="badge bg-secondary bg-opacity-10 text-secondary font-monospace" style="font-size: 0.68rem;">
                    {{ svc.serviceKey }}
                  </span>
                </div>

                <div class="d-flex flex-wrap align-items-center gap-1.5">
                  <span
                    class="badge rounded-pill d-inline-flex align-items-center gap-1"
                    :class="getServiceLiveStatusMeta(svc.liveStatus).badgeClass"
                  >
                    <i :class="['pi', getServiceLiveStatusMeta(svc.liveStatus).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                    <span>{{ getServiceLiveStatusMeta(svc.liveStatus).label }}</span>
                  </span>

                  <span
                    class="badge rounded-pill d-inline-flex align-items-center gap-1"
                    :class="getServiceHealthMeta(svc.healthStatus).badgeClass"
                  >
                    <i :class="['pi', getServiceHealthMeta(svc.healthStatus).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                    <span>{{ getServiceHealthMeta(svc.healthStatus).label }}</span>
                  </span>

                  <span class="badge rounded-pill bg-body border text-secondary" style="font-size: 0.68rem;">
                    {{ getRuntimeKindLabel(svc.runtimeKind) }}
                  </span>

                  <span class="badge rounded-pill bg-primary bg-opacity-10 text-primary" style="font-size: 0.68rem;">
                    {{ formatControlMode(svc.controlMode) }}
                  </span>
                </div>
              </div>

              <div v-if="svc.canToggle" class="d-flex align-items-center gap-2 flex-shrink-0">
                <ToggleSwitch
                  :model-value="svc.isEnabled"
                  :disabled="busyKey === svc.serviceKey"
                  :aria-label="`Toggle ${svc.displayName} enabled state`"
                  @update:model-value="onToggleService(svc, $event)"
                />
              </div>
            </div>

            <p class="small text-secondary mb-0">{{ svc.description }}</p>

            <!-- Telemetry & Metadata -->
            <div class="d-flex flex-wrap gap-x-3 gap-y-1 small text-secondary pt-1" style="gap: 0.45rem 1rem; font-size: 0.76rem;">
              <span v-if="svc.pollingIntervalSeconds">
                Poll: <strong class="text-body">{{ svc.pollingIntervalSeconds }}s</strong>
              </span>
              <span v-if="svc.scheduleDayOfMonth">
                Day of Month: <strong class="text-body">{{ svc.scheduleDayOfMonth }}</strong>
              </span>
              <span v-if="svc.windowsServiceName">
                Host Unit: <strong class="font-monospace text-body">{{ svc.windowsServiceName }}</strong>
                <template v-if="svc.windowsServiceState"> ({{ svc.windowsServiceState }})</template>
              </span>
              <span v-if="svc.processId">
                PID: <strong class="font-monospace text-body">{{ svc.processId }}</strong>
              </span>
              <span v-if="svc.hostConfigPath">
                JSON: <strong class="font-monospace text-body">{{ svc.hostConfigPath }}</strong>
              </span>
              <span v-if="svc.endpointUrl">
                Probe: <strong class="font-monospace text-body">{{ svc.endpointUrl }}</strong>
              </span>
            </div>

            <div v-if="svc.lastRunMessage || svc.lastHeartbeatUtc" class="text-secondary" style="font-size: 0.75rem;">
              <template v-if="svc.lastHeartbeatUtc">
                <span>Last Check: <strong class="text-body">{{ formatTimestamp(svc.lastHeartbeatUtc) }}</strong></span>
              </template>
              <template v-if="svc.lastRunMessage">
                <span v-if="svc.lastHeartbeatUtc"> · </span>
                <span>{{ svc.lastRunMessage }}</span>
              </template>
            </div>

            <!-- Warnings -->
            <div
              v-if="svc.warnings && svc.warnings.length > 0"
              class="alert alert-warning py-1.5 px-2.5 mb-0 small d-flex flex-column gap-1 rounded-3"
              role="note"
            >
              <div v-for="(warn, wIdx) in svc.warnings" :key="wIdx" class="d-flex align-items-start gap-1.5">
                <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" style="font-size: 0.74rem;" aria-hidden="true"></i>
                <span style="font-size: 0.75rem;">{{ warn }}</span>
              </div>
            </div>

            <!-- Action Controls -->
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 mt-auto border-top">
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <Button
                  v-if="svc.canStart"
                  type="button"
                  label="Start"
                  icon="pi pi-play"
                  size="small"
                  severity="success"
                  outlined
                  :loading="busyKey === `${svc.serviceKey}:start`"
                  @click="handleServiceAction(svc, 'start')"
                />
                <Button
                  v-if="svc.canStop"
                  type="button"
                  label="Stop"
                  icon="pi pi-stop"
                  size="small"
                  severity="danger"
                  outlined
                  :loading="busyKey === `${svc.serviceKey}:stop`"
                  @click="confirmDestructiveAction(svc, 'stop')"
                />
                <Button
                  v-if="svc.canRestart"
                  type="button"
                  label="Restart"
                  icon="pi pi-replay"
                  size="small"
                  severity="secondary"
                  outlined
                  :loading="busyKey === `${svc.serviceKey}:restart`"
                  @click="confirmDestructiveAction(svc, 'restart')"
                />
                <Button
                  v-if="svc.canRunNow"
                  type="button"
                  label="Run Now"
                  icon="pi pi-bolt"
                  size="small"
                  severity="primary"
                  outlined
                  :loading="busyKey === `${svc.serviceKey}:run-now`"
                  @click="handleServiceAction(svc, 'run-now')"
                />
              </div>

              <Button
                v-if="svc.maskedHostConfig || svc.managedConfigJson || svc.canEditConfig"
                type="button"
                :label="svc.canEditConfig ? 'Settings & JSON' : 'Inspect JSON'"
                icon="pi pi-cog"
                size="small"
                severity="secondary"
                text
                @click="openConfigDialog(svc)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Scheduled Tasks Table -->
    <div v-if="overview?.scheduledTasks?.length" class="card border-0 shadow-sm rounded-4 bg-body p-3 d-flex flex-column gap-2">
      <div class="d-flex align-items-center justify-content-between">
        <h2 class="fs-6 fw-bold text-body mb-0">Host Scheduled Tasks</h2>
        <span class="small text-secondary">Read-only Windows Task Scheduler status</span>
      </div>

      <DataTable :value="overview.scheduledTasks" striped-rows responsive-layout="scroll" class="p-datatable-sm">
        <Column field="taskName" header="Task Name" style="min-width: 220px;">
          <template #body="slotProps">
            <span class="font-monospace small fw-semibold text-body">{{ slotProps.data.taskName }}</span>
          </template>
        </Column>
        <Column field="state" header="State" style="min-width: 110px;">
          <template #body="slotProps">
            <span class="badge rounded-pill bg-success bg-opacity-10 text-success">{{ slotProps.data.state }}</span>
          </template>
        </Column>
        <Column field="lastRunTime" header="Last Run" style="min-width: 170px;" />
        <Column field="lastTaskResult" header="Last Result" style="min-width: 100px;" />
        <Column field="nextRunTime" header="Next Run" style="min-width: 170px;" />
      </DataTable>
    </div>

    <!-- Settings & Masked JSON Inspector Dialog -->
    <Dialog
      v-model:visible="configDialog.visible"
      modal
      :header="configDialog.service ? `${configDialog.service.displayName} — Settings & JSON` : 'Service Settings'"
      :closable="!savingConfig"
      :style="{ width: '95vw', maxWidth: '760px' }"
    >
      <div v-if="configDialog.service" class="d-flex flex-column gap-3 py-1">
        <div class="visually-hidden" aria-live="polite">{{ liveAnnouncement }}</div>

        <div v-if="configDialog.service.maskedHostConfig" class="d-flex flex-column gap-1">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small fw-semibold text-body">
              Host / Runtime JSON Snapshot
              <span v-if="configDialog.service.hostConfigPath" class="font-monospace text-secondary fw-normal ms-1">
                ({{ configDialog.service.hostConfigPath }})
              </span>
            </span>
            <span class="badge bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.68rem;">
              Secrets Automatically Redacted
            </span>
          </div>
          <pre class="p-3 rounded-3 border bg-body-tertiary small mb-0 font-monospace" style="max-height: 240px; overflow: auto;">{{ formatConfigJsonPretty(configDialog.service.maskedHostConfig) }}</pre>
        </div>

        <form
          v-if="configDialog.service.canEditConfig"
          class="d-flex flex-column gap-3 pt-2 border-top"
          novalidate
          @submit.prevent="saveServiceConfig"
        >
          <div class="d-flex align-items-center justify-content-between">
            <h3 class="fs-6 fw-bold text-body mb-0">Managed Control-Plane Config</h3>
            <span v-if="!hasSettingsToken" class="badge bg-warning bg-opacity-15 text-warning-emphasis">
              Unlock Admin Controls to save changes
            </span>
          </div>

          <div v-if="configError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
            {{ configError }}
          </div>

          <div class="row g-3">
            <div class="col-12 col-sm-6">
              <label for="svc-cfg-poll" class="form-label small fw-semibold">Polling Interval (seconds)</label>
              <InputText
                id="svc-cfg-poll"
                ref="pollInputRef"
                v-model="configForm.pollingIntervalSeconds"
                name="pollingIntervalSeconds"
                inputmode="numeric"
                class="w-100 p-inputtext-sm"
                :disabled="!hasSettingsToken || savingConfig"
                :invalid="Boolean(configFieldErrors.pollingIntervalSeconds)"
                :aria-invalid="configFieldErrors.pollingIntervalSeconds ? 'true' : 'false'"
                :aria-describedby="configFieldErrors.pollingIntervalSeconds ? 'svc-cfg-poll-err' : undefined"
                @input="clearConfigError('pollingIntervalSeconds')"
                @blur="validateConfigField('pollingIntervalSeconds')"
              />
              <small v-if="configFieldErrors.pollingIntervalSeconds" id="svc-cfg-poll-err" class="text-danger d-block mt-1">
                {{ configFieldErrors.pollingIntervalSeconds }}
              </small>
            </div>

            <div class="col-12 col-sm-6">
              <label for="svc-cfg-day" class="form-label small fw-semibold">Schedule Day of Month (1–31, Optional)</label>
              <InputText
                id="svc-cfg-day"
                ref="dayInputRef"
                v-model="configForm.scheduleDayOfMonth"
                name="scheduleDayOfMonth"
                inputmode="numeric"
                placeholder="Leave blank if not monthly"
                class="w-100 p-inputtext-sm"
                :disabled="!hasSettingsToken || savingConfig"
                :invalid="Boolean(configFieldErrors.scheduleDayOfMonth)"
                :aria-invalid="configFieldErrors.scheduleDayOfMonth ? 'true' : 'false'"
                :aria-describedby="configFieldErrors.scheduleDayOfMonth ? 'svc-cfg-day-err' : undefined"
                @input="clearConfigError('scheduleDayOfMonth')"
                @blur="validateConfigField('scheduleDayOfMonth')"
              />
              <small v-if="configFieldErrors.scheduleDayOfMonth" id="svc-cfg-day-err" class="text-danger d-block mt-1">
                {{ configFieldErrors.scheduleDayOfMonth }}
              </small>
            </div>

            <div class="col-12">
              <label for="svc-cfg-json" class="form-label small fw-semibold">
                Non-Secret Config JSON
              </label>
              <Textarea
                id="svc-cfg-json"
                ref="jsonTextareaRef"
                v-model="configForm.configJson"
                name="configJson"
                rows="6"
                auto-resize
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                class="w-100 p-inputtext-sm font-monospace"
                :disabled="!hasSettingsToken || savingConfig"
                :invalid="Boolean(configFieldErrors.configJson)"
                :aria-invalid="configFieldErrors.configJson ? 'true' : 'false'"
                :aria-describedby="configFieldErrors.configJson ? 'svc-cfg-json-hint svc-cfg-json-err' : 'svc-cfg-json-hint'"
                @input="clearConfigError('configJson')"
                @blur="validateConfigField('configJson')"
              />
              <span id="svc-cfg-json-hint" class="text-secondary d-block mt-1" style="font-size: 0.72rem;">
                Secrets, passwords, tokens, and connection strings are blocked and belong in encrypted Settings.
              </span>
              <small v-if="configFieldErrors.configJson" id="svc-cfg-json-err" class="text-danger d-block mt-0.5">
                {{ configFieldErrors.configJson }}
              </small>
            </div>
          </div>

          <div class="d-flex justify-content-end gap-2 pt-2 border-top">
            <Button
              type="button"
              label="Close"
              severity="secondary"
              text
              :disabled="savingConfig"
              @click="configDialog.visible = false"
            />
            <Button
              v-if="!hasSettingsToken"
              type="button"
              label="Unlock Admin Controls"
              icon="pi pi-lock"
              severity="warning"
              @click="openUnlockDialog"
            />
            <Button
              v-else
              type="submit"
              label="Save Config"
              :loading="savingConfig"
            />
          </div>
        </form>
      </div>
    </Dialog>

    <!-- Action Confirmation Dialog -->
    <Dialog
      v-model:visible="confirmDialog.visible"
      modal
      :header="confirmDialog.action === 'stop' ? 'Stop Service' : 'Restart Service'"
      :style="{ width: '90vw', maxWidth: '450px' }"
    >
      <div class="d-flex align-items-start gap-3 py-2">
        <i class="pi pi-exclamation-triangle text-warning fs-4 flex-shrink-0" aria-hidden="true"></i>
        <div class="small text-body">
          Confirm <strong>{{ confirmDialog.action }}</strong> for
          <strong>{{ confirmDialog.service?.displayName }}</strong>?
          This action is logged to the Audit Trail.
        </div>
      </div>
      <template #footer>
        <div class="d-flex justify-content-end gap-2 mt-2">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            outlined
            size="small"
            @click="confirmDialog.visible = false"
          />
          <Button
            type="button"
            :label="confirmDialog.action === 'stop' ? 'Confirm Stop' : 'Confirm Restart'"
            :severity="confirmDialog.action === 'stop' ? 'danger' : 'warning'"
            size="small"
            @click="executeConfirmedAction"
          />
        </div>
      </template>
    </Dialog>

    <!-- Admin Sudo Unlock Dialog -->
    <Dialog
      v-model:visible="unlockDialog.visible"
      modal
      header="Unlock Admin Service Controls"
      :closable="!unlocking"
      :style="{ width: '90vw', maxWidth: '440px' }"
    >
      <form class="d-flex flex-column gap-3 py-1" novalidate @submit.prevent="submitUnlock">
        <p class="small text-secondary mb-0">
          Enter your Super Admin or Admin password to unlock live service toggles, actions, and config updates.
        </p>

        <div>
          <label for="svc-unlock-password" class="form-label small fw-semibold">
            Password <span class="text-danger" aria-hidden="true">*</span>
          </label>
          <input
            id="svc-unlock-password"
            ref="unlockPasswordRef"
            v-model="unlockPassword"
            type="password"
            required
            autocomplete="current-password"
            class="form-control form-control-sm"
            :aria-invalid="unlockError ? 'true' : 'false'"
            :aria-describedby="unlockError ? 'svc-unlock-error' : undefined"
            placeholder="Enter password"
            @input="unlockError = ''"
          />
          <small v-if="unlockError" id="svc-unlock-error" class="text-danger d-block mt-1">
            {{ unlockError }}
          </small>
        </div>

        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            text
            :disabled="unlocking"
            @click="unlockDialog.visible = false"
          />
          <Button
            type="submit"
            label="Unlock"
            icon="pi pi-unlock"
            :loading="unlocking"
          />
        </div>
      </form>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { ManagedServicesService } from '../services/services'
import { SettingsService, clearSettingsToken, getSettingsToken, setSettingsToken } from '../services/settings'
import { useAuthStore } from '../stores/auth'
import { unwrapApiPayload } from '../utils/emailHelpers'
import { formatDateTime } from '../utils/formatters'
import {
  SERVICE_CATEGORY_OPTIONS,
  formatConfigJsonPretty,
  getRuntimeKindLabel,
  getServiceHealthMeta,
  getServiceLiveStatusMeta,
  validateSafeConfigJsonText
} from '../utils/serviceMonitorHelpers'

const toast = useToast()
const authStore = useAuthStore()

const loadingOverview = ref(false)
const overviewError = ref('')
const overview = ref(null)
const busyKey = ref('')

const categoryFilter = ref('ALL')
const statusFilter = ref(null)
const searchText = ref('')

const hasSettingsToken = ref(Boolean(getSettingsToken()))
const unlockExpiresAtMs = ref(0)
const nowTickMs = ref(Date.now())
let countdownTimer = null

const unlockDialog = reactive({ visible: false })
const unlockPassword = ref('')
const unlockError = ref('')
const unlocking = ref(false)
const unlockPasswordRef = ref(null)
let pendingUnlockCallback = null

const confirmDialog = reactive({
  visible: false,
  service: null,
  action: ''
})

const configDialog = reactive({
  visible: false,
  service: null
})
const configError = ref('')
const savingConfig = ref(false)
const liveAnnouncement = ref('')
const configFieldErrors = reactive({})
const configForm = reactive({
  pollingIntervalSeconds: '',
  scheduleDayOfMonth: '',
  configJson: ''
})
const pollInputRef = ref(null)
const dayInputRef = ref(null)
const jsonTextareaRef = ref(null)

const statusFilterOptions = [
  { value: 'RUNNING', label: 'Running' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'STOPPED', label: 'Stopped' },
  { value: 'NOT_INSTALLED', label: 'Not Installed' },
  { value: 'DEGRADED', label: 'Degraded' },
  { value: 'UNKNOWN', label: 'Unknown' }
]

const servicesList = computed(() =>
  Array.isArray(overview.value?.services) ? overview.value.services : []
)

const filteredServices = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  return servicesList.value.filter(s => {
    if (categoryFilter.value !== 'ALL' && s.category !== categoryFilter.value) return false
    if (statusFilter.value && s.liveStatus !== statusFilter.value) return false
    if (!q) return true
    return [s.displayName, s.serviceKey, s.description, s.windowsServiceName, s.hostConfigPath]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const unlockCountdownLabel = computed(() => {
  if (!hasSettingsToken.value || !unlockExpiresAtMs.value) return ''
  const remSec = Math.max(0, Math.floor((unlockExpiresAtMs.value - nowTickMs.value) / 1000))
  if (remSec <= 0) return ''
  const mins = Math.floor(remSec / 60)
  const secs = remSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
})

const unlockBadgeText = computed(() => {
  if (!hasSettingsToken.value) return 'Read-Only (Locked)'
  return unlockCountdownLabel.value
    ? `Admin Unlocked (${unlockCountdownLabel.value})`
    : 'Admin Unlocked'
})

const formatTimestamp = (val) => (val ? formatDateTime(val) : '-')

const formatControlMode = (mode) => {
  switch (mode) {
    case 'LIVE_IN_PROCESS':
      return 'Live Control'
    case 'DB_DESIRED_STATE':
      return 'DB Control Plane'
    default:
      return 'Read-Only Probe'
  }
}

const loadOverview = async ({ fresh = false } = {}) => {
  loadingOverview.value = true
  overviewError.value = ''
  try {
    const raw = await ManagedServicesService.getOverview(fresh ? { fresh: true } : {})
    overview.value = unwrapApiPayload(raw)
  } catch (err) {
    overviewError.value = err?.message || 'Unable to load services overview.'
  } finally {
    loadingOverview.value = false
  }
}

const openUnlockDialog = async (afterUnlock = null) => {
  pendingUnlockCallback = typeof afterUnlock === 'function' ? afterUnlock : null
  unlockPassword.value = ''
  unlockError.value = ''
  unlockDialog.visible = true
  await nextTick()
  unlockPasswordRef.value?.focus()
}

const submitUnlock = async () => {
  unlockError.value = ''
  if (!unlockPassword.value.trim()) {
    unlockError.value = 'Enter your admin password.'
    unlockPasswordRef.value?.focus()
    return
  }

  const identifier = authStore.user?.email || authStore.user?.username || ''
  unlocking.value = true
  try {
    const raw = await SettingsService.unlock(identifier, unlockPassword.value)
    const res = unwrapApiPayload(raw) || {}
    if (res.token) {
      setSettingsToken(res.token)
      hasSettingsToken.value = true
      if (res.expiresAtUtc) {
        const expMs = new Date(res.expiresAtUtc).getTime()
        if (Number.isFinite(expMs)) unlockExpiresAtMs.value = expMs
      }
      unlockDialog.visible = false
      unlockPassword.value = ''
      toast.add({ severity: 'success', summary: 'Controls Unlocked', detail: 'Admin session active.', life: 2500 })
      const cb = pendingUnlockCallback
      pendingUnlockCallback = null
      if (cb) await cb()
    }
  } catch (err) {
    unlockError.value = err?.message || 'Password verification failed.'
    unlockPasswordRef.value?.focus()
  } finally {
    unlocking.value = false
  }
}

const lockAdminSession = async () => {
  try {
    await SettingsService.lock()
  } catch {
    // Ignore errors when already expired
  } finally {
    clearSettingsToken()
    hasSettingsToken.value = false
    unlockExpiresAtMs.value = 0
    toast.add({ severity: 'info', summary: 'Controls Locked', detail: 'Read-only mode restored.', life: 2500 })
  }
}

const handleAuthExpiry = (err) => {
  if (err?.status === 401) {
    clearSettingsToken()
    hasSettingsToken.value = false
    unlockExpiresAtMs.value = 0
    openUnlockDialog()
    return true
  }
  return false
}

const onToggleService = async (svc, nextEnabled) => {
  if (!hasSettingsToken.value) {
    openUnlockDialog(() => onToggleService(svc, nextEnabled))
    return
  }

  const prevEnabled = svc.isEnabled
  svc.isEnabled = Boolean(nextEnabled)
  busyKey.value = svc.serviceKey
  try {
    const raw = await ManagedServicesService.toggleService(svc.serviceKey, Boolean(nextEnabled))
    const res = unwrapApiPayload(raw) || {}
    toast.add({
      severity: 'success',
      summary: Boolean(nextEnabled) ? 'Service Enabled' : 'Service Paused',
      detail: res.message || svc.displayName,
      life: 3500
    })
    await loadOverview({ fresh: true })
  } catch (err) {
    svc.isEnabled = prevEnabled
    if (!handleAuthExpiry(err)) {
      toast.add({
        severity: 'error',
        summary: 'Toggle Failed',
        detail: err?.message || 'Unable to update service state.',
        life: 4000
      })
    }
  } finally {
    busyKey.value = ''
  }
}

const confirmDestructiveAction = (svc, action) => {
  if (!hasSettingsToken.value) {
    openUnlockDialog(() => confirmDestructiveAction(svc, action))
    return
  }
  confirmDialog.service = svc
  confirmDialog.action = action
  confirmDialog.visible = true
}

const executeConfirmedAction = async () => {
  const svc = confirmDialog.service
  const action = confirmDialog.action
  confirmDialog.visible = false
  if (svc && action) {
    await handleServiceAction(svc, action)
  }
}

const handleServiceAction = async (svc, action) => {
  if (!hasSettingsToken.value) {
    openUnlockDialog(() => handleServiceAction(svc, action))
    return
  }

  busyKey.value = `${svc.serviceKey}:${action}`
  try {
    const raw = await ManagedServicesService.runAction(svc.serviceKey, action)
    const res = unwrapApiPayload(raw) || {}
    toast.add({
      severity: 'success',
      summary: `Action: ${action}`,
      detail: res.message || `${svc.displayName} updated.`,
      life: 4000
    })
    await loadOverview({ fresh: true })
  } catch (err) {
    if (!handleAuthExpiry(err)) {
      toast.add({
        severity: 'error',
        summary: 'Action Failed',
        detail: err?.message || 'Unable to execute service action.',
        life: 4000
      })
    }
  } finally {
    busyKey.value = ''
  }
}

const clearConfigError = (field) => {
  if (configFieldErrors[field]) {
    delete configFieldErrors[field]
  }
}

const validateConfigField = (field) => {
  if (field === 'pollingIntervalSeconds') {
    const raw = String(configForm.pollingIntervalSeconds ?? '').trim()
    if (!raw) {
      clearConfigError(field)
      return true
    }
    if (!/^\d+$/.test(raw) || Number(raw) < 5 || Number(raw) > 86400) {
      configFieldErrors[field] = 'Enter a whole number between 5 and 86,400 seconds.'
      return false
    }
    clearConfigError(field)
    return true
  }

  if (field === 'scheduleDayOfMonth') {
    const raw = String(configForm.scheduleDayOfMonth ?? '').trim()
    if (!raw) {
      clearConfigError(field)
      return true
    }
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > 31) {
      configFieldErrors[field] = 'Day of month must be between 1 and 31.'
      return false
    }
    clearConfigError(field)
    return true
  }

  if (field === 'configJson') {
    const res = validateSafeConfigJsonText(configForm.configJson)
    if (!res.valid) {
      configFieldErrors[field] = res.error
      return false
    }
    clearConfigError(field)
    return true
  }

  return true
}

const openConfigDialog = (svc) => {
  configError.value = ''
  liveAnnouncement.value = ''
  Object.keys(configFieldErrors).forEach(k => delete configFieldErrors[k])
  configDialog.service = svc
  configForm.pollingIntervalSeconds = svc.pollingIntervalSeconds != null ? String(svc.pollingIntervalSeconds) : ''
  configForm.scheduleDayOfMonth = svc.scheduleDayOfMonth != null ? String(svc.scheduleDayOfMonth) : ''
  configForm.configJson = formatConfigJsonPretty(svc.managedConfigJson)
  configDialog.visible = true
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

const saveServiceConfig = async () => {
  if (!configDialog.service) return
  if (!hasSettingsToken.value) {
    openUnlockDialog()
    return
  }

  configError.value = ''
  const ordered = [
    { key: 'pollingIntervalSeconds', ref: pollInputRef },
    { key: 'scheduleDayOfMonth', ref: dayInputRef },
    { key: 'configJson', ref: jsonTextareaRef }
  ]

  let firstBadRef = null
  for (const item of ordered) {
    const ok = validateConfigField(item.key)
    if (!ok && !firstBadRef) {
      firstBadRef = item.ref
    }
  }

  if (firstBadRef) {
    liveAnnouncement.value = 'Please fix the highlighted configuration errors.'
    await nextTick()
    focusControl(firstBadRef)
    return
  }

  savingConfig.value = true
  try {
    const pollRaw = String(configForm.pollingIntervalSeconds ?? '').trim()
    const dayRaw = String(configForm.scheduleDayOfMonth ?? '').trim()
    await ManagedServicesService.updateConfig(configDialog.service.serviceKey, {
      pollingIntervalSeconds: pollRaw ? Number(pollRaw) : null,
      scheduleDayOfMonth: dayRaw ? Number(dayRaw) : null,
      configJson: configForm.configJson.trim() || null
    })
    toast.add({
      severity: 'success',
      summary: 'Config Saved',
      detail: `${configDialog.service.displayName} updated.`,
      life: 3000
    })
    configDialog.visible = false
    await loadOverview({ fresh: true })
  } catch (err) {
    if (!handleAuthExpiry(err)) {
      configError.value = err?.message || 'Unable to save service configuration.'
    }
  } finally {
    savingConfig.value = false
  }
}

onMounted(() => {
  loadOverview()
  countdownTimer = setInterval(() => {
    nowTickMs.value = Date.now()
    if (hasSettingsToken.value && unlockExpiresAtMs.value && nowTickMs.value >= unlockExpiresAtMs.value) {
      clearSettingsToken()
      hasSettingsToken.value = false
      unlockExpiresAtMs.value = 0
    }
  }, 1000)
})

onBeforeUnmount(() => {
  clearInterval(countdownTimer)
})
</script>

<style scoped>
.sfa-tracker-api-services {
  animation: fadeIn 0.2s ease-in-out;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
