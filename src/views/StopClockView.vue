<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-stop-clock">
    <!-- Header -->
    <div class="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-3 sfa-tracker-stop-clock-header">
      <div class="d-flex align-items-start gap-2.5 min-w-0">
        <Button
          v-if="isRecordMode && originReturnTo"
          type="button"
          icon="pi pi-arrow-left"
          :label="goBackButtonLabel"
          size="small"
          outlined
          class="flex-shrink-0 sfa-tracker-stop-clock-back-btn"
          @click="goBackToOriginRecord"
        />
        <div class="min-w-0">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <h1 class="fs-3 fw-bold text-body mb-0">
              {{ isRecordMode ? 'Record Stop Clock History' : 'Stop Clock' }}
            </h1>
            <span
              v-if="isRecordMode"
              class="badge rounded-pill border"
              :class="entityBadgeClass(focusedEntityType)"
            >
              {{ formatWorkClockEntityLabel(focusedEntityType) }} #{{ focusedEntityId }}
            </span>
          </div>
          <p class="small text-secondary mt-1 mb-0">
            <template v-if="isRecordMode">
              <span v-if="orderSummary?.customerName" class="fw-medium text-body">{{ orderSummary.customerName }}</span>
              <span v-if="orderSummary?.customerName && orderSummary?.orderReference"> &middot; </span>
              <span v-if="orderSummary?.orderReference" class="font-monospace">Ref {{ orderSummary.orderReference }}</span>
              <span v-if="!orderSummary?.customerName && !orderSummary?.orderReference">
                Work clock sessions, active timers, and pause reasons for this record.
              </span>
            </template>
            <template v-else>
              Track Job Order and Service Order stop clock history, live running timers, and pause reasons.
            </template>
          </p>
        </div>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
        <Button
          v-if="isRecordMode && !originReturnTo && canOpenOrder(focusedEntityType)"
          type="button"
          icon="pi pi-external-link"
          :label="`Open ${formatWorkClockEntityShortLabel(focusedEntityType)} #${focusedEntityId}`"
          severity="secondary"
          outlined
          size="small"
          class="sfa-tracker-stop-clock-open-order-btn"
          @click="openFocusedOrderRecord"
        />
        <Button
          v-if="isRecordMode"
          type="button"
          icon="pi pi-list"
          label="All JO & SO Clocks"
          severity="secondary"
          outlined
          size="small"
          class="sfa-tracker-stop-clock-all-btn"
          @click="exitRecordMode"
        />
        <Button
          type="button"
          icon="pi pi-refresh"
          label="Refresh"
          severity="secondary"
          outlined
          size="small"
          :loading="activeLoading"
          @click="refreshActiveMode"
        />
      </div>
    </div>

    <!-- Focused Record Mode -->
    <template v-if="isRecordMode">
      <div
        v-if="recordError"
        class="alert alert-danger py-2 px-3 mb-0 small rounded-3 d-flex align-items-center justify-content-between gap-2"
        role="alert"
      >
        <div class="d-flex align-items-center gap-2">
          <i class="pi pi-exclamation-circle flex-shrink-0" aria-hidden="true"></i>
          <span>{{ recordError }}</span>
        </div>
        <Button type="button" label="Retry" size="small" severity="danger" outlined @click="fetchRecordClocks" />
      </div>

      <!-- Summary Card -->
      <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3 sfa-tracker-stop-clock-record-summary">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span
              class="badge rounded-pill border d-inline-flex align-items-center gap-1.5"
              :class="recordHeaderBadge.badgeClass"
            >
              <span
                v-if="recordHeaderBadge.isRunning"
                class="rounded-circle bg-success sfa-clock-pulse-dot"
                aria-hidden="true"
              ></span>
              <i v-else :class="['pi', recordHeaderBadge.icon]" style="font-size: 0.72rem;" aria-hidden="true"></i>
              <span>{{ recordHeaderBadge.label }}</span>
            </span>
            <span
              v-if="orderSummary?.orderStatus"
              class="badge rounded-pill bg-body-tertiary text-body border small"
            >
              Order Status: {{ orderSummary.orderStatus }}
            </span>
          </div>

          <div class="d-flex align-items-center gap-2">
            <label for="stop-clock-include-cancelled" class="small text-secondary mb-0 cursor-pointer">
              Include cancelled
            </label>
            <ToggleSwitch
              v-model="includeCancelled"
              input-id="stop-clock-include-cancelled"
              @update:model-value="fetchRecordClocks"
            />
          </div>
        </div>

        <div class="row g-2.5">
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2.5 bg-body-tertiary bg-opacity-50 h-100">
              <div class="text-secondary" style="font-size: 0.75rem;">Completed Time</div>
              <div class="fs-5 fw-bold text-body font-monospace mt-0.5">
                {{ formatClockDuration(orderSummary?.totalCompletedSeconds ?? 0) }}
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2.5 bg-body-tertiary bg-opacity-50 h-100">
              <div class="text-secondary" style="font-size: 0.75rem;">Total Elapsed</div>
              <div
                class="fs-5 fw-bold font-monospace mt-0.5"
                :class="orderSummary?.hasActiveClock ? 'text-success' : 'text-body'"
              >
                {{ formatClockDuration(recordTotalElapsedSeconds) }}
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2.5 bg-body-tertiary bg-opacity-50 h-100">
              <div class="text-secondary" style="font-size: 0.75rem;">Sessions</div>
              <div class="fs-5 fw-bold text-body mt-0.5">
                {{ orderSummary?.sessionCount ?? 0 }}
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2.5 bg-body-tertiary bg-opacity-50 h-100">
              <div class="text-secondary" style="font-size: 0.75rem;">First Start / Latest Stop</div>
              <div class="small fw-semibold text-body mt-1 text-truncate" :title="formatManilaDateTime(orderSummary?.firstStartedAtUtc)">
                Start: {{ formatManilaDateTime(orderSummary?.firstStartedAtUtc) }}
              </div>
              <div class="text-secondary text-truncate" style="font-size: 0.74rem;" :title="formatManilaDateTime(orderSummary?.latestStoppedAtUtc)">
                Stop: {{ formatManilaDateTime(orderSummary?.latestStoppedAtUtc) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Record Sessions Table -->
      <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3">
        <div class="d-flex align-items-center justify-content-between gap-2">
          <div class="fw-bold small text-body d-flex align-items-center gap-2">
            <i class="pi pi-stopwatch text-warning" aria-hidden="true"></i>
            <span>Clock Sessions ({{ recordSessions.length }})</span>
          </div>
        </div>

        <DataTable
          :value="recordSessions"
          :loading="recordLoading"
          data-key="id"
          scrollable
          scroll-height="58vh"
          size="small"
          class="sfa-stop-clock-record-table"
        >
          <template #empty>
            <div class="p-5 text-center text-secondary small d-flex flex-column align-items-center gap-2">
              <i class="pi pi-stopwatch" style="font-size: 1.75rem; opacity: 0.45;" aria-hidden="true"></i>
              <div>
                {{ recordLoading ? 'Loading stop clock sessions...' : 'No stop clock sessions recorded for this order yet.' }}
              </div>
              <Button
                v-if="originReturnTo && !recordLoading"
                type="button"
                icon="pi pi-arrow-left"
                :label="goBackButtonLabel"
                size="small"
                outlined
                class="mt-1"
                @click="goBackToOriginRecord"
              />
            </div>
          </template>

          <Column header="Session" style="min-width: 6rem;">
            <template #body="{ data }">
              <span class="font-monospace small fw-semibold text-body">#{{ data.id }}</span>
            </template>
          </Column>

          <Column header="Technician" style="min-width: 12rem;">
            <template #body="{ data }">
              <div class="small fw-medium text-body text-truncate" style="max-width: 13rem;">
                {{ formatClockActor(data).primary }}
              </div>
              <div v-if="formatClockActor(data).secondary" class="text-secondary text-truncate" style="font-size: 0.72rem; max-width: 13rem;">
                {{ formatClockActor(data).secondary }}
              </div>
            </template>
          </Column>

          <Column header="Clock Status" style="min-width: 8rem;">
            <template #body="{ data }">
              <span
                class="badge rounded-pill border d-inline-flex align-items-center gap-1"
                :class="formatWorkClockStatus(data.status).badgeClass"
              >
                <i :class="['pi', formatWorkClockStatus(data.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ formatWorkClockStatus(data.status).label }}</span>
              </span>
            </template>
          </Column>

          <Column header="Started" style="min-width: 11.5rem;">
            <template #body="{ data }">
              <div :title="formatManilaDateTime(data.startedAtUtc, { includeSeconds: true })">
                <div class="small fw-medium text-body">{{ formatRelativeTime(data.startedAtUtc, { now: nowTick }) }}</div>
                <div class="text-secondary" style="font-size: 0.72rem;">{{ formatManilaDateTime(data.startedAtUtc) }}</div>
              </div>
            </template>
          </Column>

          <Column header="Stopped" style="min-width: 11.5rem;">
            <template #body="{ data }">
              <span v-if="formatWorkClockStatus(data.status).isRunning" class="badge rounded-pill bg-success bg-opacity-10 text-success border border-success border-opacity-25">
                Running...
              </span>
              <div v-else-if="data.stoppedAtUtc" :title="formatManilaDateTime(data.stoppedAtUtc, { includeSeconds: true })">
                <div class="small fw-medium text-body">{{ formatRelativeTime(data.stoppedAtUtc, { now: nowTick }) }}</div>
                <div class="text-secondary" style="font-size: 0.72rem;">{{ formatManilaDateTime(data.stoppedAtUtc) }}</div>
              </div>
              <span v-else class="small text-secondary">-</span>
            </template>
          </Column>

          <Column header="Duration" style="min-width: 8.5rem;">
            <template #body="{ data }">
              <div
                class="font-monospace small fw-semibold"
                :class="formatWorkClockStatus(data.status).isRunning ? 'text-success' : 'text-body'"
              >
                {{ formatClockTimer(computeLiveElapsedSeconds(data, nowTick)) }}
              </div>
              <div class="text-secondary" style="font-size: 0.72rem;">
                {{ formatClockDuration(computeLiveElapsedSeconds(data, nowTick)) }}
              </div>
            </template>
          </Column>

          <Column header="Pause Reason & Notes" style="min-width: 15rem;">
            <template #body="{ data }">
              <div v-if="data.pauseReason" class="small fw-medium text-body">
                <span class="badge bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25 me-1">
                  {{ data.pauseReason }}
                </span>
              </div>
              <div v-if="data.startNotes" class="text-secondary small mt-0.5 text-break">
                <strong>Start:</strong> {{ data.startNotes }}
              </div>
              <div v-if="data.stopNotes" class="text-secondary small mt-0.5 text-break">
                <strong>Stop:</strong> {{ data.stopNotes }}
              </div>
              <span v-if="!data.pauseReason && !data.startNotes && !data.stopNotes" class="small text-secondary">-</span>
            </template>
          </Column>

          <Column header="Source" style="min-width: 8.5rem;">
            <template #body="{ data }">
              <span class="badge rounded-pill bg-body-tertiary text-body border small">
                {{ formatWorkClockSource(data.source) }}
              </span>
            </template>
          </Column>
        </DataTable>
      </div>
    </template>

    <!-- Global Mode: All JO & SO Stop Clocks -->
    <template v-else>
      <div
        v-if="historyState.error || activeState.error"
        class="alert alert-danger py-2 px-3 mb-0 small rounded-3 d-flex align-items-center justify-content-between gap-2"
        role="alert"
      >
        <div class="d-flex align-items-center gap-2">
          <i class="pi pi-exclamation-circle flex-shrink-0" aria-hidden="true"></i>
          <span>{{ historyState.error || activeState.error }}</span>
        </div>
        <Button type="button" label="Retry" size="small" severity="danger" outlined @click="refreshActiveMode" />
      </div>

      <!-- KPI Summary Strip -->
      <div class="row g-3 sfa-tracker-stop-clock-kpis">
        <div class="col-6 col-lg-3">
          <button
            type="button"
            class="card border shadow-sm rounded-4 bg-body p-3 w-100 text-start sfa-stop-clock-kpi-card"
            :class="{ 'border-success bg-success bg-opacity-10': selectedStatus === 'RUNNING' }"
            @click="toggleRunningStatusFilter"
          >
            <div class="d-flex align-items-center justify-content-between gap-2">
              <span class="small text-secondary fw-semibold">Active Running</span>
              <span
                v-if="activeState.activeCount > 0"
                class="rounded-circle bg-success sfa-clock-pulse-dot"
                aria-hidden="true"
              ></span>
              <i v-else class="pi pi-play-circle text-secondary" aria-hidden="true"></i>
            </div>
            <div class="fs-4 fw-bold text-body mt-1">{{ activeState.activeCount }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">
              {{ selectedStatus === 'RUNNING' ? 'Filtering running clocks' : 'Click to filter running' }}
            </div>
          </button>
        </div>

        <div class="col-6 col-lg-3">
          <div class="card border shadow-sm rounded-4 bg-body p-3 h-100">
            <div class="d-flex align-items-center justify-content-between gap-2">
              <span class="small text-secondary fw-semibold">Matching Sessions</span>
              <i class="pi pi-list text-primary" aria-hidden="true"></i>
            </div>
            <div class="fs-4 fw-bold text-body mt-1">{{ historyState.totalCount }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">Paged work clock entries</div>
          </div>
        </div>

        <div class="col-6 col-lg-3">
          <div class="card border shadow-sm rounded-4 bg-body p-3 h-100">
            <div class="d-flex align-items-center justify-content-between gap-2">
              <span class="small text-secondary fw-semibold">Logged Duration</span>
              <i class="pi pi-stopwatch text-warning" aria-hidden="true"></i>
            </div>
            <div class="fs-4 fw-bold text-body font-monospace mt-1">
              {{ formatClockDuration(historyState.totalDurationSeconds) }}
            </div>
            <div class="text-secondary" style="font-size: 0.72rem;">Completed duration in filter</div>
          </div>
        </div>

        <div class="col-6 col-lg-3">
          <div class="card border shadow-sm rounded-4 bg-body p-3 h-100">
            <div class="d-flex align-items-center justify-content-between gap-2">
              <span class="small text-secondary fw-semibold">Order Scope</span>
              <i class="pi pi-filter text-info" aria-hidden="true"></i>
            </div>
            <div class="fs-5 fw-bold text-body mt-1">{{ scopeLabel }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">Switch via JO / SO tabs below</div>
          </div>
        </div>
      </div>

      <!-- Live Running Timers Strip -->
      <div
        v-if="activeState.items.length > 0"
        class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-2.5 sfa-tracker-stop-clock-active-strip"
      >
        <div class="d-flex align-items-center justify-content-between gap-2">
          <div class="d-flex align-items-center gap-2">
            <span class="rounded-circle bg-success sfa-clock-pulse-dot" aria-hidden="true"></span>
            <span class="small fw-bold text-uppercase text-secondary">Live Running Timers ({{ activeState.items.length }})</span>
          </div>
        </div>

        <div class="row g-2">
          <div v-for="item in activeState.items" :key="item.id || item.sessionUid" class="col-12 col-md-6 col-xl-4">
            <div class="border rounded-3 p-2.5 bg-body-tertiary bg-opacity-50 d-flex flex-column gap-2 h-100">
              <div class="d-flex align-items-start justify-content-between gap-2">
                <div class="min-w-0">
                  <div class="d-flex align-items-center gap-1.5 flex-wrap">
                    <span class="badge rounded-pill border" :class="entityBadgeClass(item.entityType)">
                      {{ formatWorkClockEntityShortLabel(item.entityType) }} #{{ item.entityId }}
                    </span>
                    <span v-if="item.orderReference" class="small font-monospace text-secondary">
                      {{ item.orderReference }}
                    </span>
                  </div>
                  <div class="small fw-semibold text-body text-truncate mt-1">
                    {{ item.customerName || 'Unknown Customer' }}
                  </div>
                  <div class="text-secondary text-truncate" style="font-size: 0.74rem;">
                    {{ formatClockActor(item).primary }}
                  </div>
                </div>
                <div class="text-end flex-shrink-0">
                  <div class="font-monospace fw-bold text-success small">
                    {{ formatClockTimer(computeLiveElapsedSeconds(item, nowTick)) }}
                  </div>
                  <div class="text-secondary" style="font-size: 0.7rem;">
                    Started {{ formatRelativeTime(item.startedAtUtc, { now: nowTick }) }}
                  </div>
                </div>
              </div>

              <div class="d-flex align-items-center justify-content-end gap-1.5 pt-1 border-top">
                <Button
                  type="button"
                  label="History"
                  icon="pi pi-stopwatch"
                  size="small"
                  outlined
                  @click="focusRecord(item)"
                />
                <Button
                  v-if="canOpenOrder(item.entityType)"
                  type="button"
                  label="Open Record"
                  icon="pi pi-external-link"
                  size="small"
                  severity="secondary"
                  outlined
                  @click="openOrderRecord(item)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Filters & History Table Card -->
      <div class="card shadow-sm border-0 rounded-4 overflow-hidden bg-body p-3 d-flex flex-column gap-3 sfa-tracker-stop-clock-card">
        <div class="d-flex flex-column gap-2.5 pb-2 border-bottom sfa-tracker-stop-clock-filters">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <!-- Entity Type Filter Pills -->
            <div class="d-flex align-items-center gap-2 flex-wrap">
              <button
                v-for="tab in entityTabs"
                :key="tab.value || 'all'"
                type="button"
                class="btn btn-sm d-inline-flex align-items-center gap-1.5 rounded-pill px-3 py-1 fw-medium text-nowrap"
                :class="selectedEntityType === tab.value ? 'btn-primary shadow-xs text-white' : 'btn-light border text-secondary bg-body-tertiary'"
                @click="setEntityTypeFilter(tab.value)"
              >
                <i :class="['pi', tab.icon]" style="font-size: 0.8rem;" aria-hidden="true"></i>
                <span>{{ tab.label }}</span>
              </button>
            </div>

            <button
              v-if="activeFilterCount > 0"
              type="button"
              class="btn btn-sm btn-outline-danger border-dashed rounded-3 d-inline-flex align-items-center gap-1.5 px-2.5 py-1 small shadow-xs"
              @click="clearAllFilters"
            >
              <i class="pi pi-filter-slash" style="font-size: 0.75rem;" aria-hidden="true"></i>
              <span>Reset ({{ activeFilterCount }})</span>
            </button>
          </div>

          <div class="row g-2 align-items-center">
            <div class="col-6 col-md-3 col-xl-2">
              <Select
                v-model="selectedStatus"
                :options="statusSelectOptions"
                option-label="label"
                option-value="value"
                placeholder="All Statuses"
                show-clear
                size="small"
                class="w-100"
                aria-label="Filter by clock status"
              />
            </div>

            <div class="col-6 col-md-4 col-xl-3">
              <Select
                v-model="selectedUserId"
                :options="technicianOptions"
                option-label="label"
                option-value="value"
                :filter-fields="['label', 'email', 'username']"
                placeholder="All Technicians"
                filter-placeholder="Search technician"
                filter
                show-clear
                size="small"
                class="w-100"
                aria-label="Filter by technician"
              />
            </div>

            <div class="col-12 col-md-5 col-xl-3">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-body border-end-0 text-secondary">
                  <i class="pi pi-search" style="font-size: 0.75rem;" aria-hidden="true"></i>
                </span>
                <input
                  v-model="searchInput"
                  type="text"
                  class="form-control border-start-0 shadow-none"
                  placeholder="Search order, customer, tech, reason..."
                  aria-label="Search stop clock history"
                />
                <button
                  v-if="searchInput"
                  type="button"
                  class="btn btn-outline-secondary"
                  aria-label="Clear search"
                  @click="searchInput = ''"
                >
                  <i class="pi pi-times" style="font-size: 0.72rem;" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <div class="col-12 col-xl-4 d-flex flex-wrap align-items-center gap-2">
              <div class="d-flex align-items-center gap-1.5">
                <span class="small text-secondary fw-semibold text-nowrap">From:</span>
                <DatePicker
                  ref="fromDatePicker"
                  v-model="fromDate"
                  show-icon
                  icon-display="input"
                  size="small"
                  date-format="yy-mm-dd"
                  placeholder="From Date"
                  class="date-filter-picker"
                  @update:model-value="onManualDateChange"
                />
              </div>
              <div class="d-flex align-items-center gap-1.5">
                <span class="small text-secondary fw-semibold text-nowrap">To:</span>
                <DatePicker
                  v-model="toDate"
                  show-icon
                  icon-display="input"
                  size="small"
                  date-format="yy-mm-dd"
                  placeholder="To Date"
                  class="date-filter-picker"
                  @update:model-value="onManualDateChange"
                />
              </div>
            </div>
          </div>

          <div class="d-flex align-items-center gap-1.5 flex-wrap">
            <button
              v-for="preset in DATE_PRESETS"
              :key="preset.id"
              type="button"
              class="btn-date-preset"
              :class="{ 'active': selectedDatePreset === preset.id }"
              @click="applyDatePreset(preset.id)"
            >
              {{ preset.label }}
            </button>
          </div>
        </div>

        <!-- History DataTable -->
        <DataTable
          :value="historyState.items"
          :loading="historyState.loading"
          :lazy="true"
          :paginator="true"
          :rows="pageSize"
          :first="(pageNumber - 1) * pageSize"
          :total-records="historyState.totalCount"
          :rows-per-page-options="[25, 50, 100]"
          data-key="id"
          scrollable
          scroll-height="60vh"
          size="small"
          class="sfa-stop-clock-history-table"
          @page="onHistoryPage"
        >
          <template #empty>
            <div class="p-5 text-center text-secondary small">
              <i class="pi pi-stopwatch d-block mb-2" style="font-size: 1.75rem; opacity: 0.45;" aria-hidden="true"></i>
              {{ historyState.loading ? 'Loading stop clock history...' : 'No stop clock sessions match your filters.' }}
            </div>
          </template>

          <Column header="Order" style="min-width: 11rem;">
            <template #body="{ data }">
              <button
                type="button"
                class="btn btn-link btn-sm p-0 text-start text-decoration-none"
                @click="focusRecord(data)"
              >
                <div class="d-flex align-items-center gap-1.5">
                  <span class="badge rounded-pill border" :class="entityBadgeClass(data.entityType)">
                    {{ formatWorkClockEntityShortLabel(data.entityType) }} #{{ data.entityId }}
                  </span>
                </div>
                <div v-if="data.orderReference" class="font-monospace text-secondary mt-0.5" style="font-size: 0.72rem;">
                  {{ data.orderReference }}
                </div>
              </button>
            </template>
          </Column>

          <Column header="Customer & Status" style="min-width: 12rem;">
            <template #body="{ data }">
              <div class="small fw-medium text-body text-truncate" style="max-width: 13rem;">
                {{ data.customerName || '-' }}
              </div>
              <div v-if="data.orderStatus" class="text-secondary" style="font-size: 0.72rem;">
                {{ data.orderStatus }}
              </div>
            </template>
          </Column>

          <Column header="Technician" style="min-width: 12rem;">
            <template #body="{ data }">
              <div class="small fw-medium text-body text-truncate" style="max-width: 13rem;">
                {{ formatClockActor(data).primary }}
              </div>
              <div v-if="formatClockActor(data).secondary" class="text-secondary text-truncate" style="font-size: 0.72rem; max-width: 13rem;">
                {{ formatClockActor(data).secondary }}
              </div>
            </template>
          </Column>

          <Column header="Clock Status" style="min-width: 8rem;">
            <template #body="{ data }">
              <span
                class="badge rounded-pill border d-inline-flex align-items-center gap-1"
                :class="formatWorkClockStatus(data.status).badgeClass"
              >
                <i :class="['pi', formatWorkClockStatus(data.status).icon]" style="font-size: 0.68rem;" aria-hidden="true"></i>
                <span>{{ formatWorkClockStatus(data.status).label }}</span>
              </span>
            </template>
          </Column>

          <Column header="Started" style="min-width: 11.5rem;">
            <template #body="{ data }">
              <div :title="formatManilaDateTime(data.startedAtUtc, { includeSeconds: true })">
                <div class="small fw-medium text-body">{{ formatRelativeTime(data.startedAtUtc, { now: nowTick }) }}</div>
                <div class="text-secondary" style="font-size: 0.72rem;">{{ formatManilaDateTime(data.startedAtUtc) }}</div>
              </div>
            </template>
          </Column>

          <Column header="Stopped" style="min-width: 11.5rem;">
            <template #body="{ data }">
              <span v-if="formatWorkClockStatus(data.status).isRunning" class="badge rounded-pill bg-success bg-opacity-10 text-success border border-success border-opacity-25">
                Running...
              </span>
              <div v-else-if="data.stoppedAtUtc" :title="formatManilaDateTime(data.stoppedAtUtc, { includeSeconds: true })">
                <div class="small fw-medium text-body">{{ formatRelativeTime(data.stoppedAtUtc, { now: nowTick }) }}</div>
                <div class="text-secondary" style="font-size: 0.72rem;">{{ formatManilaDateTime(data.stoppedAtUtc) }}</div>
              </div>
              <span v-else class="small text-secondary">-</span>
            </template>
          </Column>

          <Column header="Duration" style="min-width: 8.5rem;">
            <template #body="{ data }">
              <div
                class="font-monospace small fw-semibold"
                :class="formatWorkClockStatus(data.status).isRunning ? 'text-success' : 'text-body'"
              >
                {{ formatClockTimer(computeLiveElapsedSeconds(data, nowTick)) }}
              </div>
              <div class="text-secondary" style="font-size: 0.72rem;">
                {{ formatClockDuration(computeLiveElapsedSeconds(data, nowTick)) }}
              </div>
            </template>
          </Column>

          <Column header="Reason / Notes" style="min-width: 14rem;">
            <template #body="{ data }">
              <div v-if="data.pauseReason" class="small">
                <span class="badge bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25">
                  {{ data.pauseReason }}
                </span>
              </div>
              <div v-if="data.startNotes" class="text-secondary small mt-0.5 text-break">
                <strong>Start:</strong> {{ data.startNotes }}
              </div>
              <div v-if="data.stopNotes" class="text-secondary small mt-0.5 text-break">
                <strong>Stop:</strong> {{ data.stopNotes }}
              </div>
              <span v-if="!data.pauseReason && !data.startNotes && !data.stopNotes" class="small text-secondary">-</span>
            </template>
          </Column>

          <Column header="Source" style="min-width: 8.5rem;">
            <template #body="{ data }">
              <span class="badge rounded-pill bg-body-tertiary text-body border small">
                {{ formatWorkClockSource(data.source) }}
              </span>
            </template>
          </Column>

          <Column header="Actions" style="width: 5.5rem;" align-frozen="right" frozen class="frozen-actions-col">
            <template #body="{ data }">
              <div class="d-flex align-items-center justify-content-center gap-1">
                <Button
                  type="button"
                  icon="pi pi-stopwatch"
                  severity="warn"
                  text
                  rounded
                  size="small"
                  v-tooltip.top="'View Record Clock History'"
                  aria-label="View Record Clock History"
                  @click="focusRecord(data)"
                />
                <Button
                  v-if="canOpenOrder(data.entityType)"
                  type="button"
                  icon="pi pi-external-link"
                  severity="secondary"
                  text
                  rounded
                  size="small"
                  v-tooltip.top="'Open Record'"
                  aria-label="Open Record"
                  @click="openOrderRecord(data)"
                />
              </div>
            </template>
          </Column>
        </DataTable>
      </div>
    </template>
  </div>
</template>

<script setup>
// Gene - Dec, 14, 2026: Stop Clock view for Job Orders and Service Orders backed by /api/v2/WorkClocks
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import DatePicker from 'primevue/datepicker'
import Select from 'primevue/select'
import ToggleSwitch from 'primevue/toggleswitch'
import { useUserStore } from '../stores/users'
import { canAccess } from '../composables/usePermissions'
import { useListDateFilters } from '../composables/useListDateStatusFilters'
import { DATE_PRESETS } from '../utils/dateRangePresets'
import { formatManilaDateTime, formatRelativeTime } from '../utils/auditTrail'
import {
  getActiveWorkClocks,
  getOrderWorkClocks,
  getWorkClockHistory
} from '../services/workClocks'
import {
  WORK_CLOCK_STATUSES,
  buildOrderDetailRoute,
  buildReturnToOriginRecordRoute,
  computeLiveElapsedSeconds,
  formatClockDuration,
  formatClockTimer,
  formatWorkClockEntityLabel,
  formatWorkClockEntityShortLabel,
  formatWorkClockSource,
  formatWorkClockStatus,
  normalizeWorkClockEntityType,
  sanitizeReturnToPath
} from '../utils/workClocks'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const focusedEntityType = computed(() => normalizeWorkClockEntityType(route.query.entityType))
const focusedEntityId = computed(() => String(route.query.entityId ?? '').trim())
const isRecordMode = computed(() => Boolean(focusedEntityType.value && focusedEntityId.value))
const originReturnTo = computed(() => sanitizeReturnToPath(route.query.returnTo))

const canOpenJobOrders = computed(() => canAccess('job-orders.all'))
const canOpenServiceOrders = computed(() => canAccess('service-orders.all'))
const canOpenOrder = (entityType) => {
  const norm = normalizeWorkClockEntityType(entityType)
  if (norm === 'JOB_ORDER') return canOpenJobOrders.value
  if (norm === 'SERVICE_ORDER') return canOpenServiceOrders.value
  return false
}

const goBackButtonLabel = computed(() => {
  const short = formatWorkClockEntityShortLabel(focusedEntityType.value)
  return short && focusedEntityId.value ? `Go Back (${short} #${focusedEntityId.value})` : 'Go Back'
})

// Focused Record State
const orderSummary = ref(null)
const recordLoading = ref(false)
const recordError = ref('')
const includeCancelled = ref(true)
let recordRequestSeq = 0

// Global Mode State
const activeState = ref({
  loading: false,
  error: '',
  activeCount: 0,
  items: []
})
const historyState = ref({
  loading: false,
  error: '',
  items: [],
  totalCount: 0,
  pageNumber: 1,
  pageSize: 25,
  totalPages: 0,
  totalDurationSeconds: 0
})

const selectedEntityType = ref('')
const selectedStatus = ref(null)
const selectedUserId = ref(null)
const searchInput = ref('')
const pageNumber = ref(1)
const pageSize = ref(25)

let activeRequestSeq = 0
let historyRequestSeq = 0
let searchDebounceTimer = null

const {
  fromDate,
  toDate,
  selectedDatePreset,
  fromDatePicker,
  applyDatePreset,
  onManualDateChange,
  resetDateFilters
} = useListDateFilters({ defaultPreset: '', mandatoryDate: false })

const nowTick = ref(Date.now())
let tickerInterval = null

const entityTabs = [
  { value: '', label: 'All (JO & SO)', icon: 'pi-stopwatch' },
  { value: 'JOB_ORDER', label: 'Job Orders', icon: 'pi-ticket' },
  { value: 'SERVICE_ORDER', label: 'Service Orders', icon: 'pi-wrench' }
]

const statusSelectOptions = WORK_CLOCK_STATUSES.map(code => ({
  label: formatWorkClockStatus(code).label,
  value: code
}))

const technicianOptions = computed(() => {
  const users = Array.isArray(userStore.users) ? userStore.users : []
  return users
    .filter(u => Number(u?.id) > 0)
    .map(u => {
      const fullName = [u.fname, u.mname, u.lname].filter(Boolean).join(' ').trim()
      const display = fullName || u.name || u.username || u.email || `User #${u.id}`
      const secondary = u.email || u.username || ''
      return {
        label: secondary && secondary !== display ? `${display} (${secondary})` : display,
        email: u.email || '',
        username: u.username || '',
        value: Number(u.id)
      }
    })
    .sort((a, b) => a.label.localeCompare(b.label))
})

const scopeLabel = computed(() => {
  if (selectedEntityType.value === 'JOB_ORDER') return 'Job Orders'
  if (selectedEntityType.value === 'SERVICE_ORDER') return 'Service Orders'
  return 'All JO & SO'
})

const activeFilterCount = computed(() => {
  let count = 0
  if (selectedEntityType.value) count++
  if (selectedStatus.value) count++
  if (selectedUserId.value !== null && selectedUserId.value !== undefined) count++
  if (searchInput.value.trim()) count++
  if (fromDate.value || toDate.value) count++
  return count
})

const activeLoading = computed(() =>
  isRecordMode.value
    ? recordLoading.value
    : (activeState.value.loading || historyState.value.loading)
)

const recordSessions = computed(() =>
  Array.isArray(orderSummary.value?.sessions) ? orderSummary.value.sessions : []
)

const recordTotalElapsedSeconds = computed(() => {
  const summary = orderSummary.value
  if (!summary) return 0
  const running = Array.isArray(summary.activeSessions)
    ? summary.activeSessions.filter(s => formatWorkClockStatus(s.status).isRunning)
    : []
  if (running.length > 0) {
    const runningElapsed = running.reduce((sum, s) => sum + computeLiveElapsedSeconds(s, nowTick.value), 0)
    return (Number(summary.totalCompletedSeconds) || 0) + runningElapsed
  }
  return Number(summary.totalElapsedSeconds ?? summary.totalCompletedSeconds ?? 0) || 0
})

const recordHeaderBadge = computed(() => {
  if (orderSummary.value?.hasActiveClock) {
    return formatWorkClockStatus('RUNNING')
  }
  if ((orderSummary.value?.sessionCount ?? 0) > 0) {
    return {
      value: 'STOPPED',
      label: 'Clock Stopped',
      badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
      icon: 'pi-check-circle',
      isRunning: false
    }
  }
  return {
    value: 'NONE',
    label: 'No Sessions',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
    icon: 'pi-clock',
    isRunning: false
  }
})

const hasAnyRunningClock = computed(() => {
  if (isRecordMode.value) {
    return Boolean(
      orderSummary.value?.hasActiveClock ||
      recordSessions.value.some(s => formatWorkClockStatus(s.status).isRunning)
    )
  }
  return (
    activeState.value.items.length > 0 ||
    historyState.value.items.some(s => formatWorkClockStatus(s.status).isRunning)
  )
})

const entityBadgeClass = (entityType) => {
  const norm = normalizeWorkClockEntityType(entityType)
  if (norm === 'JOB_ORDER') return 'bg-info bg-opacity-10 text-info border-info border-opacity-25'
  if (norm === 'SERVICE_ORDER') return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  return 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25'
}

const formatClockActor = (row) => {
  const primary = row?.userFullName || row?.username || row?.userEmail || (row?.userId ? `User #${row.userId}` : '-')
  const secondary = row?.userEmail && row.userEmail !== primary
    ? row.userEmail
    : (row?.username && row.username !== primary ? row.username : '')
  return { primary, secondary }
}

const fetchRecordClocks = async () => {
  if (!isRecordMode.value) return
  const seq = ++recordRequestSeq
  recordLoading.value = true
  recordError.value = ''
  try {
    const res = await getOrderWorkClocks(focusedEntityType.value, focusedEntityId.value, {
      includeCancelled: includeCancelled.value
    })
    if (seq !== recordRequestSeq) return
    orderSummary.value = res
  } catch (err) {
    if (seq !== recordRequestSeq) return
    orderSummary.value = null
    recordError.value = err?.message || 'Unable to load stop clock history for this record.'
  } finally {
    if (seq === recordRequestSeq) {
      recordLoading.value = false
    }
  }
}

const fetchActiveClocks = async () => {
  if (isRecordMode.value) return
  const seq = ++activeRequestSeq
  activeState.value.loading = true
  activeState.value.error = ''
  try {
    const res = await getActiveWorkClocks({
      entityType: selectedEntityType.value || undefined,
      userId: selectedUserId.value || undefined
    })
    if (seq !== activeRequestSeq) return
    activeState.value.activeCount = res.activeCount
    activeState.value.items = res.items
  } catch (err) {
    if (seq !== activeRequestSeq) return
    activeState.value.error = err?.message || 'Unable to load active running timers.'
  } finally {
    if (seq === activeRequestSeq) {
      activeState.value.loading = false
    }
  }
}

const fetchHistory = async () => {
  if (isRecordMode.value) return
  const seq = ++historyRequestSeq
  historyState.value.loading = true
  historyState.value.error = ''
  try {
    const res = await getWorkClockHistory({
      entityType: selectedEntityType.value || undefined,
      status: selectedStatus.value || undefined,
      userId: selectedUserId.value || undefined,
      fromDate: fromDate.value,
      toDate: toDate.value,
      search: searchInput.value,
      pageNumber: pageNumber.value,
      pageSize: pageSize.value
    })
    if (seq !== historyRequestSeq) return
    historyState.value.items = res.items
    historyState.value.totalCount = res.totalCount
    historyState.value.pageNumber = res.pageNumber
    historyState.value.pageSize = res.pageSize
    historyState.value.totalPages = res.totalPages
    historyState.value.totalDurationSeconds = res.totalDurationSeconds
  } catch (err) {
    if (seq !== historyRequestSeq) return
    historyState.value.error = err?.message || 'Unable to load stop clock history.'
  } finally {
    if (seq === historyRequestSeq) {
      historyState.value.loading = false
    }
  }
}

const refreshActiveMode = () => {
  if (isRecordMode.value) {
    return fetchRecordClocks()
  }
  return Promise.all([fetchActiveClocks(), fetchHistory()])
}

const goBackToOriginRecord = () => {
  const target = buildReturnToOriginRecordRoute({
    returnTo: originReturnTo.value,
    entityType: focusedEntityType.value,
    entityId: focusedEntityId.value
  })
  router.push(target)
}

const exitRecordMode = () => {
  router.push({ path: '/stop-clock' })
}

const openFocusedOrderRecord = () => {
  const target = buildOrderDetailRoute(focusedEntityType.value, focusedEntityId.value)
  if (target) router.push(target)
}

const focusRecord = (row) => {
  const entityType = normalizeWorkClockEntityType(row?.entityType)
  const entityId = String(row?.entityId ?? '').trim()
  if (!entityType || !entityId) return
  router.push({
    path: '/stop-clock',
    query: { entityType, entityId }
  })
}

const openOrderRecord = (row) => {
  const target = buildOrderDetailRoute(row?.entityType, row?.entityId)
  if (target) router.push(target)
}

const setEntityTypeFilter = (val) => {
  if (selectedEntityType.value === val) return
  selectedEntityType.value = val
}

const toggleRunningStatusFilter = () => {
  selectedStatus.value = selectedStatus.value === 'RUNNING' ? null : 'RUNNING'
}

const onHistoryPage = (event) => {
  pageNumber.value = Number(event?.page ?? 0) + 1
  pageSize.value = Number(event?.rows || 25)
  fetchHistory()
}

const clearAllFilters = () => {
  selectedEntityType.value = ''
  selectedStatus.value = null
  selectedUserId.value = null
  searchInput.value = ''
  resetDateFilters()
}

watch(
  hasAnyRunningClock,
  (running) => {
    if (running && !tickerInterval) {
      nowTick.value = Date.now()
      tickerInterval = setInterval(() => {
        nowTick.value = Date.now()
      }, 1000)
    } else if (!running && tickerInterval) {
      clearInterval(tickerInterval)
      tickerInterval = null
    }
  },
  { immediate: true }
)

watch(
  [focusedEntityType, focusedEntityId],
  ([type, id]) => {
    if (type && id) {
      fetchRecordClocks()
    } else {
      orderSummary.value = null
      recordError.value = ''
      fetchActiveClocks()
      fetchHistory()
    }
  }
)

watch([selectedEntityType, selectedUserId], () => {
  if (isRecordMode.value) return
  pageNumber.value = 1
  fetchActiveClocks()
  fetchHistory()
})

watch([selectedStatus, fromDate, toDate], () => {
  if (isRecordMode.value) return
  pageNumber.value = 1
  fetchHistory()
})

watch(searchInput, () => {
  if (isRecordMode.value) return
  clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(() => {
    pageNumber.value = 1
    fetchHistory()
  }, 300)
})

onMounted(() => {
  refreshActiveMode()
  if (!userStore.users || userStore.users.length === 0) {
    userStore.fetchUsers().catch(() => {})
  }
})

onBeforeUnmount(() => {
  if (tickerInterval) {
    clearInterval(tickerInterval)
    tickerInterval = null
  }
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
})
</script>

<style scoped>
.date-filter-picker {
  width: 145px;
}

:deep(.date-filter-picker .p-inputtext),
:deep(.date-filter-picker .p-datepicker-input) {
  padding-left: 0.75rem !important;
  padding-right: 2rem !important;
  padding-top: 0.3rem !important;
  padding-bottom: 0.3rem !important;
  font-size: 0.8125rem;
  height: 33px !important;
  border-radius: 8px !important;
}

.sfa-stop-clock-kpi-card {
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sfa-stop-clock-kpi-card:hover {
  border-color: var(--bs-success) !important;
}

.sfa-clock-pulse-dot {
  width: 9px;
  height: 9px;
  display: inline-block;
  flex-shrink: 0;
  animation: sfa-clock-pulse 1.6s ease-in-out infinite;
}

@keyframes sfa-clock-pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.85);
  }
}
</style>
