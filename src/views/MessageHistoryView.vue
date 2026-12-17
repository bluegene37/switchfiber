<template>
  <div class="d-flex flex-column gap-4 sfa-message-history-view pb-5">
    <!-- Header -->
    <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Message History</h1>
        <p class="small text-secondary mt-1 mb-0">
          Track sent, not sent, and failed Email and SMS (text) messages across SwitchFiber.
        </p>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <Button
          type="button"
          icon="pi pi-refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="refreshingAll"
          v-tooltip.top="'Refresh status and history'"
          aria-label="Refresh message history"
          @click="reloadAll"
        />

        <div class="btn-group btn-group-sm" role="group" aria-label="Message history channel">
          <button
            type="button"
            class="btn d-inline-flex align-items-center gap-1.5"
            :class="activeChannel === 'email' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchChannel('email')"
          >
            <i class="pi pi-envelope" aria-hidden="true"></i>
            <span>Email ({{ emailPagination.total.toLocaleString() }})</span>
          </button>
          <button
            type="button"
            class="btn d-inline-flex align-items-center gap-1.5"
            :class="activeChannel === 'sms' ? 'btn-primary' : 'btn-outline-secondary'"
            @click="switchChannel('sms')"
          >
            <i class="pi pi-comments" aria-hidden="true"></i>
            <span>SMS / Text ({{ smsPagination.total.toLocaleString() }})</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Gateway Status Strip -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div class="d-flex flex-wrap align-items-center gap-2">
          <span
            v-if="emailStatus"
            class="badge rounded-pill border px-2.5 py-1.5 d-inline-flex align-items-center gap-1.5"
            :class="emailStatus.enabled
              ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
              : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'"
          >
            <i class="pi pi-envelope" style="font-size: 0.72rem;" aria-hidden="true"></i>
            <span>{{ emailGatewayLabel }}</span>
          </span>
          <span
            v-if="emailStatus?.fromEmail"
            class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary px-2.5 py-1.5"
          >
            From: {{ emailStatus.fromEmail }}
          </span>
          <span
            v-if="emailStatus?.hasRedirectOverride"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            Email Redirect Active
          </span>
          <span
            v-else-if="emailStatus?.hasRecipientAllowlist"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            {{ emailAllowlistBadgeLabel }}
          </span>
          <span
            v-if="emailStatus"
            class="badge rounded-pill bg-primary bg-opacity-10 text-primary px-2.5 py-1.5"
          >
            Email Today: {{ emailStatus.sentTodayCount ?? 0 }}
          </span>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-2">
          <span
            v-if="smsStatus"
            class="badge rounded-pill border px-2.5 py-1.5 d-inline-flex align-items-center gap-1.5"
            :class="smsStatus.dryRun
              ? 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
              : (smsStatus.enabled
                ? 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
                : 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25')"
          >
            <i class="pi pi-comments" style="font-size: 0.72rem;" aria-hidden="true"></i>
            <span>{{ smsGatewayLabel }}</span>
          </span>
          <span
            v-if="smsStatus?.hasRedirectOverride"
            class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis px-2.5 py-1.5"
          >
            SMS Redirect Active
          </span>
          <span
            v-if="smsStatus"
            class="badge rounded-pill bg-primary bg-opacity-10 text-primary px-2.5 py-1.5"
          >
            SMS Today: {{ smsStatus.sentTodayCount ?? 0 }} / {{ smsStatus.dailyGlobalLimit || 'Unlimited' }}
          </span>
        </div>
      </div>

      <div
        v-if="activeChannel === 'email' && emailStatus && emailStatus.schemaReady === false"
        class="alert alert-warning py-2 px-3 mt-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>Email history table is not initialized yet. Run <code>Sql/009_email_logs.sql</code> on the database to view email logs.</span>
      </div>

      <div
        v-if="activeChannel === 'sms' && smsStatus && smsStatus.schemaReady === false"
        class="alert alert-warning py-2 px-3 mt-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-triangle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>SMS history table is not initialized yet. Run <code>Sql/008_sms_messaging.sql</code> on the database to view SMS logs.</span>
      </div>

      <div
        v-if="activeLoadError"
        class="alert alert-danger py-2 px-3 mt-3 mb-0 small d-flex align-items-start gap-2"
        role="alert"
      >
        <i class="pi pi-exclamation-circle mt-0.5 flex-shrink-0" aria-hidden="true"></i>
        <span>{{ activeLoadError }}</span>
      </div>
    </div>

    <!-- KPI Summary Cards -->
    <div class="row g-3">
      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">
              {{ activeChannel === 'email' ? 'Total Emails' : 'Total SMS / Texts' }}
            </span>
            <span class="badge bg-primary bg-opacity-10 text-primary rounded-pill px-2 py-1">
              <i :class="['pi', activeChannel === 'email' ? 'pi-envelope' : 'pi-comments']" aria-hidden="true"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-body mt-2">
            {{ activeTotalCount.toLocaleString() }}
          </div>
          <div class="text-xs text-secondary mt-1">
            Sent today: {{ activeSentTodayCount }}
          </div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Sent</span>
            <span class="badge bg-success bg-opacity-10 text-success rounded-pill px-2 py-1">
              <i class="pi pi-check-circle" aria-hidden="true"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-success mt-2">
            {{ pageOutcomes.sent.toLocaleString() }}
          </div>
          <div class="text-xs text-secondary mt-1">
            Delivered / sent on this page
          </div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Not Sent</span>
            <span class="badge bg-warning bg-opacity-15 text-warning-emphasis rounded-pill px-2 py-1">
              <i class="pi pi-minus-circle" aria-hidden="true"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-warning-emphasis mt-2">
            {{ pageOutcomes.notSent.toLocaleString() }}
          </div>
          <div class="text-xs text-secondary mt-1">
            Skipped / dry-run / queued on this page
          </div>
        </div>
      </div>

      <div class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm rounded-4 bg-body p-3 h-100">
          <div class="d-flex align-items-center justify-content-between">
            <span class="small text-secondary fw-semibold">Failed</span>
            <span class="badge bg-danger bg-opacity-10 text-danger rounded-pill px-2 py-1">
              <i class="pi pi-times-circle" aria-hidden="true"></i>
            </span>
          </div>
          <div class="fs-4 fw-bold text-danger mt-2">
            {{ pageOutcomes.failed.toLocaleString() }}
          </div>
          <div class="text-xs text-secondary mt-1">
            Failed / rejected / expired on this page
          </div>
        </div>
      </div>
    </div>

    <!-- Filters & History Table -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <!-- Filter Bar -->
      <div class="d-flex flex-wrap align-items-end gap-2">
        <div class="d-flex flex-column gap-1">
          <span class="text-secondary fw-semibold" style="font-size: 0.72rem;">Scope</span>
          <Select
            v-model="activeFilters.entityType"
            :options="activeScopeOptions"
            option-label="label"
            option-value="value"
            placeholder="All Scopes"
            show-clear
            class="p-inputtext-sm"
            style="min-width: 155px;"
            aria-label="Filter history by scope"
            @change="reloadActiveFromFirstPage"
          />
        </div>

        <div class="d-flex flex-column gap-1">
          <span class="text-secondary fw-semibold" style="font-size: 0.72rem;">Delivery Status</span>
          <Select
            v-model="activeFilters.status"
            :options="activeStatusOptions"
            option-label="label"
            option-value="value"
            placeholder="All Statuses"
            show-clear
            class="p-inputtext-sm"
            style="min-width: 185px;"
            aria-label="Filter history by delivery status"
            @change="reloadActiveFromFirstPage"
          />
        </div>

        <div v-if="activeChannel === 'email'" class="d-flex flex-column gap-1">
          <span class="text-secondary fw-semibold" style="font-size: 0.72rem;">Category</span>
          <Select
            v-model="emailFilters.category"
            :options="emailCategoryOptions"
            option-label="label"
            option-value="value"
            placeholder="All Categories"
            show-clear
            class="p-inputtext-sm"
            style="min-width: 155px;"
            aria-label="Filter email history by category"
            @change="reloadActiveFromFirstPage"
          />
        </div>

        <div class="d-flex flex-column gap-1">
          <label class="text-secondary fw-semibold mb-0" style="font-size: 0.72rem;">From</label>
          <input
            v-model="activeFilters.fromDate"
            type="date"
            class="form-control form-control-sm"
            aria-label="Filter from date"
            @change="reloadActiveFromFirstPage"
          />
        </div>

        <div class="d-flex flex-column gap-1">
          <label class="text-secondary fw-semibold mb-0" style="font-size: 0.72rem;">To</label>
          <input
            v-model="activeFilters.toDate"
            type="date"
            class="form-control form-control-sm"
            aria-label="Filter to date"
            @change="reloadActiveFromFirstPage"
          />
        </div>

        <div class="d-flex flex-column gap-1 flex-grow-1" style="min-width: 210px; max-width: 320px;">
          <span class="text-secondary fw-semibold" style="font-size: 0.72rem;">Search</span>
          <div class="input-group input-group-sm">
            <span class="input-group-text bg-body border-end-0 text-secondary">
              <i class="pi pi-search" style="font-size: 0.78rem;" aria-hidden="true"></i>
            </span>
            <input
              v-model="activeFilters.search"
              type="text"
              class="form-control border-start-0 shadow-none"
              :placeholder="activeChannel === 'email'
                ? 'Email, account #, subject...'
                : 'Mobile, account #, message...'"
              aria-label="Search message history"
              @keyup.enter="reloadActiveFromFirstPage"
            />
          </div>
        </div>

        <div class="d-flex align-items-center gap-1.5">
          <Button
            type="button"
            label="Filter"
            icon="pi pi-filter"
            size="small"
            outlined
            @click="reloadActiveFromFirstPage"
          />
          <Button
            v-if="hasActiveFilters"
            type="button"
            label="Reset"
            icon="pi pi-times"
            size="small"
            severity="secondary"
            text
            @click="resetActiveFilters"
          />
        </div>
      </div>

      <!-- Email History DataTable -->
      <DataTable
        v-if="activeChannel === 'email'"
        :value="emailLogs"
        :loading="loadingEmail"
        lazy
        paginator
        :first="(emailPagination.pageNumber - 1) * emailPagination.pageSize"
        :rows="emailPagination.pageSize"
        :total-records="emailPagination.total"
        :rows-per-page-options="[10, 20, 50]"
        striped-rows
        responsive-layout="scroll"
        class="p-datatable-sm"
        empty-message="No email history records found."
        @page="onEmailPage"
      >
        <Column header="Date / Time" style="min-width: 155px;">
          <template #body="slotProps">
            <span class="small text-body">{{ formatMessageTimestamp(slotProps.data.sentAtUtc) }}</span>
          </template>
        </Column>

        <Column header="Status" style="min-width: 170px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1">
              <span
                class="badge rounded-pill align-self-start d-inline-flex align-items-center gap-1"
                :class="getDeliveryStatusMeta(slotProps.data.status).badgeClass"
                :title="getDeliveryStatusMeta(slotProps.data.status).summary"
              >
                <i :class="['pi', getDeliveryStatusMeta(slotProps.data.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ getDeliveryStatusMeta(slotProps.data.status).label }}</span>
              </span>
              <div class="d-flex flex-wrap align-items-center gap-1.5" style="font-size: 0.72rem;">
                <span
                  class="badge rounded-pill"
                  :class="slotProps.data.triggerMode === 'AUTO'
                    ? 'bg-info bg-opacity-10 text-info-emphasis'
                    : 'bg-primary bg-opacity-10 text-primary'"
                >
                  {{ slotProps.data.triggerMode === 'AUTO' ? 'Auto' : 'Manual' }}
                </span>
                <span v-if="slotProps.data.provider" class="text-secondary">{{ formatEmailProviderLabel(slotProps.data.provider) }}</span>
              </div>
            </div>
          </template>
        </Column>

        <Column header="Recipient" style="min-width: 210px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-0.5">
              <span class="fw-semibold small text-body">{{ slotProps.data.recipientName || '-' }}</span>
              <span class="small text-body text-break">{{ slotProps.data.recipientEmail }}</span>
              <span
                v-if="slotProps.data.isRedirected && slotProps.data.effectiveRecipient"
                class="badge rounded-pill bg-warning bg-opacity-15 text-warning-emphasis align-self-start text-wrap text-start"
                style="font-size: 0.68rem;"
              >
                Redirected -> {{ slotProps.data.effectiveRecipient }}
              </span>
            </div>
          </template>
        </Column>

        <Column header="Context" style="min-width: 170px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-0.5">
              <span class="small fw-medium text-body">
                {{ formatMessageEntityLabel(slotProps.data.entityType) }}
                <template v-if="slotProps.data.entityId"> #{{ slotProps.data.entityId }}</template>
              </span>
              <span v-if="slotProps.data.accountNumber" class="text-secondary" style="font-size: 0.74rem;">
                Acct: {{ slotProps.data.accountNumber }}
              </span>
              <span v-if="slotProps.data.jobOrderId" class="text-secondary" style="font-size: 0.74rem;">
                JO #{{ slotProps.data.jobOrderId }}
              </span>
            </div>
          </template>
        </Column>

        <Column header="Subject &amp; Message" style="min-width: 290px; max-width: 380px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1">
              <div class="d-flex flex-wrap align-items-center gap-1.5">
                <span class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.68rem;">
                  {{ EMAIL_CATEGORY_LABELS[slotProps.data.category] || slotProps.data.category || 'Email' }}
                </span>
                <span
                  v-if="slotProps.data.attachmentName"
                  class="badge bg-danger bg-opacity-10 text-danger"
                  style="font-size: 0.68rem;"
                  :title="slotProps.data.attachmentName"
                >
                  <i class="pi pi-file-pdf me-1" aria-hidden="true"></i>PDF
                </span>
              </div>
              <div class="fw-semibold small text-body text-truncate" :title="slotProps.data.subject">
                {{ slotProps.data.subject }}
              </div>
              <div
                v-if="slotProps.data.bodyPreview || slotProps.data.bodyText"
                class="small text-secondary text-truncate"
                :title="slotProps.data.bodyText || slotProps.data.bodyPreview"
              >
                {{ slotProps.data.bodyPreview || slotProps.data.bodyText }}
              </div>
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

        <Column header="Sent By" style="min-width: 150px;">
          <template #body="slotProps">
            <span class="small text-secondary">
              {{ slotProps.data.sentByName || slotProps.data.sentByEmail || slotProps.data.source || '-' }}
            </span>
          </template>
        </Column>

        <Column header="Details" style="width: 78px;" header-class="text-center" body-class="text-center">
          <template #body="slotProps">
            <Button
              type="button"
              icon="pi pi-eye"
              size="small"
              text
              rounded
              aria-label="View email details"
              v-tooltip.top="'Details'"
              @click="openDetails('email', slotProps.data)"
            />
          </template>
        </Column>
      </DataTable>

      <!-- SMS History DataTable -->
      <DataTable
        v-else
        :value="smsLogs"
        :loading="loadingSms"
        lazy
        paginator
        :first="(smsPagination.pageNumber - 1) * smsPagination.pageSize"
        :rows="smsPagination.pageSize"
        :total-records="smsPagination.total"
        :rows-per-page-options="[10, 20, 50]"
        striped-rows
        responsive-layout="scroll"
        class="p-datatable-sm"
        empty-message="No SMS history records found."
        @page="onSmsPage"
      >
        <Column header="Date / Time" style="min-width: 155px;">
          <template #body="slotProps">
            <span class="small text-body">{{ formatMessageTimestamp(slotProps.data.sentAtUtc) }}</span>
          </template>
        </Column>

        <Column header="Status" style="min-width: 175px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1">
              <span
                class="badge rounded-pill align-self-start d-inline-flex align-items-center gap-1"
                :class="getDeliveryStatusMeta(slotProps.data.status).badgeClass"
                :title="getDeliveryStatusMeta(slotProps.data.status).summary"
              >
                <i :class="['pi', getDeliveryStatusMeta(slotProps.data.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ getDeliveryStatusMeta(slotProps.data.status).label }}</span>
              </span>
              <span v-if="slotProps.data.provider" class="text-secondary" style="font-size: 0.72rem;">
                {{ slotProps.data.provider }}
              </span>
            </div>
          </template>
        </Column>

        <Column header="Recipient" style="min-width: 185px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-0.5">
              <span class="fw-semibold small text-body">{{ slotProps.data.recipientName || '-' }}</span>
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

        <Column header="Context" style="min-width: 165px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-0.5">
              <span class="small fw-medium text-body">
                {{ formatMessageEntityLabel(slotProps.data.entityType) }}
                <template v-if="slotProps.data.entityId"> #{{ slotProps.data.entityId }}</template>
              </span>
              <span v-if="slotProps.data.accountNumber" class="text-secondary" style="font-size: 0.74rem;">
                Acct: {{ slotProps.data.accountNumber }}
              </span>
            </div>
          </template>
        </Column>

        <Column header="Message" style="min-width: 290px; max-width: 390px;">
          <template #body="slotProps">
            <div class="d-flex flex-column gap-1">
              <div class="small text-body text-truncate" :title="slotProps.data.messageBody">
                {{ slotProps.data.messageBody }}
              </div>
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

        <Column header="Sent By" style="min-width: 150px;">
          <template #body="slotProps">
            <span class="small text-secondary">
              {{ slotProps.data.sentByName || slotProps.data.sentByEmail || slotProps.data.source || '-' }}
            </span>
          </template>
        </Column>

        <Column header="Details" style="width: 78px;" header-class="text-center" body-class="text-center">
          <template #body="slotProps">
            <Button
              type="button"
              icon="pi pi-eye"
              size="small"
              text
              rounded
              aria-label="View SMS details"
              v-tooltip.top="'Details'"
              @click="openDetails('sms', slotProps.data)"
            />
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Message Details Dialog -->
    <Dialog
      v-model:visible="detailDialog.visible"
      modal
      :header="detailDialog.channel === 'email' ? 'Email Message Details' : 'SMS / Text Message Details'"
      :style="{ width: '94vw', maxWidth: '680px' }"
    >
      <div v-if="detailDialog.item" class="d-flex flex-column gap-3 py-1">
        <div class="p-3 rounded-3 border bg-body-tertiary d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span
              class="badge rounded-pill d-inline-flex align-items-center gap-1"
              :class="detailStatusMeta.badgeClass"
            >
              <i :class="['pi', detailStatusMeta.icon]" style="font-size: 0.7rem;" aria-hidden="true"></i>
              <span>{{ detailStatusMeta.label }}</span>
            </span>
            <span class="small text-secondary">{{ detailStatusMeta.summary }}</span>
          </div>
          <span class="small text-secondary">
            {{ formatMessageTimestamp(detailDialog.item.sentAtUtc) }}
          </span>
        </div>

        <div
          v-if="detailDialog.item.errorMessage"
          class="alert py-2 px-3 mb-0 small"
          :class="detailStatusMeta.outcome === 'not_sent' ? 'alert-warning' : 'alert-danger'"
          role="alert"
        >
          <strong>Reason:</strong> {{ detailDialog.item.errorMessage }}
        </div>

        <div class="row g-2 small">
          <div v-if="detailDialog.channel === 'email' && detailDialog.item.fromEmail" class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">From</div>
            <div class="fw-medium text-body text-break">{{ detailDialog.item.fromEmail }}</div>
          </div>

          <div class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Recipient</div>
            <div class="fw-medium text-body text-break">
              {{ detailDialog.channel === 'email' ? detailDialog.item.recipientEmail : detailDialog.item.recipientNumber }}
            </div>
          </div>

          <div v-if="detailDialog.item.effectiveRecipient" class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Effective To</div>
            <div class="fw-medium text-body text-break">{{ detailDialog.item.effectiveRecipient }}</div>
          </div>

          <div v-if="detailDialog.item.recipientName" class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Recipient Name</div>
            <div class="fw-medium text-body">{{ detailDialog.item.recipientName }}</div>
          </div>

          <div class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Context</div>
            <div class="fw-medium text-body">
              {{ formatMessageEntityLabel(detailDialog.item.entityType) }}
              <template v-if="detailDialog.item.entityId"> #{{ detailDialog.item.entityId }}</template>
              <template v-if="detailDialog.item.accountNumber"> · Acct {{ detailDialog.item.accountNumber }}</template>
              <template v-if="detailDialog.item.jobOrderId"> · JO #{{ detailDialog.item.jobOrderId }}</template>
            </div>
          </div>

          <div v-if="detailDialog.channel === 'email'" class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Category &amp; Trigger</div>
            <div class="fw-medium text-body">
              {{ EMAIL_CATEGORY_LABELS[detailDialog.item.category] || detailDialog.item.category }}
              · {{ detailDialog.item.triggerMode === 'AUTO' ? 'Auto' : 'Manual' }}
            </div>
          </div>

          <div v-else class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Template / Segments</div>
            <div class="fw-medium text-body">
              {{ detailDialog.item.templateCode || 'Custom' }}
              · {{ detailDialog.item.encoding }} ({{ detailDialog.item.segmentCount }} seg)
            </div>
          </div>

          <div class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Provider</div>
            <div class="fw-medium text-body">
              {{ detailDialog.channel === 'email'
                ? (detailDialog.item.provider ? formatEmailProviderLabel(detailDialog.item.provider) : '-')
                : (detailDialog.item.provider || '-') }}
            </div>
          </div>

          <div class="col-sm-6">
            <div class="text-secondary" style="font-size: 0.74rem;">Sent By / Source</div>
            <div class="fw-medium text-body text-break">
              {{ detailDialog.item.sentByName || detailDialog.item.sentByEmail || '-' }}
              <template v-if="detailDialog.item.source"> ({{ detailDialog.item.source }})</template>
            </div>
          </div>

          <div v-if="detailDialog.channel === 'email' && detailDialog.item.attachmentName" class="col-12">
            <div class="text-secondary" style="font-size: 0.74rem;">Attachment</div>
            <div class="fw-medium text-body">{{ detailDialog.item.attachmentName }}</div>
          </div>

          <div v-if="detailDialog.item.providerMessageId" class="col-12">
            <div class="text-secondary" style="font-size: 0.74rem;">Message ID</div>
            <code class="small text-break">{{ detailDialog.item.providerMessageId }}</code>
          </div>
        </div>

        <div v-if="detailDialog.channel === 'email' && detailDialog.item.subject" class="d-flex flex-column gap-1">
          <div class="text-secondary" style="font-size: 0.74rem;">Subject</div>
          <div class="fw-semibold small text-body">{{ detailDialog.item.subject }}</div>
        </div>

        <div class="d-flex flex-column gap-1">
          <div class="text-secondary" style="font-size: 0.74rem;">Message Body</div>
          <div class="p-3 rounded-3 bg-body-tertiary border text-body">
            <pre class="mb-0" style="white-space: pre-wrap; font-family: inherit; font-size: 0.82rem;">{{ detailMessageBody }}</pre>
          </div>
        </div>
      </div>

      <template #footer>
        <Button
          type="button"
          label="Close"
          icon="pi pi-times"
          severity="secondary"
          outlined
          size="small"
          @click="detailDialog.visible = false"
        />
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import { EmailService } from '../services/email'
import { SmsService } from '../services/sms'
import { EMAIL_CATEGORY_LABELS, formatEmailProviderLabel, unwrapApiPayload } from '../utils/emailHelpers'
import {
  EMAIL_STATUS_FILTER_OPTIONS,
  SMS_STATUS_FILTER_OPTIONS,
  formatMessageEntityLabel,
  formatMessageTimestamp,
  getDeliveryStatusMeta,
  summarizeMessageOutcomes
} from '../utils/messageStatus'

const route = useRoute()
const router = useRouter()

const resolveChannelFromRoute = (r) =>
  r?.meta?.channel === 'sms' || String(r?.path || '').endsWith('/sms-history') ? 'sms' : 'email'

const activeChannel = ref(resolveChannelFromRoute(route))
const refreshingAll = ref(false)

const emailStatus = ref(null)
const smsStatus = ref(null)

const loadingEmail = ref(false)
const loadingSms = ref(false)
const emailLoaded = ref(false)
const smsLoaded = ref(false)
const emailError = ref('')
const smsError = ref('')

const emailLogs = ref([])
const smsLogs = ref([])

const emailFilters = reactive({
  entityType: null,
  status: null,
  category: null,
  fromDate: '',
  toDate: '',
  search: ''
})

const smsFilters = reactive({
  entityType: null,
  status: null,
  fromDate: '',
  toDate: '',
  search: ''
})

const emailPagination = reactive({
  pageNumber: 1,
  pageSize: 20,
  total: 0
})

const smsPagination = reactive({
  pageNumber: 1,
  pageSize: 20,
  total: 0
})

const detailDialog = reactive({
  visible: false,
  channel: 'email',
  item: null
})

let emailLoadSeq = 0
let smsLoadSeq = 0

const emailScopeOptions = [
  { value: 'SUBSCRIBER', label: 'Subscriber' },
  { value: 'JOB_ORDER', label: 'Job Order' },
  { value: 'SERVICE_ORDER', label: 'Service Order' },
  { value: 'GENERAL', label: 'General' }
]

const smsScopeOptions = [
  { value: 'SERVICE_ORDER', label: 'Service Order' },
  { value: 'SUBSCRIBER', label: 'Subscriber' },
  { value: 'GENERAL', label: 'General' }
]

const emailCategoryOptions = [
  { value: 'CUSTOMER', label: 'Customer Email' },
  { value: 'CONTRACT', label: 'Contract PDF' },
  { value: 'GENERAL', label: 'General Email' }
]

const emailGatewayLabel = computed(() => {
  if (!emailStatus.value) return ''
  if (!emailStatus.value.enabled) return 'Email: Disabled'
  return `Email: Live (${formatEmailProviderLabel(emailStatus.value.provider)})`
})

const emailAllowlistBadgeLabel = computed(() =>
  emailStatus.value?.allowManualRecipientOverride
    ? 'Email Allowlist (Popup Test Enabled)'
    : 'Email Allowlist Active'
)

const smsGatewayLabel = computed(() => {
  if (!smsStatus.value) return ''
  const provider = smsStatus.value.provider || 'SMS'
  if (!smsStatus.value.enabled) return `SMS: Disabled (${provider})`
  if (smsStatus.value.dryRun) return `SMS: Dry-Run (${provider})`
  return `SMS: Live (${provider})`
})

const activeFilters = computed(() => (activeChannel.value === 'email' ? emailFilters : smsFilters))
const activeScopeOptions = computed(() => (activeChannel.value === 'email' ? emailScopeOptions : smsScopeOptions))
const activeStatusOptions = computed(() =>
  activeChannel.value === 'email' ? EMAIL_STATUS_FILTER_OPTIONS : SMS_STATUS_FILTER_OPTIONS
)
const activeLoadError = computed(() => (activeChannel.value === 'email' ? emailError.value : smsError.value))
const activeTotalCount = computed(() =>
  activeChannel.value === 'email' ? emailPagination.total : smsPagination.total
)
const activeSentTodayCount = computed(() =>
  activeChannel.value === 'email'
    ? Number(emailStatus.value?.sentTodayCount ?? 0)
    : Number(smsStatus.value?.sentTodayCount ?? 0)
)
const activeItems = computed(() => (activeChannel.value === 'email' ? emailLogs.value : smsLogs.value))
const pageOutcomes = computed(() => summarizeMessageOutcomes(activeItems.value))

const hasActiveFilters = computed(() => {
  const f = activeFilters.value
  return Boolean(
    f.entityType ||
    f.status ||
    (activeChannel.value === 'email' && f.category) ||
    f.fromDate ||
    f.toDate ||
    f.search.trim()
  )
})

const detailStatusMeta = computed(() =>
  getDeliveryStatusMeta(detailDialog.item?.status)
)

const detailMessageBody = computed(() => {
  const item = detailDialog.item
  if (!item) return ''
  if (detailDialog.channel === 'email') {
    return item.bodyText || item.bodyPreview || '(No body recorded)'
  }
  return item.messageBody || '(No message recorded)'
})

const loadStatuses = async () => {
  const [emailRes, smsRes] = await Promise.allSettled([
    EmailService.getStatus(),
    SmsService.getStatus()
  ])

  if (emailRes.status === 'fulfilled') {
    emailStatus.value = unwrapApiPayload(emailRes.value)
  }
  if (smsRes.status === 'fulfilled') {
    smsStatus.value = unwrapApiPayload(smsRes.value)
  }
}

const loadEmailLogs = async ({ countOnly = false } = {}) => {
  const seq = ++emailLoadSeq
  if (!countOnly) {
    loadingEmail.value = true
    emailError.value = ''
  }

  try {
    const raw = await EmailService.getLogs({
      pageNumber: countOnly ? 1 : emailPagination.pageNumber,
      pageSize: countOnly ? 1 : emailPagination.pageSize,
      entityType: emailFilters.entityType || undefined,
      status: emailFilters.status || undefined,
      category: emailFilters.category || undefined,
      fromDate: emailFilters.fromDate || undefined,
      toDate: emailFilters.toDate || undefined,
      search: emailFilters.search.trim() || undefined
    })
    if (seq !== emailLoadSeq) return
    const res = unwrapApiPayload(raw)
    const items = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
    emailPagination.total = Number(res?.totalCount ?? items.length) || 0
    if (!countOnly) {
      emailLogs.value = items
      emailLoaded.value = true
    }
  } catch (err) {
    if (seq !== emailLoadSeq || countOnly) return
    emailLogs.value = []
    emailError.value = err?.status === 503
      ? 'Email history table is not initialized yet (Sql/009_email_logs.sql).'
      : (err?.message || 'Unable to load email history.')
  } finally {
    if (!countOnly && seq === emailLoadSeq) {
      loadingEmail.value = false
    }
  }
}

const loadSmsLogs = async ({ countOnly = false } = {}) => {
  const seq = ++smsLoadSeq
  if (!countOnly) {
    loadingSms.value = true
    smsError.value = ''
  }

  try {
    const raw = await SmsService.getLogs({
      pageNumber: countOnly ? 1 : smsPagination.pageNumber,
      pageSize: countOnly ? 1 : smsPagination.pageSize,
      entityType: smsFilters.entityType || undefined,
      status: smsFilters.status || undefined,
      fromDate: smsFilters.fromDate || undefined,
      toDate: smsFilters.toDate || undefined,
      search: smsFilters.search.trim() || undefined
    })
    if (seq !== smsLoadSeq) return
    const res = unwrapApiPayload(raw)
    const items = Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
    smsPagination.total = Number(res?.totalCount ?? items.length) || 0
    if (!countOnly) {
      smsLogs.value = items
      smsLoaded.value = true
    }
  } catch (err) {
    if (seq !== smsLoadSeq || countOnly) return
    smsLogs.value = []
    smsError.value = err?.status === 503
      ? 'SMS history table is not initialized yet (Sql/008_sms_messaging.sql).'
      : (err?.message || 'Unable to load SMS history.')
  } finally {
    if (!countOnly && seq === smsLoadSeq) {
      loadingSms.value = false
    }
  }
}

const reloadActiveFromFirstPage = () => {
  if (activeChannel.value === 'email') {
    emailPagination.pageNumber = 1
    return loadEmailLogs()
  }
  smsPagination.pageNumber = 1
  return loadSmsLogs()
}

const resetActiveFilters = () => {
  if (activeChannel.value === 'email') {
    emailFilters.entityType = null
    emailFilters.status = null
    emailFilters.category = null
    emailFilters.fromDate = ''
    emailFilters.toDate = ''
    emailFilters.search = ''
  } else {
    smsFilters.entityType = null
    smsFilters.status = null
    smsFilters.fromDate = ''
    smsFilters.toDate = ''
    smsFilters.search = ''
  }
  reloadActiveFromFirstPage()
}

const onEmailPage = (event) => {
  emailPagination.pageNumber = Number(event?.page ?? 0) + 1
  emailPagination.pageSize = Number(event?.rows ?? 20)
  loadEmailLogs()
}

const onSmsPage = (event) => {
  smsPagination.pageNumber = Number(event?.page ?? 0) + 1
  smsPagination.pageSize = Number(event?.rows ?? 20)
  loadSmsLogs()
}

const switchChannel = (channel) => {
  const targetPath = channel === 'sms' ? '/communications/sms-history' : '/communications/email-history'
  if (route.path !== targetPath) {
    router.replace(targetPath)
  } else if (activeChannel.value !== channel) {
    activeChannel.value = channel
  }
}

const openDetails = (channel, item) => {
  detailDialog.channel = channel
  detailDialog.item = item
  detailDialog.visible = true
}

const reloadAll = async () => {
  refreshingAll.value = true
  try {
    await Promise.allSettled([
      loadStatuses(),
      activeChannel.value === 'email' ? loadEmailLogs() : loadSmsLogs(),
      activeChannel.value === 'email'
        ? loadSmsLogs({ countOnly: true })
        : loadEmailLogs({ countOnly: true })
    ])
  } finally {
    refreshingAll.value = false
  }
}

watch(
  () => [route.path, route.meta?.channel],
  () => {
    const nextChannel = resolveChannelFromRoute(route)
    activeChannel.value = nextChannel
    if (nextChannel === 'email' && (!emailLoaded.value || (emailPagination.total > 0 && emailLogs.value.length === 0))) {
      loadEmailLogs()
    } else if (nextChannel === 'sms' && (!smsLoaded.value || (smsPagination.total > 0 && smsLogs.value.length === 0))) {
      loadSmsLogs()
    }
  }
)

onMounted(() => {
  reloadAll()
})
</script>
