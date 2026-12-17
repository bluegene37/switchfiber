<template>
  <div class="d-flex flex-column gap-4 sfa-sms-templates-view">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">SMS Templates &amp; Logs</h1>
        <p class="small text-secondary mt-1 mb-0">
          Manage reusable text templates for Service Orders and Subscribers, and monitor outbound SMS delivery logs.
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="loadingAll"
          v-tooltip.top="'Reload SMS status & templates'"
          aria-label="Reload SMS data"
          @click="reloadAll"
        />

        <div class="btn-group btn-group-sm" role="group" aria-label="Template channel switcher">
          <button
            type="button"
            class="btn btn-outline-secondary d-inline-flex align-items-center gap-1.5"
            @click="router.push('/communications/email-templates')"
          >
            <i class="pi pi-envelope" aria-hidden="true"></i>
            <span>Email Templates</span>
          </button>
          <button
            type="button"
            class="btn btn-primary d-inline-flex align-items-center gap-1.5"
            aria-current="page"
          >
            <i class="pi pi-comment" aria-hidden="true"></i>
            <span>SMS / Text Templates</span>
          </button>
        </div>

        <Button
          v-if="canManageIntegrations"
          type="button"
          icon="pi pi-cog"
          label="Text / SMS Settings"
          severity="secondary"
          outlined
          size="small"
          @click="router.push('/settings?section=sms')"
        />

        <Button
          v-if="activeTab === 'templates'"
          type="button"
          icon="pi pi-plus"
          label="New Template"
          size="small"
          :disabled="Boolean(gatewayStatus && !gatewayStatus.schemaReady)"
          @click="openCreateDialog"
        />
      </div>
    </div>

    <!-- Gateway Status & Balance Summary -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span
            v-if="gatewayStatus"
            class="badge rounded-pill border px-2.5 py-1.5"
            :class="gatewayStatus.dryRun
              ? 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
              : (gatewayStatus.enabled
                ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
                : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25')"
          >
            <i class="pi pi-bolt me-1" style="font-size: 0.72rem;" aria-hidden="true"></i>
            {{ gatewayModeText }}
          </span>
          <span v-if="gatewayStatus?.senderName" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary px-2.5 py-1.5">
            Sender ID: {{ gatewayStatus.senderName }}
          </span>
          <span v-if="gatewayStatus" class="badge rounded-pill bg-primary bg-opacity-10 text-primary px-2.5 py-1.5">
            Sent Today: {{ gatewayStatus.sentTodayCount }} / {{ gatewayStatus.dailyGlobalLimit || 'Unlimited' }}
          </span>
          <span
            v-if="gatewayStatus?.hasRedirectOverride"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            Redirect Override Active
          </span>
          <span
            v-if="balanceInfo?.supported && balanceInfo.accountName"
            class="badge rounded-pill border px-2.5 py-1.5"
            :class="String(balanceInfo.accountStatus || '').toLowerCase() === 'active'
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'"
          >
            {{ balanceInfo.accountName }} ({{ balanceInfo.accountStatus || 'Unknown' }})
          </span>
          <span
            v-if="balanceInfo?.supported && balanceInfo.creditBalance !== null && balanceInfo.creditBalance !== undefined"
            class="badge rounded-pill bg-success bg-opacity-10 text-success px-2.5 py-1.5"
          >
            Credits: {{ formatCreditBalance(balanceInfo.creditBalance) }}
          </span>
          <span
            v-if="balanceInfo?.message"
            class="small text-secondary"
          >
            {{ balanceInfo.message }}
          </span>
        </div>

        <div class="btn-group btn-group-sm" role="group" aria-label="SMS Management Tabs">
          <button
            type="button"
            class="btn"
            :class="activeTab === 'templates' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchTab('templates')"
          >
            <i class="pi pi-file-edit me-1" aria-hidden="true"></i>
            Templates ({{ templates.length }})
          </button>
          <button
            type="button"
            class="btn"
            :class="activeTab === 'logs' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchTab('logs')"
          >
            <i class="pi pi-history me-1" aria-hidden="true"></i>
            SMS Logs ({{ logPagination.total }})
          </button>
        </div>
      </div>

      <div
        v-if="gatewayStatus && !gatewayStatus.schemaReady"
        class="alert alert-danger py-2 px-3 mt-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>SMS tables are missing. Apply <code>D:\Switch\SwitchReadApi\Sql\008_sms_messaging.sql</code> to your database before managing templates or sending SMS.</span>
      </div>
    </div>

    <!-- Templates Tab -->
    <template v-if="activeTab === 'templates'">
      <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-1.5">
            <button
              v-for="tab in scopeFilterTabs"
              :key="tab.value"
              type="button"
              class="btn btn-sm rounded-pill px-3 py-1"
              :class="scopeFilter === tab.value ? 'btn-primary text-white' : 'btn-light border text-secondary bg-body-tertiary'"
              @click="scopeFilter = tab.value"
            >
              {{ tab.label }}
            </button>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2">
            <div class="form-check mb-0 me-2">
              <input
                id="sms-tpl-show-inactive"
                v-model="includeInactive"
                type="checkbox"
                class="form-check-input"
                @change="loadTemplates"
              />
              <label for="sms-tpl-show-inactive" class="form-check-label small text-secondary">
                Show inactive
              </label>
            </div>

            <div class="input-group input-group-sm" style="width: 260px;">
              <span class="input-group-text bg-body border-end-0 text-secondary">
                <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
              </span>
              <input
                v-model="templateSearch"
                type="text"
                class="form-control border-start-0 shadow-none"
                placeholder="Search template code, name..."
                aria-label="Search SMS templates"
              />
            </div>
          </div>
        </div>

        <div v-if="templatesError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ templatesError }}
        </div>

        <DataTable
          :value="filteredTemplates"
          :loading="loadingTemplates"
          striped-rows
          responsive-layout="scroll"
          class="p-datatable-sm"
          empty-message="No SMS templates match the current filters."
        >
          <Column header="Code & Name" style="min-width: 220px;">
            <template #body="slotProps">
              <div class="d-flex flex-column gap-0.5">
                <div class="d-flex flex-wrap align-items-center gap-1.5">
                  <span class="fw-semibold small text-body">{{ slotProps.data.name }}</span>
                  <span
                    v-if="slotProps.data.isDefault"
                    class="badge rounded-pill bg-primary bg-opacity-10 text-primary"
                    style="font-size: 0.68rem;"
                  >
                    Default
                  </span>
                </div>
                <span class="font-monospace text-secondary" style="font-size: 0.74rem;">
                  {{ slotProps.data.code }}
                </span>
              </div>
            </template>
          </Column>

          <Column header="Scope" style="min-width: 130px;">
            <template #body="slotProps">
              <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary">
                {{ formatScopeLabel(slotProps.data.scope) }}
              </span>
            </template>
          </Column>

          <Column header="Auto-Match Rule" style="min-width: 165px;">
            <template #body="slotProps">
              <div class="d-flex flex-wrap gap-1">
                <span
                  v-if="slotProps.data.matchVisitStatus"
                  class="badge bg-info bg-opacity-10 text-info-emphasis"
                  style="font-size: 0.7rem;"
                >
                  Visit: {{ slotProps.data.matchVisitStatus }}
                </span>
                <span
                  v-if="slotProps.data.matchSupportStatus"
                  class="badge bg-info bg-opacity-10 text-info-emphasis"
                  style="font-size: 0.7rem;"
                >
                  Support: {{ slotProps.data.matchSupportStatus }}
                </span>
                <span
                  v-if="slotProps.data.matchConcern"
                  class="badge bg-warning bg-opacity-15 text-warning-emphasis"
                  style="font-size: 0.7rem;"
                >
                  Concern: {{ slotProps.data.matchConcern }}
                </span>
                <span
                  v-if="!slotProps.data.matchVisitStatus && !slotProps.data.matchSupportStatus && !slotProps.data.matchConcern"
                  class="text-secondary small"
                >
                  Manual / Default
                </span>
              </div>
            </template>
          </Column>

          <Column header="Message Body" style="min-width: 320px;">
            <template #body="slotProps">
              <div class="d-flex flex-column gap-1">
                <span class="small text-body">{{ slotProps.data.bodyTemplate }}</span>
                <span class="text-secondary" style="font-size: 0.72rem;">
                  {{ describeTemplateSegments(slotProps.data.bodyTemplate) }}
                </span>
              </div>
            </template>
          </Column>

          <Column header="Active" style="width: 90px;" class="text-center">
            <template #body="slotProps">
              <ToggleSwitch
                :model-value="slotProps.data.isActive"
                :disabled="togglingTemplateId === slotProps.data.id"
                :aria-label="`Toggle ${slotProps.data.name} active state`"
                @update:model-value="toggleTemplateActive(slotProps.data, $event)"
              />
            </template>
          </Column>

          <Column header="Actions" style="width: 110px;" class="text-center">
            <template #body="slotProps">
              <div class="d-flex justify-content-center gap-1">
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  class="p-button-text p-button-sm p-button-rounded p-button-secondary p-0 action-row-btn"
                  v-tooltip.top="'Edit Template'"
                  aria-label="Edit Template"
                  @click="openEditDialog(slotProps.data)"
                />
                <Button
                  type="button"
                  icon="pi pi-trash"
                  class="p-button-text p-button-sm p-button-rounded p-0 delete-btn action-row-btn"
                  v-tooltip.top="'Delete Template'"
                  aria-label="Delete Template"
                  @click="openDeleteDialog(slotProps.data)"
                />
              </div>
            </template>
          </Column>
        </DataTable>
      </div>
    </template>

    <!-- SMS Logs Tab -->
    <template v-else>
      <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
        <div class="d-flex flex-wrap align-items-center gap-2">
          <Select
            v-model="logFilters.entityType"
            :options="logEntityOptions"
            option-label="label"
            option-value="value"
            placeholder="All Scopes"
            show-clear
            class="p-inputtext-sm"
            style="min-width: 170px;"
            aria-label="Filter logs by entity type"
            @change="reloadLogsFromFirstPage"
          />
          <Select
            v-model="logFilters.status"
            :options="logStatusOptions"
            option-label="label"
            option-value="value"
            placeholder="All Statuses"
            show-clear
            class="p-inputtext-sm"
            style="min-width: 160px;"
            aria-label="Filter logs by status"
            @change="reloadLogsFromFirstPage"
          />
          <div class="input-group input-group-sm flex-grow-1" style="max-width: 320px;">
            <span class="input-group-text bg-body border-end-0 text-secondary">
              <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
            </span>
            <input
              v-model="logFilters.search"
              type="text"
              class="form-control border-start-0 shadow-none"
              placeholder="Search mobile, account #, message..."
              aria-label="Search SMS logs"
              @keyup.enter="reloadLogsFromFirstPage"
            />
          </div>
          <Button
            type="button"
            label="Filter"
            icon="pi pi-filter"
            size="small"
            outlined
            @click="reloadLogsFromFirstPage"
          />
        </div>

        <div v-if="logsError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ logsError }}
        </div>

        <DataTable
          :value="logs"
          :loading="loadingLogs"
          lazy
          paginator
          :rows="logPagination.pageSize"
          :total-records="logPagination.total"
          :rows-per-page-options="[10, 20, 50]"
          striped-rows
          responsive-layout="scroll"
          class="p-datatable-sm"
          empty-message="No SMS logs found."
          @page="onLogsPage"
        >
          <Column header="Sent" style="min-width: 145px;">
            <template #body="slotProps">
              <span class="small text-body">{{ formatTimestamp(slotProps.data.sentAtUtc) }}</span>
            </template>
          </Column>

          <Column header="Target / Context" style="min-width: 185px;">
            <template #body="slotProps">
              <div class="d-flex flex-column gap-0.5">
                <span class="fw-semibold small text-body">{{ slotProps.data.recipientName || '-' }}</span>
                <span class="text-secondary" style="font-size: 0.74rem;">
                  {{ formatScopeLabel(slotProps.data.entityType) }}
                  <template v-if="slotProps.data.entityId"> #{{ slotProps.data.entityId }}</template>
                  <template v-if="slotProps.data.accountNumber"> · {{ slotProps.data.accountNumber }}</template>
                </span>
              </div>
            </template>
          </Column>

          <Column header="Recipient" style="min-width: 140px;">
            <template #body="slotProps">
              <div class="d-flex flex-column">
                <span class="font-monospace small text-body">{{ slotProps.data.recipientNumber }}</span>
                <span
                  v-if="slotProps.data.effectiveRecipient && slotProps.data.effectiveRecipient !== slotProps.data.recipientNumber"
                  class="font-monospace text-warning-emphasis"
                  style="font-size: 0.72rem;"
                >
                  -> {{ slotProps.data.effectiveRecipient }}
                </span>
              </div>
            </template>
          </Column>

          <Column header="Message" style="min-width: 290px;">
            <template #body="slotProps">
              <div class="d-flex flex-column gap-0.5">
                <span class="small text-body">{{ slotProps.data.messageBody }}</span>
                <span class="text-secondary" style="font-size: 0.72rem;">
                  {{ slotProps.data.encoding }} · {{ slotProps.data.segmentCount }} seg
                  <template v-if="slotProps.data.templateCode"> · {{ slotProps.data.templateCode }}</template>
                </span>
                <span
                  v-if="slotProps.data.errorMessage"
                  :class="getDeliveryStatusMeta(slotProps.data.status).outcome === 'not_sent' ? 'text-warning-emphasis' : 'text-danger'"
                  style="font-size: 0.72rem;"
                >
                  Reason: {{ slotProps.data.errorMessage }}
                </span>
                <span
                  v-else-if="getDeliveryStatusMeta(slotProps.data.status).outcome !== 'sent'"
                  class="text-secondary"
                  style="font-size: 0.72rem;"
                >
                  {{ getDeliveryStatusMeta(slotProps.data.status).summary }}
                </span>
              </div>
            </template>
          </Column>

          <Column header="Status" style="min-width: 120px;">
            <template #body="slotProps">
              <div class="d-flex flex-column gap-0.5">
                <span
                  class="badge rounded-pill align-self-start d-inline-flex align-items-center gap-1"
                  :class="getDeliveryStatusMeta(slotProps.data.status).badgeClass"
                  :title="getDeliveryStatusMeta(slotProps.data.status).summary"
                >
                  <i :class="['pi', getDeliveryStatusMeta(slotProps.data.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                  <span>{{ getDeliveryStatusMeta(slotProps.data.status).label }}</span>
                </span>
                <span class="text-secondary" style="font-size: 0.72rem;">
                  {{ slotProps.data.provider }}
                </span>
              </div>
            </template>
          </Column>

          <Column header="Sent By" style="min-width: 145px;">
            <template #body="slotProps">
              <span class="small text-secondary">{{ slotProps.data.sentByEmail || slotProps.data.sentByName || '-' }}</span>
            </template>
          </Column>
        </DataTable>
      </div>
    </template>

    <!-- Create / Edit Template Dialog -->
    <Dialog
      :visible="editorDialog.visible"
      modal
      :header="editorDialog.editingId ? `Edit Template: ${editorForm.code}` : 'New SMS Template'"
      :closable="!savingTemplate"
      :closeOnEscape="!savingTemplate"
      :style="{ width: '94vw', maxWidth: '720px' }"
      @update:visible="onEditorVisibleChange"
    >
      <form class="d-flex flex-column gap-3 py-1" novalidate @submit.prevent="saveTemplate">
        <div v-if="editorError" class="alert alert-danger py-2 px-3 mb-0 small" role="alert">
          {{ editorError }}
        </div>

        <div class="row g-3">
          <div class="col-12 col-md-5">
            <label for="tpl-code" class="form-label small fw-semibold">
              Template Code <span class="text-danger">*</span>
            </label>
            <InputText
              id="tpl-code"
              v-model="editorForm.code"
              maxlength="64"
              autocorrect="off"
              autocapitalize="none"
              spellcheck="false"
              placeholder="e.g. SO_FOLLOWUP"
              class="w-100 p-inputtext-sm font-monospace"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.code)"
              @input="clearFieldError('code')"
            />
            <small v-if="fieldErrors.code" class="text-danger">{{ fieldErrors.code }}</small>
          </div>

          <div class="col-12 col-md-7">
            <label for="tpl-name" class="form-label small fw-semibold">
              Template Name <span class="text-danger">*</span>
            </label>
            <InputText
              id="tpl-name"
              v-model="editorForm.name"
              maxlength="120"
              placeholder="e.g. Technician Follow-up"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.name)"
              @input="clearFieldError('name')"
            />
            <small v-if="fieldErrors.name" class="text-danger">{{ fieldErrors.name }}</small>
          </div>

          <div class="col-12 col-md-6">
            <label for="tpl-scope" class="form-label small fw-semibold">
              Target Scope <span class="text-danger">*</span>
            </label>
            <Select
              input-id="tpl-scope"
              v-model="editorForm.scope"
              :options="scopeSelectOptions"
              option-label="label"
              option-value="value"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <div class="col-12 col-md-6">
            <label for="tpl-sort" class="form-label small fw-semibold">Sort Order</label>
            <InputText
              id="tpl-sort"
              v-model="editorForm.sortOrder"
              type="text"
              inputmode="numeric"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <template v-if="editorForm.scope === 'SERVICE_ORDER'">
            <div class="col-12 col-md-4">
              <label for="tpl-match-visit" class="form-label small fw-semibold">Match Visit Status</label>
              <InputText
                id="tpl-match-visit"
                v-model="editorForm.matchVisitStatus"
                maxlength="60"
                placeholder="e.g. Scheduled"
                class="w-100 p-inputtext-sm"
                :disabled="savingTemplate"
              />
            </div>

            <div class="col-12 col-md-4">
              <label for="tpl-match-support" class="form-label small fw-semibold">Match Support Status</label>
              <InputText
                id="tpl-match-support"
                v-model="editorForm.matchSupportStatus"
                maxlength="60"
                placeholder="e.g. Pending"
                class="w-100 p-inputtext-sm"
                :disabled="savingTemplate"
              />
            </div>

            <div class="col-12 col-md-4">
              <label for="tpl-match-concern" class="form-label small fw-semibold">Match Concern Contains</label>
              <InputText
                id="tpl-match-concern"
                v-model="editorForm.matchConcern"
                maxlength="120"
                placeholder="e.g. LOS"
                class="w-100 p-inputtext-sm"
                :disabled="savingTemplate"
              />
            </div>
          </template>

          <div class="col-12">
            <label for="tpl-desc" class="form-label small fw-semibold">Description (Optional)</label>
            <InputText
              id="tpl-desc"
              v-model="editorForm.description"
              maxlength="300"
              placeholder="When should CSRs use this template?"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
            />
          </div>

          <div class="col-12 d-flex flex-column gap-1.5">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <label for="tpl-body" class="form-label small fw-semibold mb-0">
                Message Template <span class="text-danger">*</span>
              </label>
              <Button
                v-if="editorSegmentStats.hasNonGsm7"
                type="button"
                label="Clean Smart Quotes"
                icon="pi pi-sparkles"
                size="small"
                severity="warning"
                outlined
                class="py-0 px-2"
                :disabled="savingTemplate"
                @click="cleanEditorSmartQuotes"
              />
            </div>

            <div class="d-flex flex-wrap align-items-center gap-1">
              <span class="text-secondary me-1" style="font-size: 0.72rem;">Insert token:</span>
              <button
                v-for="item in placeholderTokensForEditor"
                :key="item.key"
                type="button"
                class="btn btn-sm btn-outline-secondary py-0 px-2 rounded-pill font-monospace"
                style="font-size: 0.7rem;"
                :disabled="savingTemplate"
                @click="insertTokenIntoEditor(item.token)"
              >
                {{ item.token }}
              </button>
            </div>

            <Textarea
              id="tpl-body"
              ref="editorTextareaRef"
              v-model="editorForm.bodyTemplate"
              rows="4"
              auto-resize
              maxlength="1000"
              class="w-100 p-inputtext-sm"
              :disabled="savingTemplate"
              :invalid="Boolean(fieldErrors.bodyTemplate)"
              @input="clearFieldError('bodyTemplate')"
            />
            <small v-if="fieldErrors.bodyTemplate" class="text-danger">{{ fieldErrors.bodyTemplate }}</small>

            <div class="p-2.5 rounded-3 border bg-body-tertiary d-flex flex-column gap-1">
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2" style="font-size: 0.74rem;">
                <span class="fw-semibold text-body">Sample Preview</span>
                <span class="text-secondary">
                  {{ samplePreviewStats.characterCount }} chars · {{ samplePreviewStats.encoding }} · {{ samplePreviewStats.segmentCount }} SMS credit(s)
                </span>
              </div>
              <div class="small text-secondary">{{ samplePreviewText || 'Type a template message above to see preview...' }}</div>
            </div>
          </div>

          <div class="col-12 d-flex flex-wrap align-items-center gap-4">
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch v-model="editorForm.isActive" input-id="tpl-active" :disabled="savingTemplate" />
              <label for="tpl-active" class="small mb-0">Active</label>
            </div>
            <div class="d-flex align-items-center gap-2">
              <ToggleSwitch v-model="editorForm.isDefault" input-id="tpl-default" :disabled="savingTemplate" />
              <label for="tpl-default" class="small mb-0">Default for this scope</label>
            </div>
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2 pt-2 border-top">
          <Button
            type="button"
            label="Cancel"
            severity="secondary"
            text
            :disabled="savingTemplate"
            @click="closeEditorDialog"
          />
          <Button
            type="submit"
            :label="editorDialog.editingId ? 'Save Changes' : 'Create Template'"
            :loading="savingTemplate"
          />
        </div>
      </form>
    </Dialog>

    <!-- Delete Confirmation Dialog -->
    <Dialog
      v-model:visible="deleteDialog.visible"
      modal
      header="Delete SMS Template"
      :closable="!deletingTemplate"
      :style="{ width: '90vw', maxWidth: '450px' }"
    >
      <div class="d-flex align-items-start gap-3 py-2">
        <i class="pi pi-exclamation-triangle text-danger fs-4 flex-shrink-0" aria-hidden="true"></i>
        <div class="small text-body">
          Are you sure you want to delete template <strong>{{ deleteDialog.template?.name }}</strong>
          (<span class="font-monospace">{{ deleteDialog.template?.code }}</span>)? This cannot be undone.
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
            :disabled="deletingTemplate"
            @click="deleteDialog.visible = false"
          />
          <Button
            type="button"
            label="Delete"
            icon="pi pi-trash"
            severity="danger"
            size="small"
            :loading="deletingTemplate"
            @click="confirmDeleteTemplate"
          />
        </div>
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { usePermissions } from '../composables/usePermissions'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import Select from 'primevue/select'
import Textarea from 'primevue/textarea'
import ToggleSwitch from 'primevue/toggleswitch'
import { useToast } from 'primevue/usetoast'
import { SmsService } from '../services/sms'
import { getDeliveryStatusMeta, SMS_STATUS_FILTER_OPTIONS } from '../utils/messageStatus'
import {
  SMS_PLACEHOLDER_REFERENCE,
  analyzeSmsText,
  renderSmsTemplate,
  replaceSmartPunctuation
} from '../utils/smsHelpers'

const router = useRouter()
const { canManageIntegrations } = usePermissions()
const toast = useToast()

const activeTab = ref('templates')
const loadingAll = ref(false)
const loadingTemplates = ref(false)
const loadingLogs = ref(false)
const savingTemplate = ref(false)
const deletingTemplate = ref(false)
const togglingTemplateId = ref(null)

const gatewayStatus = ref(null)
const balanceInfo = ref(null)

const templates = ref([])
const templatesError = ref('')
const scopeFilter = ref('ALL')
const includeInactive = ref(true)
const templateSearch = ref('')

const logs = ref([])
const logsError = ref('')
const logFilters = reactive({
  entityType: null,
  status: null,
  search: ''
})
const logPagination = reactive({
  pageNumber: 1,
  pageSize: 20,
  total: 0
})

const editorTextareaRef = ref(null)
const editorDialog = reactive({
  visible: false,
  editingId: null
})
const editorError = ref('')
const fieldErrors = reactive({})
const emptyEditorForm = () => ({
  code: '',
  name: '',
  scope: 'SERVICE_ORDER',
  matchVisitStatus: '',
  matchSupportStatus: '',
  matchConcern: '',
  description: '',
  bodyTemplate: '',
  sortOrder: '100',
  isActive: true,
  isDefault: false
})
const editorForm = reactive(emptyEditorForm())

const deleteDialog = reactive({
  visible: false,
  template: null
})

const scopeFilterTabs = [
  { value: 'ALL', label: 'All Scopes' },
  { value: 'SERVICE_ORDER', label: 'Service Orders' },
  { value: 'SUBSCRIBER', label: 'Subscribers' },
  { value: 'GENERAL', label: 'General' }
]

const scopeSelectOptions = [
  { value: 'SERVICE_ORDER', label: 'Service Orders (SERVICE_ORDER)' },
  { value: 'SUBSCRIBER', label: 'Subscribers (SUBSCRIBER)' },
  { value: 'GENERAL', label: 'General (GENERAL)' }
]

const logEntityOptions = [
  { value: 'SERVICE_ORDER', label: 'Service Order' },
  { value: 'SUBSCRIBER', label: 'Subscriber' },
  { value: 'GENERAL', label: 'General' }
]

const logStatusOptions = SMS_STATUS_FILTER_OPTIONS

const gatewayModeText = computed(() => {
  if (!gatewayStatus.value) return ''
  if (!gatewayStatus.value.enabled) return `SMS Disabled (${gatewayStatus.value.provider})`
  if (gatewayStatus.value.dryRun) return `Dry-Run Mode (${gatewayStatus.value.provider})`
  return `Live (${gatewayStatus.value.provider})`
})

const filteredTemplates = computed(() => {
  const q = templateSearch.value.trim().toLowerCase()
  return templates.value.filter(t => {
    if (scopeFilter.value !== 'ALL' && String(t.scope).toUpperCase() !== scopeFilter.value) {
      return false
    }
    if (!q) return true
    return [t.code, t.name, t.bodyTemplate, t.matchVisitStatus, t.matchSupportStatus, t.matchConcern]
      .some(v => String(v || '').toLowerCase().includes(q))
  })
})

const placeholderTokensForEditor = computed(() =>
  SMS_PLACEHOLDER_REFERENCE.filter(item =>
    item.scope === 'ALL' || item.scope === editorForm.scope || editorForm.scope === 'GENERAL'
  )
)

const sampleVariablesMap = computed(() => {
  const map = {}
  SMS_PLACEHOLDER_REFERENCE.forEach(item => {
    map[item.key] = item.sample
  })
  return map
})

const samplePreviewText = computed(() =>
  renderSmsTemplate(editorForm.bodyTemplate, sampleVariablesMap.value)
)

const samplePreviewStats = computed(() => analyzeSmsText(samplePreviewText.value))
const editorSegmentStats = computed(() => analyzeSmsText(editorForm.bodyTemplate))

const formatScopeLabel = (scope) => {
  switch (String(scope || '').toUpperCase()) {
    case 'SERVICE_ORDER':
      return 'Service Order'
    case 'SUBSCRIBER':
      return 'Subscriber'
    case 'GENERAL':
      return 'General'
    default:
      return scope || '-'
  }
}

const formatCreditBalance = (val) => {
  const num = Number(val)
  return Number.isFinite(num)
    ? num.toLocaleString('en-PH', { maximumFractionDigits: 2 })
    : String(val ?? '')
}

const describeTemplateSegments = (body) => {
  const stats = analyzeSmsText(renderSmsTemplate(body, sampleVariablesMap.value))
  return `Est. sample: ${stats.characterCount} chars (${stats.encoding}, ${stats.segmentCount} SMS)`
}

const formatTimestamp = (utcValue) => {
  if (!utcValue) return '-'
  const raw = String(utcValue)
  const parsed = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}Z`)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

const loadStatusAndBalance = async () => {
  try {
    gatewayStatus.value = await SmsService.getStatus()
    if (gatewayStatus.value?.balanceSupported) {
      balanceInfo.value = await SmsService.getBalance()
    } else {
      balanceInfo.value = null
    }
  } catch {
    gatewayStatus.value = null
    balanceInfo.value = null
  }
}

const loadTemplates = async () => {
  loadingTemplates.value = true
  templatesError.value = ''
  try {
    const res = await SmsService.getTemplates({ includeInactive: includeInactive.value })
    templates.value = Array.isArray(res) ? res : []
  } catch (err) {
    templates.value = []
    templatesError.value = err?.message || 'Unable to load SMS templates.'
  } finally {
    loadingTemplates.value = false
  }
}

const loadLogs = async () => {
  loadingLogs.value = true
  logsError.value = ''
  try {
    const res = await SmsService.getLogs({
      pageNumber: logPagination.pageNumber,
      pageSize: logPagination.pageSize,
      entityType: logFilters.entityType || undefined,
      status: logFilters.status || undefined,
      search: logFilters.search.trim() || undefined
    })
    logs.value = Array.isArray(res?.items) ? res.items : []
    logPagination.total = Number(res?.totalCount ?? logs.value.length)
  } catch (err) {
    logs.value = []
    logsError.value = err?.message || 'Unable to load SMS logs.'
  } finally {
    loadingLogs.value = false
  }
}

const reloadLogsFromFirstPage = () => {
  logPagination.pageNumber = 1
  loadLogs()
}

const onLogsPage = (event) => {
  logPagination.pageNumber = Number(event?.page ?? 0) + 1
  logPagination.pageSize = Number(event?.rows ?? 20)
  loadLogs()
}

const reloadAll = async () => {
  loadingAll.value = true
  try {
    await Promise.all([loadStatusAndBalance(), loadTemplates(), loadLogs()])
  } finally {
    loadingAll.value = false
  }
}

const switchTab = (tab) => {
  activeTab.value = tab
  if (tab === 'logs' && logs.value.length === 0) {
    loadLogs()
  }
}

const clearFieldError = (field) => {
  if (fieldErrors[field]) {
    delete fieldErrors[field]
  }
}

const resetEditorErrors = () => {
  editorError.value = ''
  Object.keys(fieldErrors).forEach(k => delete fieldErrors[k])
}

const openCreateDialog = () => {
  resetEditorErrors()
  Object.assign(editorForm, emptyEditorForm())
  editorDialog.editingId = null
  editorDialog.visible = true
}

const openEditDialog = (tpl) => {
  resetEditorErrors()
  Object.assign(editorForm, {
    code: tpl.code || '',
    name: tpl.name || '',
    scope: tpl.scope || 'SERVICE_ORDER',
    matchVisitStatus: tpl.matchVisitStatus || '',
    matchSupportStatus: tpl.matchSupportStatus || '',
    matchConcern: tpl.matchConcern || '',
    description: tpl.description || '',
    bodyTemplate: tpl.bodyTemplate || '',
    sortOrder: String(tpl.sortOrder ?? 100),
    isActive: tpl.isActive !== false,
    isDefault: Boolean(tpl.isDefault)
  })
  editorDialog.editingId = tpl.id
  editorDialog.visible = true
}

const closeEditorDialog = () => {
  editorDialog.visible = false
}

const onEditorVisibleChange = (nextVal) => {
  if (!savingTemplate.value) {
    editorDialog.visible = Boolean(nextVal)
  }
}

const cleanEditorSmartQuotes = () => {
  editorForm.bodyTemplate = replaceSmartPunctuation(editorForm.bodyTemplate)
}

const insertTokenIntoEditor = async (token) => {
  const rootEl = editorTextareaRef.value?.$el
  const textareaEl = rootEl?.tagName === 'TEXTAREA' ? rootEl : rootEl?.querySelector('textarea')
  if (textareaEl && typeof textareaEl.selectionStart === 'number') {
    const start = textareaEl.selectionStart
    const end = textareaEl.selectionEnd ?? start
    const cur = editorForm.bodyTemplate
    editorForm.bodyTemplate = `${cur.slice(0, start)}${token}${cur.slice(end)}`
    await nextTick()
    const pos = start + token.length
    textareaEl.focus()
    textareaEl.setSelectionRange(pos, pos)
  } else {
    editorForm.bodyTemplate = `${editorForm.bodyTemplate}${token}`
  }
  clearFieldError('bodyTemplate')
}

const saveTemplate = async () => {
  resetEditorErrors()
  const code = editorForm.code.trim().toUpperCase()
  const name = editorForm.name.trim()
  const body = editorForm.bodyTemplate.trim()

  if (!code) fieldErrors.code = 'Template code is required.'
  else if (!/^[A-Za-z0-9][A-Za-z0-9_\-.]{1,63}$/.test(code)) {
    fieldErrors.code = 'Use 2-64 chars starting with a letter/digit (letters, digits, _, -, .).'
  }
  if (!name) fieldErrors.name = 'Template name is required.'
  if (!body) fieldErrors.bodyTemplate = 'Message template text is required.'

  if (Object.keys(fieldErrors).length > 0) return

  const sortParsed = Number(editorForm.sortOrder)
  const payload = {
    code,
    name,
    scope: editorForm.scope,
    matchVisitStatus: editorForm.scope === 'SERVICE_ORDER' ? (editorForm.matchVisitStatus.trim() || null) : null,
    matchSupportStatus: editorForm.scope === 'SERVICE_ORDER' ? (editorForm.matchSupportStatus.trim() || null) : null,
    matchConcern: editorForm.scope === 'SERVICE_ORDER' ? (editorForm.matchConcern.trim() || null) : null,
    description: editorForm.description.trim() || null,
    bodyTemplate: body,
    sortOrder: Number.isFinite(sortParsed) ? Math.max(0, Math.min(9999, Math.trunc(sortParsed))) : 100,
    isActive: editorForm.isActive,
    isDefault: editorForm.isDefault
  }

  savingTemplate.value = true
  try {
    if (editorDialog.editingId) {
      await SmsService.updateTemplate(editorDialog.editingId, payload)
      toast.add({ severity: 'success', summary: 'Template Updated', detail: `${name} saved.`, life: 3000 })
    } else {
      await SmsService.createTemplate(payload)
      toast.add({ severity: 'success', summary: 'Template Created', detail: `${name} created.`, life: 3000 })
    }
    editorDialog.visible = false
    await loadTemplates()
  } catch (err) {
    editorError.value = err?.message || 'Unable to save template.'
  } finally {
    savingTemplate.value = false
  }
}

const toggleTemplateActive = async (tpl, nextActive) => {
  togglingTemplateId.value = tpl.id
  try {
    await SmsService.updateTemplate(tpl.id, {
      code: tpl.code,
      name: tpl.name,
      scope: tpl.scope,
      matchVisitStatus: tpl.matchVisitStatus,
      matchSupportStatus: tpl.matchSupportStatus,
      matchConcern: tpl.matchConcern,
      description: tpl.description,
      bodyTemplate: tpl.bodyTemplate,
      sortOrder: tpl.sortOrder,
      isActive: Boolean(nextActive),
      isDefault: Boolean(tpl.isDefault)
    })
    tpl.isActive = Boolean(nextActive)
    toast.add({
      severity: 'success',
      summary: nextActive ? 'Template Activated' : 'Template Deactivated',
      detail: tpl.name,
      life: 2500
    })
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Update Failed',
      detail: err?.message || 'Unable to update template status.',
      life: 4000
    })
  } finally {
    togglingTemplateId.value = null
  }
}

const openDeleteDialog = (tpl) => {
  deleteDialog.template = tpl
  deleteDialog.visible = true
}

const confirmDeleteTemplate = async () => {
  if (!deleteDialog.template) return
  deletingTemplate.value = true
  try {
    await SmsService.deleteTemplate(deleteDialog.template.id)
    toast.add({
      severity: 'success',
      summary: 'Template Deleted',
      detail: deleteDialog.template.name,
      life: 3000
    })
    deleteDialog.visible = false
    deleteDialog.template = null
    await loadTemplates()
  } catch (err) {
    toast.add({
      severity: 'error',
      summary: 'Delete Failed',
      detail: err?.message || 'Unable to delete template.',
      life: 4000
    })
  } finally {
    deletingTemplate.value = false
  }
}

onMounted(() => {
  reloadAll()
})
</script>
