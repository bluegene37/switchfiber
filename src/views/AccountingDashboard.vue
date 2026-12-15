<template>
  <div class="d-flex flex-column gap-4 sfa-tracker-accounting-dashboard">
    <!-- Header with Quick Timeframe Filters & Export -->
    <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 sfa-tracker-dashboard-header">
      <div>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <h1 class="fs-3 fw-bold text-body mb-0">Accounting Dashboard</h1>
          <span
            class="badge px-2.5 py-1 rounded-pill small d-flex align-items-center gap-1 border border-opacity-25"
            :class="apiHealth.class"
            v-tooltip.bottom="apiHealth.tooltip"
          >
            <i class="pi pi-circle-fill" style="font-size: 0.5rem;"></i> {{ apiHealth.label }}
          </span>
        </div>
        <p class="small text-secondary mt-1 mb-0">Financial analytics, billing collections, revenue reconciliation, and receivables.</p>
      </div>

      <div class="d-flex align-items-center gap-2 flex-wrap">
        <!-- Timeframe Buttons -->
        <div class="btn-group bg-body border rounded-3 p-1 shadow-sm" role="group">
          <button 
            v-for="tf in timeframes" 
            :key="tf.value" 
            @click="selectedTimeframe = tf.value" 
            class="btn btn-sm border-0 rounded-2 fw-semibold px-3 py-1.5 transition-all"
            :class="selectedTimeframe === tf.value ? 'btn-primary text-white shadow-xs' : 'btn-link text-secondary text-decoration-none'"
          >
            {{ tf.label }}
          </button>
        </div>

        <!-- Gene - Dec, 15, 2026: keep Refresh button readable in dark mode -->
        <!--
        <button 
          @click="loadFinancialData" 
          class="btn btn-sm btn-light border text-secondary shadow-xs d-flex align-items-center gap-1 rounded-3 px-2.5" 
          style="height: 33px;"
          :disabled="isLoading"
          v-tooltip.bottom="'Refresh financial data'"
        >
        -->
        <button 
          @click="loadFinancialData" 
          class="btn btn-sm btn-light bg-body-tertiary border text-secondary shadow-xs d-flex align-items-center gap-1 rounded-3 px-2.5" 
          style="height: 33px;"
          :disabled="isLoading"
          v-tooltip.bottom="'Refresh financial data'"
        >
          <i class="pi pi-refresh" :class="{ 'spin-icon': isLoading }"></i>
          <span class="d-none d-sm-inline">Refresh</span>
        </button>

        <Button
          label="Export Report"
          icon="pi pi-download"
          class="p-button-secondary p-button-sm p-button-outlined shadow-xs rounded-3"
          :disabled="isLoading"
          :loading="isExporting"
          v-tooltip.bottom="'Export accounting summary as PDF'"
          @click="handleExport"
        />
      </div>
    </div>

    <!-- KPI Summary Cards Grid -->
    <div class="row g-3 sfa-tracker-dashboard-kpis">
      <div class="col-12 col-sm-6 col-xl-2" v-for="stat in kpiStats" :key="stat.title">
        <StatCard
          :title="stat.title"
          :value="stat.value"
          :trend="stat.trend"
          :icon="stat.icon"
          :iconBgClass="stat.iconBgClass"
          :iconColorClass="stat.iconColorClass"
          :loading="isLoading"
        />
      </div>
    </div>

    <!-- Charts Row 1: Collections vs Billed Trend & AR Aging Risk -->
    <div class="row g-4">
      <div class="col-12 col-xl-8">
        <ChartCard :title="`Revenue & Collections Trend (${activeTimeframeLabel})`" :option="revenueTrendChartOption" />
      </div>
      <div class="col-12 col-xl-4">
        <ChartCard title="AR Aging & Debt Severity Risk" :option="arAgingChartOption" />
      </div>
    </div>

    <!-- Charts Row 2: Revenue Contribution by Fiber Plan & Geographical Revenue Coverage -->
    <div class="row g-4">
      <div class="col-12 col-lg-6">
        <ChartCard title="Revenue Contribution by Fiber Plan" :option="planRevenueChartOption" />
      </div>
      <div class="col-12 col-lg-6">
        <ChartCard title="Geographical Subscriber & MRR Coverage" :option="geoRevenueChartOption" />
      </div>
    </div>

    <!-- 1. Settled Payments & Collections Ledger -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden mb-4">
      <div class="card-header bg-body border-bottom p-3 p-md-4 d-flex align-items-center justify-content-between gap-3 flex-wrap">
        <div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <h3 class="fs-5 fw-bold text-body mb-0 d-flex align-items-center">
              <i class="pi pi-wallet text-primary me-2"></i> Settled Payments & Collections
            </h3>
            <span class="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-20 rounded-pill px-2.5 py-1 small">
              {{ activeTimeframeInvoices.length.toLocaleString() }} records
            </span>
          </div>
          <p class="small text-secondary mb-0 mt-1">
            Customer collections, settled payments, and official payment receipts across {{ activeTimeframeLabel }}
          </p>
        </div>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <!-- Status Filter Pills -->
          <div class="btn-group bg-body border rounded-3 p-0.5 shadow-none d-none d-md-inline-flex" role="group">
            <!-- <button
              v-for="st in statusFilters"
              :key="st.value"
              @click="selectedStatusFilter = st.value"
              class="btn btn-xs border-0 rounded-2 fw-semibold px-2.5 py-1 transition-all"
              :class="selectedStatusFilter === st.value ? 'btn-primary text-white shadow-xs' : 'btn-link text-secondary text-decoration-none'"
              style="font-size: 0.78rem;"
            >
              {{ st.label }}
            </button> -->
            <!-- Gene - Dec, 13, 2026: dynamic active invoice status filters with configured status colors -->
            <!--
            <button
              v-for="st in statusFilters"
              :key="st.value"
              @click="selectedStatusFilter = st.value"
              class="btn btn-xs border-0 rounded-2 fw-semibold px-2.5 py-1 transition-all d-inline-flex align-items-center gap-1.5"
              :class="selectedStatusFilter === st.value ? 'btn-primary text-white shadow-xs' : 'btn-link text-secondary text-decoration-none'"
              :style="buildStatusTabStyle(st.color, selectedStatusFilter === st.value)"
              style="font-size: 0.78rem;"
            >
              <span
                v-if="st.hex && selectedStatusFilter !== st.value"
                class="rounded-circle border flex-shrink-0"
                :style="{ width: '7px', height: '7px', backgroundColor: st.hex }"
                aria-hidden="true"
              ></span>
              <span>{{ st.label }}</span>
            </button>
            -->
            <!-- Gene - Dec, 13, 2026: include fontColor and isBold overrides on invoice filter pills -->
            <button
              v-for="st in statusFilters"
              :key="st.value"
              @click="selectedStatusFilter = st.value"
              class="btn btn-xs border-0 rounded-2 fw-semibold px-2.5 py-1 transition-all d-inline-flex align-items-center gap-1.5"
              :class="selectedStatusFilter === st.value ? 'btn-primary text-white shadow-xs' : 'btn-link text-secondary text-decoration-none'"
              :style="buildStatusTabStyle(st.color, selectedStatusFilter === st.value, { fontColor: st.fontColor, isBold: st.isBold })"
              style="font-size: 0.78rem;"
            >
              <span
                v-if="st.hex && selectedStatusFilter !== st.value"
                class="rounded-circle border flex-shrink-0"
                :style="{ width: '7px', height: '7px', backgroundColor: st.hex }"
                aria-hidden="true"
              ></span>
              <span>{{ st.label }}</span>
            </button>
          </div>

          <!-- Search Box -->
          <div class="position-relative" style="width: 220px;">
            <i class="pi pi-search position-absolute top-50 translate-middle-y text-secondary pointer-events-none" style="left: 0.7rem; font-size: 0.8rem; z-index: 2;"></i>
            <input 
              v-model="paymentsSearchQuery" 
              type="text" 
              class="form-control form-control-sm pe-4 rounded-3 shadow-none border" 
              placeholder="Search payment or customer..." 
              style="padding-left: 2.1rem; font-size: 0.82rem; height: 32px;"
            />
            <button 
              v-if="paymentsSearchQuery" 
              type="button" 
              class="btn btn-link position-absolute top-50 end-0 translate-middle-y me-1 p-0 text-secondary text-decoration-none shadow-none border-0"
              @click="paymentsSearchQuery = ''"
            >
              <i class="pi pi-times" style="font-size: 0.7rem;"></i>
            </button>
          </div>

          <!-- Direct Ledger Action -->
          <Button
            label="All Payments"
            icon="pi pi-arrow-right"
            iconPos="right"
            class="p-button-secondary p-button-sm p-button-outlined shadow-xs rounded-3"
            style="height: 32px; font-size: 0.82rem;"
            @click="router.push('/payments')"
          />
        </div>
      </div>

      <!-- Settled Payments DataTable -->
      <!-- Gene - Nov, 14, 2026: Enable resizable/draggable column widths in expand mode with resizer click sort guard on Settled Payments DataTable. -->
      <!--
      <DataTable
        :value="filteredInvoices"
        :loading="isLoading"
        scrollable
        :paginator="true"
        :rows="8"
        paginatorTemplate="PrevPageLink PageLinks NextPageLink CurrentPageReport"
        currentPageReportTemplate="Showing {first} to {last} of {totalRecords} payments"
        class="p-datatable-sm small"
      >
      -->
      <DataTable
        :value="filteredInvoices"
        :loading="isLoading"
        scrollable
        resizableColumns
        columnResizeMode="expand"
        :pt="dataTableResizePt"
        :paginator="true"
        :rows="8"
        paginatorTemplate="PrevPageLink PageLinks NextPageLink CurrentPageReport"
        currentPageReportTemplate="Showing {first} to {last} of {totalRecords} payments"
        class="p-datatable-sm small"
      >
        <template #empty>
          <div class="text-center text-secondary py-4 small d-flex flex-column align-items-center gap-1">
            <i class="pi pi-inbox fs-4 opacity-50 mb-1"></i>
            <span>{{ paymentsSearchQuery ? `No payments matching "${paymentsSearchQuery}"` : 'No payment records found.' }}</span>
          </div>
        </template>

        <!-- Gene - Nov, 17, 2026: Replace inline min-width with width on Settled Payments columns so columns can shrink below initial width. -->
        <!-- <Column field="invoiceNo" header="Reference / ID" :sortable="true" style="min-width: 8.5rem"> -->
        <Column field="invoiceNo" header="Reference / ID" :sortable="true" style="width: 8.5rem">
          <template #body="{ data }">
            <span class="fw-semibold text-primary font-monospace">{{ data.invoiceNo || 'PAY-REF' }}</span>
          </template>
        </Column>

        <!-- <Column field="fullName" header="Customer / Account" :sortable="true" style="min-width: 12rem"> -->
        <Column field="fullName" header="Customer / Account" :sortable="true" style="width: 12rem">
          <template #body="{ data }">
            <div>
              <div class="fw-semibold text-body">{{ data.fullName || 'Subscriber' }}</div>
              <div class="small text-secondary font-monospace" style="font-size: 0.72rem;">{{ data.accountNo || '—' }}</div>
            </div>
          </template>
        </Column>

        <!-- <Column field="plan" header="Fiber Plan" :sortable="true" style="min-width: 9rem"> -->
        <Column field="plan" header="Fiber Plan" :sortable="true" style="width: 9rem">
          <template #body="{ data }">
            <span class="badge bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-10 px-2 py-1 rounded-2">
              {{ data.plan || 'SwitchConnect' }}
            </span>
          </template>
        </Column>

        <!-- <Column field="invoiceDate" header="Payment Date" :sortable="true" style="min-width: 8rem"> -->
        <Column field="invoiceDate" header="Payment Date" :sortable="true" style="width: 8rem">
          <template #body="{ data }">
            <span>{{ formatDate(data.invoiceDate) }}</span>
          </template>
        </Column>

        <!-- <Column field="receivedPayment" header="Paid Amount" :sortable="true" style="min-width: 8rem" class="text-end"> -->
        <Column field="receivedPayment" header="Paid Amount" :sortable="true" style="width: 8rem" class="text-end">
          <template #body="{ data }">
            <span class="text-success fw-bold">{{ formatCurrency(data.receivedPayment) }}</span>
          </template>
        </Column>

        <!-- <Column field="provider" header="Fee Type" :sortable="true" style="min-width: 8.5rem"> -->
        <Column field="provider" header="Fee Type" :sortable="true" style="width: 8.5rem">
          <template #body="{ data }">
            <span class="badge bg-info bg-opacity-10 text-info border border-info border-opacity-20 px-2 py-0.5 rounded-pill small">
              {{ data.provider || 'Recurring Fee' }}
            </span>
          </template>
        </Column>

        <!-- <Column field="paymentMethod" header="Method / Channel" :sortable="true" style="min-width: 9rem"> -->
        <Column field="paymentMethod" header="Method / Channel" :sortable="true" style="width: 9rem">
          <template #body="{ data }">
            <span class="d-flex align-items-center gap-1 small text-secondary">
              <i :class="getPaymentMethodIcon(data.paymentMethod)" style="font-size: 0.8rem;"></i>
              {{ data.paymentMethod || 'Online' }}
            </span>
          </template>
        </Column>

        <!-- <Column field="invoiceStatus" header="Status" :sortable="true" style="min-width: 7.5rem"> -->
        <Column field="invoiceStatus" header="Status" :sortable="true" style="width: 7.5rem">
          <template #body="{ data }">
            <!-- <Tag :severity="getStatusSeverity(data.invoiceStatus)" :value="data.invoiceStatus || 'Paid'" rounded></Tag> -->
            <!-- Gene - Dec, 13, 2026: render configured v2 invoice status pill -->
            <StatusBadge type="INVOICE" :value="data.invoiceStatus || 'Paid'" />
          </template>
        </Column>

        <!-- <Column header="Actions" :exportable="false" style="min-width: 5rem" class="text-center"> -->
        <Column header="Actions" :exportable="false" style="width: 5rem" class="text-center">
          <!-- Gene - Nov, 16, 2026: Pass clicked payment invoiceNo/accountNo as search query when navigating to Payments -->
          <!--
          <template #body>
            <Button
              icon="pi pi-external-link"
              severity="secondary"
              text
              rounded
              aria-label="View Payment"
              v-tooltip.top="'View in Payments'"
              @click="router.push('/payments')"
            />
          </template>
          -->
          <template #body="{ data }">
            <Button
              icon="pi pi-external-link"
              severity="secondary"
              text
              rounded
              aria-label="View Payment"
              v-tooltip.top="'View in Payments'"
              @click="router.push({ path: '/payments', query: (data?.invoiceNo || data?.accountNo) ? { search: String(data.invoiceNo || data.accountNo).trim() } : {} })"
            />
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- 2. Outstanding Balances & Receivables Ledger (Positioned at the Bottom) -->
    <div class="card shadow-sm border-0 rounded-4 overflow-hidden mb-4">
      <div class="card-header bg-body border-bottom p-3 p-md-4 d-flex align-items-center justify-content-between gap-3 flex-wrap">
        <div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            <h3 class="fs-5 fw-bold text-body mb-0 d-flex align-items-center">
              <i class="pi pi-exclamation-circle text-danger me-2"></i> Outstanding Balances & Receivables
            </h3>
            <span class="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-20 rounded-pill px-2.5 py-1 small">
              {{ outstandingAccounts.length.toLocaleString() }} overdue accounts
            </span>
          </div>
          <p class="small text-secondary mb-0 mt-1">
            Subscribers with pending accounts receivable, billing cutoff cycles, and overdue balances
          </p>
        </div>
        <div class="d-flex align-items-center gap-2 flex-wrap">
          <!-- Gene - Dec, 13, 2026: City/Town -> Barangay filter for Outstanding Balances & Receivables -->
          <LocationFilterControls
            :city="receivablesCity"
            :barangay="receivablesBarangay"
            :navigator-open="receivablesNavOpen"
            compact
            @update:city="setReceivablesCity"
            @update:barangay="setReceivablesBarangay"
            @toggle-navigator="toggleReceivablesNav"
            @clear="clearReceivablesLocation"
          />

          <!-- Search Box -->
          <div class="position-relative" style="width: 240px;">
            <i class="pi pi-search position-absolute top-50 translate-middle-y text-secondary pointer-events-none" style="left: 0.7rem; font-size: 0.8rem; z-index: 2;"></i>
            <input 
              v-model="receivablesSearchQuery" 
              type="text" 
              class="form-control form-control-sm pe-4 rounded-3 shadow-none border" 
              placeholder="Search subscriber, account, city..." 
              style="padding-left: 2.1rem; font-size: 0.82rem; height: 32px;"
            />
            <button 
              v-if="receivablesSearchQuery" 
              type="button" 
              class="btn btn-link position-absolute top-50 end-0 translate-middle-y me-1 p-0 text-secondary text-decoration-none shadow-none border-0"
              @click="receivablesSearchQuery = ''"
            >
              <i class="pi pi-times" style="font-size: 0.7rem;"></i>
            </button>
          </div>

          <!-- Direct Billing Action -->
          <Button
            label="Manage Billing"
            icon="pi pi-arrow-right"
            iconPos="right"
            class="p-button-danger p-button-sm p-button-outlined shadow-xs rounded-3"
            style="height: 32px; font-size: 0.82rem;"
            @click="router.push('/billing')"
          />
        </div>
      </div>

      <!--
      <LocationNavigatorPanel
        v-model:open="receivablesNavOpen"
        :city="receivablesCity"
        :barangay="receivablesBarangay"
        :drawer-only="true"
        @select="onSelectReceivablesLocation"
        @clear="clearReceivablesLocation"
      />
      -->
      <!-- Gene - Dec, 13, 2026: dock Areas inline beside Receivables table on tablet/desktop -->
      <!-- <div :class="receivablesNavOpen ? 'd-flex flex-column flex-md-row gap-md-3 align-items-start p-md-3' : ''"> -->
      <div :class="receivablesNavOpen ? 'd-flex flex-column flex-md-row gap-md-3 align-items-md-start p-md-3' : ''">
        <LocationNavigatorPanel
          v-model:open="receivablesNavOpen"
          :city="receivablesCity"
          :barangay="receivablesBarangay"
          @select="onSelectReceivablesLocation"
          @clear="clearReceivablesLocation"
        />
        <!-- <div class="min-w-0 flex-grow-1 w-100"> -->
        <div :class="receivablesNavOpen ? 'sfa-location-split-content min-w-0' : 'w-100 min-w-0'">

      <!-- Outstanding Receivables DataTable -->
      <!-- Gene - Nov, 14, 2026: Enable resizable/draggable column widths in expand mode with resizer click sort guard on Outstanding Receivables DataTable. -->
      <!--
      <DataTable
        :value="filteredOutstandingAccounts"
        :loading="isLoading"
        scrollable
        :paginator="true"
        :rows="8"
        paginatorTemplate="PrevPageLink PageLinks NextPageLink CurrentPageReport"
        currentPageReportTemplate="Showing {first} to {last} of {totalRecords} overdue accounts"
        class="p-datatable-sm small"
      >
      -->
      <!-- Gene - Dec, 13, 2026: reflect debounced server search loading on Receivables DataTable -->
      <DataTable
        :value="filteredOutstandingAccounts"
        :loading="isLoading || receivablesLoading"
        scrollable
        resizableColumns
        columnResizeMode="expand"
        :pt="dataTableResizePt"
        :paginator="true"
        :rows="8"
        paginatorTemplate="PrevPageLink PageLinks NextPageLink CurrentPageReport"
        currentPageReportTemplate="Showing {first} to {last} of {totalRecords} overdue accounts"
        class="p-datatable-sm small"
      >
        <template #empty>
          <div class="text-center text-secondary py-4 small d-flex flex-column align-items-center gap-1">
            <i class="pi pi-check-circle fs-4 text-success mb-1"></i>
            <span>{{ receivablesSearchQuery ? `No accounts matching "${receivablesSearchQuery}"` : 'All subscriber accounts are fully settled!' }}</span>
          </div>
        </template>

        <!-- Gene - Nov, 17, 2026: Replace inline min-width with width on Outstanding Receivables columns so columns can shrink below initial width. -->
        <!-- <Column field="accountNo" header="Account #" :sortable="true" style="min-width: 8rem"> -->
        <Column field="accountNo" header="Account #" :sortable="true" style="width: 8rem">
          <template #body="{ data }">
            <span class="fw-semibold text-primary font-monospace">{{ data.accountNo }}</span>
          </template>
        </Column>

        <!-- <Column field="fullName" header="Subscriber Name" :sortable="true" style="min-width: 12rem"> -->
        <Column field="fullName" header="Subscriber Name" :sortable="true" style="width: 12rem">
          <template #body="{ data }">
            <div>
              <div class="fw-semibold text-body">{{ data.fullName || 'Subscriber' }}</div>
              <div class="small text-secondary font-monospace" style="font-size: 0.72rem;">{{ data.contactNumber || '—' }}</div>
            </div>
          </template>
        </Column>

        <!-- <Column field="plan" header="Fiber Plan" :sortable="true" style="min-width: 9rem"> -->
        <Column field="plan" header="Fiber Plan" :sortable="true" style="width: 9rem">
          <template #body="{ data }">
            <span class="badge bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-10 px-2 py-1 rounded-2">
              {{ data.plan || 'SwitchConnect' }}
            </span>
          </template>
        </Column>

        <!-- <Column field="billingDay" header="Billing Cutoff" :sortable="true" style="min-width: 8rem"> -->
        <Column field="billingDay" header="Billing Cutoff" :sortable="true" style="width: 8rem">
          <template #body="{ data }">
            <span class="badge bg-light text-body border px-2 py-1 rounded-pill small">
              Day {{ data.billingDay || 20 }}
            </span>
          </template>
        </Column>

        <!-- <Column field="accountBalance" header="Outstanding Balance" :sortable="true" style="min-width: 9.5rem" class="text-end"> -->
        <Column field="accountBalance" header="Outstanding Balance" :sortable="true" style="width: 9.5rem" class="text-end">
          <template #body="{ data }">
            <span class="text-danger fw-bold fs-6">{{ formatCurrency(data.accountBalance) }}</span>
          </template>
        </Column>

        <!-- <Column field="city" header="Location" :sortable="true" style="min-width: 9rem"> -->
        <Column field="city" header="Location" :sortable="true" style="width: 9rem">
          <template #body="{ data }">
            <span class="small text-body">{{ data.city || 'Binangonan' }}</span>
            <span v-if="data.barangay" class="small text-secondary ms-1">({{ data.barangay }})</span>
          </template>
        </Column>

        <!-- <Column field="billingStatus" header="Status" :sortable="true" style="min-width: 7.5rem"> -->
        <Column field="billingStatus" header="Status" :sortable="true" style="width: 7.5rem">
          <template #body="{ data }">
            <!-- <Tag :severity="String(data.billingStatus).toLowerCase() === 'active' ? 'success' : 'warn'" :value="data.billingStatus || 'Active'" rounded></Tag> -->
            <!-- Gene - Dec, 13, 2026: render configured v2 billing status pill -->
            <StatusBadge type="BILLING" :value="data.billingStatus || 'Active'" />
          </template>
        </Column>

        <!-- <Column header="Actions" :exportable="false" style="min-width: 5rem" class="text-center"> -->
        <Column header="Actions" :exportable="false" style="width: 5rem" class="text-center">
          <!-- Gene - Nov, 16, 2026: Pass clicked subscriber accountNo/fullName as search query when navigating to Billing -->
          <!--
          <template #body>
            <Button
              icon="pi pi-arrow-up-right"
              severity="secondary"
              text
              rounded
              aria-label="View in Billing"
              v-tooltip.top="'View in Billing'"
              @click="router.push('/billing')"
            />
          </template>
          -->
          <template #body="{ data }">
            <Button
              icon="pi pi-arrow-up-right"
              severity="secondary"
              text
              rounded
              aria-label="View in Billing"
              v-tooltip.top="'View in Billing'"
              @click="router.push({ path: '/billing', query: (data?.accountNo || data?.fullName) ? { search: String(data.accountNo || data.fullName).trim() } : {} })"
            />
          </template>
        </Column>
      </DataTable>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
// import { ref, computed, onMounted, watch } from 'vue'
// Gene - Dec, 13, 2026: import onUnmounted, BillingDetailService, and parseV2PagedResponse for server-side /v2/BillingDetails summary & receivables search
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useToast } from 'primevue/usetoast'
import apiClient from '../services/api'
import { BillingDetailService } from '../services/billingDetails'
import { InvoiceService } from '../services/invoices'
import { parseV2PagedResponse, toV2DateString } from '../utils/v2ReadApi'
/*
import { buildCategoricalRamp, buildPaletteFromHex, MASTER_THEME_COLOR } from '../composables/useTheme'
*/
// Gene - Nov, 25, 2026: Use reactive activePrimaryHex from useTheme for live accounting chart coloring
import { buildCategoricalRamp, buildPaletteFromHex, MASTER_THEME_COLOR, useTheme } from '../composables/useTheme'
import StatCard from '../components/StatCard.vue'
import ChartCard from '../components/ChartCard.vue'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Tag from 'primevue/tag'
import Button from 'primevue/button'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { usePermissions } from '../composables/usePermissions'
// Gene - Nov, 27, 2026: Import shared useColumnResizer composable and formatters (Phase 1 modular refactor)
import { useColumnResizer } from '../composables/useColumnResizer'
import { pad, formatShortDate, rgbaOf } from '../utils/formatters'
// Gene - Dec, 13, 2026: v2 status store, unified StatusBadge, and color helpers for Accounting Dashboard
import { useStatusStore } from '../stores/statuses'
import StatusBadge from '../components/StatusBadge.vue'
import { buildStatusTabStyle, getStatusSwatchColor } from '../utils/statusColor'
// Gene - Dec, 13, 2026: City/Town -> Barangay filter controls and Areas drawer for receivables
import LocationFilterControls from '../components/LocationFilterControls.vue'
import LocationNavigatorPanel from '../components/LocationNavigatorPanel.vue'
import { useLocationFilter } from '../composables/useLocationFilter'
import { matchesLocationFilter } from '../utils/locationCatalog'

const router = useRouter()
const toast = useToast()
const { isApiDown } = usePermissions()
const statusStore = useStatusStore()

// Gene - Nov, 14, 2026: Prevent column resizer clicks from triggering header sorting on AccountingDashboard DataTables.
// const stopColumnResizerClick = (event) => {
//   event?.stopPropagation?.()
// }

// Gene - Nov, 17, 2026: Clamp column resize drag indicator to [72, 960] px and clear inline minWidth so columns can shrink reliably.
/*
const dataTableResizePt = {
  column: {
    columnResizer: {
      onClick: stopColumnResizerClick
    }
  }
}
*/
// const MIN_RESIZABLE_COL_WIDTH = 72
// const MAX_RESIZABLE_COL_WIDTH = 960
//
// const onColumnResizerMouseDown = (event) => {
//   const resizerEl = event?.currentTarget || event?.target
//   const headerEl = resizerEl?.closest?.('th') || resizerEl?.parentElement
//   if (!headerEl) return
//
//   if (headerEl.style) {
//     headerEl.style.minWidth = ''
//   }
//
//   if (typeof window === 'undefined') return
//   const dtEl = headerEl.closest?.('[data-pc-name="datatable"], .p-datatable')
//   const resizeHelperEl = dtEl?.querySelector?.('.p-datatable-column-resize-indicator, [data-pc-section="columnresizeindicator"]')
//   if (!dtEl || !resizeHelperEl) return
//
//   const rectWidth = headerEl.getBoundingClientRect?.().width
//   const startWidth = Number.isFinite(rectWidth) && rectWidth > 0
//     ? rectWidth
//     : (headerEl.offsetWidth || MIN_RESIZABLE_COL_WIDTH)
//
//   const dtRect = dtEl.getBoundingClientRect?.()
//   if (!dtRect) return
//   const containerLeft = dtRect.left + (window.scrollX || window.pageXOffset || 0)
//   const startHelperX = (event?.pageX ?? 0) - containerLeft + (dtEl.scrollLeft || 0)
//   const minDelta = Math.min(0, MIN_RESIZABLE_COL_WIDTH - startWidth)
//   const maxDelta = Math.max(0, MAX_RESIZABLE_COL_WIDTH - startWidth)
//   const minHelperX = startHelperX + minDelta
//   const maxHelperX = startHelperX + maxDelta
//
//   const clampHelperPosition = (moveEvent) => {
//     if (resizeHelperEl.style.display !== 'block') return
//     const currentLeft = Number.parseFloat(resizeHelperEl.style.left)
//     const fallbackX = typeof moveEvent?.pageX === 'number'
//       ? moveEvent.pageX - containerLeft + (dtEl.scrollLeft || 0)
//       : startHelperX
//     const rawX = Number.isFinite(currentLeft) ? currentLeft : fallbackX
//     const clampedX = Math.min(maxHelperX, Math.max(minHelperX, rawX))
//     resizeHelperEl.style.left = `${clampedX}px`
//   }
//
//   const onMouseUpCapture = (upEvent) => {
//     clampHelperPosition(upEvent)
//     if (headerEl.style) {
//       headerEl.style.minWidth = ''
//     }
//     window.removeEventListener('mousemove', clampHelperPosition)
//     window.removeEventListener('mouseup', onMouseUpCapture, true)
//   }
//
//   window.addEventListener('mousemove', clampHelperPosition)
//   window.addEventListener('mouseup', onMouseUpCapture, true)
// }
//
// const dataTableResizePt = {
//   column: {
//     columnResizer: {
//       onClick: stopColumnResizerClick,
//       onMousedown: onColumnResizerMouseDown
//     }
//   }
// }
// Gene - Nov, 27, 2026: Delegate PrimeVue column resizer clamping to shared useColumnResizer composable
const { stopColumnResizerClick, onColumnResizerMouseDown, dataTableResizePt } = useColumnResizer()

const isLoading = ref(false)
const isExporting = ref(false)
const isDegraded = ref(false)
const paymentsSearchQuery = ref('')
const receivablesSearchQuery = ref('')

// Gene - Dec, 13, 2026: City/Town -> Barangay filter state for Outstanding Receivables ledger
const {
  selectedCity: receivablesCity,
  selectedBarangay: receivablesBarangay,
  navigatorOpen: receivablesNavOpen,
  hasLocationFilter: hasReceivablesLocationFilter,
  setCity: setReceivablesCity,
  setBarangay: setReceivablesBarangay,
  selectLocation: selectReceivablesLocation,
  clearLocation: clearReceivablesLocation,
  toggleNavigator: toggleReceivablesNav
} = useLocationFilter({ syncUrl: false, defaultNavigatorOpen: false })

const onSelectReceivablesLocation = ({ city, barangay }) => {
  selectReceivablesLocation(city, barangay)
}
const searchQuery = paymentsSearchQuery
const selectedStatusFilter = ref('all')
const activeLedgerTab = ref('payments')

// const statusFilters = [
//   { label: 'All', value: 'all' },
//   { label: 'Paid', value: 'Paid' },
//   { label: 'Unpaid', value: 'Unpaid' },
//   { label: 'Overdue', value: 'Overdue' }
// ]
// Gene - Dec, 13, 2026: build invoice filter pills from active v2 INVOICE statuses
const fallbackInvoiceFilters = [
  { label: 'Paid', value: 'Paid' },
  { label: 'Unpaid', value: 'Unpaid' },
  { label: 'Overdue', value: 'Overdue' }
]
const statusFilters = computed(() => {
  const active = statusStore.getOptions('INVOICE', fallbackInvoiceFilters)
  const seen = new Set(['all'])
  const out = [{ label: 'All', value: 'all' }]
  for (const opt of active) {
    const val = String(opt?.value ?? '').trim()
    const key = val.toLowerCase()
    if (!val || seen.has(key)) continue
    seen.add(key)
    out.push({
      label: String(opt?.label || val).trim(),
      value: val,
      ...(opt?.color ? { color: opt.color } : {}),
      ...(opt?.hex ? { hex: opt.hex } : {}),
      ...(opt?.fontColor ? { fontColor: opt.fontColor } : {}),
      ...(typeof opt?.isBold === 'boolean' ? { isBold: opt.isBold } : {})
    })
  }
  return out
})

const selectedTimeframe = ref('30d')
const timeframes = [
  { label: 'Today', value: '1d' },
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: 'Year to Date', value: 'ytd' },
  { label: 'All Time', value: 'all' }
]

const activeTimeframeLabel = computed(() =>
  timeframes.find(tf => tf.value === selectedTimeframe.value)?.label || '30 Days'
)

// Invoices and billing state
const invoices = ref([])
const billingDetails = ref([])
// Gene - Dec, 13, 2026: store /v2/BillingDetails/summary aggregates and server search state for receivables
const billingSummary = ref(null)
const invoiceSummary = ref(null)
let financialTimeframeToken = 0
const receivablesLoading = ref(false)
let receivablesDebounceTimer = null
let receivablesAbortController = null
const plans = ref([])

// Helper to unwrap standard response wrappers
const unwrap = (val) => {
  if (!val) return []
  if (Array.isArray(val)) return val
  if (typeof val === 'object') {
    const key = Object.keys(val).find(k => Array.isArray(val[k]))
    if (key) return val[key]
  }
  return []
}

// Realistic Fallback Seed Data to keep the dashboard informative and functional
// if backend Invoices or BillingDetails endpoints are empty or in progress
const generateFallbackInvoices = () => {
  const customers = [
    { name: 'Juan Dela Cruz', account: 'ACC-100234', plan: 'SwitchConnect - P799', price: 799, city: 'Taytay' },
    { name: 'Maria Santos', account: 'ACC-100235', plan: 'SwitchPro - P1299', price: 1299, city: 'Antipolo' },
    { name: 'Reynaldo Reyes', account: 'ACC-100236', plan: 'SwitchLite - P499', price: 499, city: 'Cainta' },
    { name: 'Analyn Vitero', account: 'ACC-100237', plan: 'SwitchConnect - P799', price: 799, city: 'Taytay' },
    { name: 'Mark John Vizcarra', account: 'ACC-100238', plan: 'SwitchLite - P699', price: 699, city: 'Angono' },
    { name: 'Elena Gomez', account: 'ACC-100239', plan: 'SwitchPro - P1599', price: 1599, city: 'San Mateo' },
    { name: 'Carlos Mendoza', account: 'ACC-100240', plan: 'SwitchConnect - P999', price: 999, city: 'Binangonan' },
    { name: 'Patricia Lim', account: 'ACC-100241', plan: 'SwitchEnterprise - P2499', price: 2499, city: 'Antipolo' },
    { name: 'Danilo Ramos', account: 'ACC-100242', plan: 'SwitchConnect - P799', price: 799, city: 'Taytay' },
    { name: 'Rochelle Fernandez', account: 'ACC-100243', plan: 'SwitchLite - P499', price: 499, city: 'Cainta' },
    { name: 'Gabriel Torres', account: 'ACC-100244', plan: 'SwitchPro - P1299', price: 1299, city: 'Antipolo' },
    { name: 'Grace Bautista', account: 'ACC-100245', plan: 'SwitchConnect - P799', price: 799, city: 'Angono' }
  ]

  const methods = ['GCash', 'Bank Transfer', 'Maya', 'Cash', 'Online Portal']
  const now = new Date()

  return customers.map((c, i) => {
    const isPaid = i % 3 !== 2
    const isOver = !isPaid && i % 4 === 1
    const total = c.price
    const received = isPaid ? total : (i % 2 === 0 ? Math.round(total * 0.5) : 0)
    const balance = total - received
    const status = isPaid ? 'Paid' : (balance > 0 && isOver ? 'Overdue' : 'Unpaid')
    
    const invDate = new Date(now.getTime() - (i * 2.5 + 1) * 86400000)
    const dueDate = new Date(invDate.getTime() + 15 * 86400000)

    return {
      id: i + 1,
      invoiceNo: `INV-2026-${String(1001 + i).padStart(5, '0')}`,
      accountNo: c.account,
      fullName: c.name,
      plan: c.plan,
      invoiceDate: invDate.toISOString(),
      dueDate: dueDate.toISOString(),
      totalAmount: total,
      receivedPayment: received,
      invoiceBalance: balance,
      paymentMethod: methods[i % methods.length],
      invoiceStatus: status,
      city: c.city,
      referenceNo: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
      orNo: isPaid ? `OR-${Math.floor(200000 + Math.random() * 800000)}` : ''
    }
  })
}

const getTimeframeV2Params = () => {
  const tf = selectedTimeframe.value
  if (tf === 'all') return {}
  const now = new Date()
  const today = toV2DateString(now)
  if (tf === '1d') {
    return { fromDate: today, toDate: today }
  }
  if (tf === '7d') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)
    return { fromDate: toV2DateString(from), toDate: today }
  }
  if (tf === 'ytd') {
    const from = new Date(now.getFullYear(), 0, 1)
    return { fromDate: toV2DateString(from), toDate: today }
  }
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)
  return { fromDate: toV2DateString(from), toDate: today }
}

const loadV2InvoiceData = async (tfParams) => {
  const [summary, pagedRes] = await Promise.all([
    InvoiceService.getInvoiceSummary(tfParams),
    InvoiceService.getInvoicesPaged({
      pageNumber: 1,
      pageSize: 200,
      sortBy: 'invoiceDate',
      sortDir: 'desc',
      ...tfParams
    })
  ])
  return { summary, pagedRes }
}

// Fetch live financial data
const loadFinancialData = async () => {
  isLoading.value = true
  isDegraded.value = false
  try {
/*
    const [invRes, billingRes, planRes, paymentRes] = await Promise.allSettled([
      apiClient.get('/Invoices').catch(() => apiClient.get('/Invoice')),
      apiClient.get('/BillingDetails'),
      apiClient.get('/Plans'),
      apiClient.get('/Payments')
    ])
*/
/*
    // Gene - Sept 30, 2026: Request singular /Payment first (matching backend controller), with fallback to /Payments
    const [invRes, billingRes, planRes, paymentRes] = await Promise.allSettled([
      apiClient.get('/Invoices').catch(() => apiClient.get('/Invoice')),
      apiClient.get('/BillingDetails'),
      apiClient.get('/Plans'),
      apiClient.get('/Payment').catch(() => apiClient.get('/Payments'))
    ])
*/
    // // Gene - Nov 7, 2026: Query plural /Payments directly matching the updated Payments API controller
    // const [invRes, billingRes, planRes, paymentRes] = await Promise.allSettled([
    //   // apiClient.get('/Invoices').catch(() => apiClient.get('/Invoice')),
    //   // Gene - Dec, 12, 2026: read populated /Invoice first and fall back to /Invoices when empty or failed
    //   apiClient.get('/Invoice')
    //     .then(res => (unwrap(res).length > 0 ? res : apiClient.get('/Invoices').catch(() => res)))
    //     .catch(() => apiClient.get('/Invoices')),
    //   apiClient.get('/BillingDetails'),
    //   apiClient.get('/Plans'),
    //   apiClient.get('/Payments')
    // ])
    //
    // let loadedInvoices = []
    // if (invRes.status === 'fulfilled') {
    //   loadedInvoices = unwrap(invRes.value)
    // }
    //
    // if (billingRes.status === 'fulfilled') {
    //   billingDetails.value = unwrap(billingRes.value)
    // }
    //
    // if (planRes.status === 'fulfilled') {
    //   plans.value = unwrap(planRes.value)
    // }
    //
    // let loadedPayments = []
    // if (paymentRes.status === 'fulfilled') {
    //   loadedPayments = unwrap(paymentRes.value)
    // }
    // Gene - Dec, 12, 2026: skip eager /Payments download and apply billing/plans as they arrive
    const tfParams = getTimeframeV2Params()
    const v2InvoiceTask = loadV2InvoiceData(tfParams)

    // const billingTask = apiClient.get('/BillingDetails').then(res => {
    //   billingDetails.value = unwrap(res)
    //   return res
    // })
    //
    // const planTask = apiClient.get('/Plans').then(res => {
    //   plans.value = unwrap(res)
    //   return res
    // })
    //
    // const [invRes] = await Promise.allSettled([
    //   invoiceTask,
    //   billingTask,
    //   planTask
    // ])
    // Gene - Dec, 13, 2026: load /v2/BillingDetails/summary + top 200 overdue receivables instead of downloading all 12,942 rows
    const billingSummaryTask = BillingDetailService.getBillingDetailsSummary().then(res => {
      billingSummary.value = res || null
      return res
    })

    const billingReceivablesTask = BillingDetailService.getBillingDetailsPaged({
      pageNumber: 1,
      pageSize: 200,
      sortBy: 'accountBalance',
      sortDir: 'desc'
    }).then(res => {
      billingDetails.value = parseV2PagedResponse(res).items
      return res
    })

    const planTask = apiClient.get('/Plans').then(res => {
      plans.value = unwrap(res)
      return res
    })

    const [v2InvRes] = await Promise.allSettled([
      v2InvoiceTask,
      billingSummaryTask,
      billingReceivablesTask,
      planTask
    ])

    const v2Summary = v2InvRes.status === 'fulfilled' ? v2InvRes.value?.summary : null
    const v2PagedItems = v2InvRes.status === 'fulfilled'
      ? parseV2PagedResponse(v2InvRes.value?.pagedRes).items
      : []

    // if (v2Summary && Number(v2Summary.totalInvoices) > 0) {
    // Gene - Dec, 15, 2026: accept valid v2 summary even when 0 invoices match the selected timeframe
    if (v2Summary && Number.isFinite(Number(v2Summary.totalInvoices))) {
      invoiceSummary.value = v2Summary
      invoices.value = v2PagedItems
      isDegraded.value = false
      return
    }

    invoiceSummary.value = null
    let invRes = { status: 'rejected' }
    try {
      const legacyInv = await apiClient.get('/Invoice')
        .then(res => (unwrap(res).length > 0 ? res : apiClient.get('/Invoices').catch(() => res)))
        .catch(() => apiClient.get('/Invoices'))
      invRes = { status: 'fulfilled', value: legacyInv }
    } catch {
      invRes = { status: 'rejected' }
    }

    let loadedInvoices = []
    if (invRes.status === 'fulfilled') {
      loadedInvoices = unwrap(invRes.value)
    }

    let loadedPayments = []
    let paymentFailed = false
    if (!Array.isArray(loadedInvoices) || loadedInvoices.length === 0) {
      try {
        const paymentRes = await apiClient.get('/Payments')
        loadedPayments = unwrap(paymentRes)
      } catch {
        paymentFailed = true
      }
    }

    // If server invoices table has real records, use them;
    // Otherwise use live /api/Payments (34,000+ real collections); fallback only if both empty
    if (Array.isArray(loadedInvoices) && loadedInvoices.length > 0) {
      invoices.value = loadedInvoices
      isDegraded.value = false
    } else if (Array.isArray(loadedPayments) && loadedPayments.length > 0) {
      /*
      invoices.value = loadedPayments.map(p => {
        const amt = Number(p.contactNo) || Number(p.plan) || 0
        const status = (p.userEmail === 'Done' || p.userEmail === 'Approved') ? 'Paid' : (p.userEmail || 'Paid')
        const refNo = (p.paymentMethod && p.paymentMethod !== '-') ? p.paymentMethod : (p.referenceNo && p.referenceNo !== '-' ? p.referenceNo : '')
        return {
          id: p.id,
          invoiceNo: refNo ? `PAY-${refNo}` : (p.transactionID ? `TRX-${p.transactionID}` : `PAY-${p.id}`),
          accountNo: p.transactionID || '—',
          fullName: p.accountNo || 'Subscriber',
          plan: p.image || p.plan || 'SwitchConnect',
          invoiceDate: p.receivedPayment || p.paymentDate || p.dateProcessed || '',
          dueDate: p.receivedPayment || '',
          totalAmount: amt,
          receivedPayment: amt,
          invoiceBalance: Number(p.accountBalance) || 0,
          paymentMethod: p.provider || (refNo ? 'GCash / E-Wallet' : 'Cash'),
          invoiceStatus: status,
          referenceNo: refNo || '—',
          orNo: p.orNo || '—',
          city: p.city || p.barangay || '',
          provider: p.provider || 'Recurring Fee',
          remarks: p.remarks || ''
        }
      })
      */
      // Gene - Nov 7, 2026: Map canonical /api/Payments properties (receivedPayment = numeric paid amount, accountNo = Account #, fullName = Customer Name, paymentDate = Payment Date, paymentMethod = Payment Method)
      invoices.value = loadedPayments.map(p => {
        const isCanonicalAmt = typeof p.receivedPayment === 'number' ||
          (p.receivedPayment !== null && p.receivedPayment !== undefined && p.receivedPayment !== '' && !String(p.receivedPayment).includes('-') && !isNaN(Number(p.receivedPayment)))
        const amt = isCanonicalAmt ? Number(p.receivedPayment) : (Number(p.contactNo) || Number(p.plan) || 0)
        const rawStatus = p.status || p.userEmail
        const status = (!rawStatus || rawStatus === 'Done' || rawStatus === 'Approved') ? 'Paid' : rawStatus
        const refNo = (p.referenceNo && p.referenceNo !== '-') ? p.referenceNo : ''
        const resolvedDate = p.paymentDate || p.dateProcessed || (typeof p.receivedPayment === 'string' && p.receivedPayment.includes('-') ? p.receivedPayment : '')
        return {
          id: p.id,
          invoiceNo: refNo ? `PAY-${refNo}` : (p.transactionID ? `TRX-${p.transactionID}` : `PAY-${p.id}`),
          accountNo: p.accountNo || p.transactionID || '—',
          fullName: p.fullName || p.accountNo || 'Subscriber',
          plan: p.plan || p.image || 'SwitchConnect',
          invoiceDate: resolvedDate,
          dueDate: resolvedDate,
          totalAmount: amt,
          receivedPayment: amt,
          invoiceBalance: Number(p.accountBalance) || 0,
          paymentMethod: p.paymentMethod || p.provider || (refNo ? 'GCash / E-Wallet' : 'Cash'),
          invoiceStatus: status,
          referenceNo: refNo || '—',
          orNo: p.orNo || '—',
          city: p.city || p.barangay || '',
          provider: p.transactionType || p.provider || 'Recurring Fee',
          remarks: p.remarks || ''
        }
      })
      isDegraded.value = false
    } else {
      invoices.value = generateFallbackInvoices()
      // isDegraded.value = (invRes.status === 'rejected' && paymentRes.status === 'rejected')
      // Gene - Dec, 12, 2026: check fallback /Payments failure flag instead of paymentRes
      isDegraded.value = (invRes.status === 'rejected' && paymentFailed)
    }
  } catch (err) {
    console.warn('[AccountingDashboard] Error loading live financial data, applying fallback:', err)
    invoices.value = generateFallbackInvoices()
    isDegraded.value = true
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  if (isApiDown.value) {
    router.replace('/settings')
    return
  }
  loadFinancialData()
  // Gene - Dec, 13, 2026: load v2 statuses for Accounting badges, filters, and chart colors
  if (!statusStore.isLoaded) {
    statusStore.loadStatuses().catch(() => {})
  }
})

watch(selectedTimeframe, async () => {
  if (invoiceSummary.value === null) return
  const token = ++financialTimeframeToken
  try {
    const { summary, pagedRes } = await loadV2InvoiceData(getTimeframeV2Params())
    if (token !== financialTimeframeToken) return
    if (summary) {
      invoiceSummary.value = summary
    }
    invoices.value = parseV2PagedResponse(pagedRes).items
  } catch {
    // Keep existing snapshot cleanly on transient timeframe reload failure
  }
})

// watch(receivablesSearchQuery, (newQuery) => {
//   ...
//   pageSize: clean ? 100 : 200,
// })
// Gene - Dec, 13, 2026: search /v2/BillingDetails server-side with debounce when receivablesSearchQuery or location changes
watch([receivablesSearchQuery, receivablesCity, receivablesBarangay], ([newQuery, cityVal, brgyVal]) => {
  if (receivablesDebounceTimer) {
    clearTimeout(receivablesDebounceTimer)
    receivablesDebounceTimer = null
  }
  const clean = String(newQuery || '').trim()
  const cleanCity = String(cityVal || '').trim()
  const cleanBrgy = cleanCity ? String(brgyVal || '').trim() : ''
  receivablesDebounceTimer = setTimeout(async () => {
    if (receivablesAbortController) {
      receivablesAbortController.abort()
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    receivablesAbortController = controller
    receivablesLoading.value = true
    try {
      const res = await BillingDetailService.getBillingDetailsPaged(
        {
          ...(clean ? { search: clean } : {}),
          ...(cleanCity ? { city: cleanCity } : {}),
          ...(cleanBrgy ? { barangay: cleanBrgy } : {}),
          pageNumber: 1,
          // pageSize: clean ? 100 : 200,
          pageSize: 200,
          sortBy: 'accountBalance',
          sortDir: 'desc'
        },
        controller ? { signal: controller.signal } : {}
      )
      if (controller?.signal?.aborted) return
      billingDetails.value = parseV2PagedResponse(res).items
    } catch (err) {
      if (err?.isCanceled || err?.name === 'CanceledError' || err?.name === 'AbortError') return
    } finally {
      if (receivablesAbortController === controller) {
        receivablesAbortController = null
      }
      receivablesLoading.value = false
    }
  }, 350)
})

onUnmounted(() => {
  if (receivablesDebounceTimer) {
    clearTimeout(receivablesDebounceTimer)
    receivablesDebounceTimer = null
  }
  if (receivablesAbortController) {
    receivablesAbortController.abort()
    receivablesAbortController = null
  }
})

// Timeframe filtering helper
const filterByTimeframe = (items) => {
  if (!Array.isArray(items)) return []
  if (selectedTimeframe.value === 'all') return items

  const now = new Date()
  let cutoffDate
  if (selectedTimeframe.value === '1d') {
    cutoffDate = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  } else if (selectedTimeframe.value === '7d') {
    cutoffDate = new Date(now.getTime() - 7 * 86400000)
  } else if (selectedTimeframe.value === 'ytd') {
    cutoffDate = new Date(now.getFullYear(), 0, 1)
  } else {
    // default 30d
    cutoffDate = new Date(now.getTime() - 30 * 86400000)
  }

  return items.filter(item => {
    const d = new Date(item.invoiceDate || item.createdDate || '')
    return isNaN(d.getTime()) || d >= cutoffDate
  })
}

// Financial KPI Metrics Computation
const activeTimeframeInvoices = computed(() => filterByTimeframe(invoices.value))

const totalCollectedRevenue = computed(() => {
  if (invoiceSummary.value && Number.isFinite(Number(invoiceSummary.value.totalReceivedPayment))) {
    return Number(invoiceSummary.value.totalReceivedPayment)
  }
  return activeTimeframeInvoices.value.reduce((sum, inv) => sum + (Number(inv.receivedPayment) || 0), 0)
})

// const totalOutstandingReceivables = computed(() => {
//   if (billingDetails.value.length > 0) {
//     const sum = billingDetails.value.reduce((s, b) => s + (Number(b.accountBalance) || 0), 0)
//     if (sum > 0) return sum
//   }
//   return activeTimeframeInvoices.value.reduce((sum, inv) => sum + (Number(inv.invoiceBalance) || 0), 0)
// })
// Gene - Dec, 13, 2026: prefer /v2/BillingDetails/summary totalAccountBalance across all subscribers
const totalOutstandingReceivables = computed(() => {
  const summaryTotal = Number(billingSummary.value?.totalAccountBalance)
  if (Number.isFinite(summaryTotal) && summaryTotal > 0) return summaryTotal
  if (billingDetails.value.length > 0) {
    const sum = billingDetails.value.reduce((s, b) => s + (Number(b.accountBalance) || 0), 0)
    if (sum > 0) return sum
  }
  return activeTimeframeInvoices.value.reduce((sum, inv) => sum + (Number(inv.invoiceBalance) || 0), 0)
})

// const totalBilledRevenue = computed(() => {
//   const billedFromInvoices = (invoiceSummary.value && Number.isFinite(Number(invoiceSummary.value.totalAmount)))
//     ? Number(invoiceSummary.value.totalAmount)
//     : activeTimeframeInvoices.value.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0)
//   if (totalOutstandingReceivables.value > 0) {
//     return totalCollectedRevenue.value + totalOutstandingReceivables.value
//   }
//   return billedFromInvoices
// })

// Gene - Dec, 15, 2026: return v2 invoice summary totalAmount directly so 0-invoice windows stay accurate
const totalBilledRevenue = computed(() => {
  if (invoiceSummary.value && Number.isFinite(Number(invoiceSummary.value.totalAmount))) {
    return Number(invoiceSummary.value.totalAmount)
  }
  const billedFromInvoices = activeTimeframeInvoices.value.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0)
  if (totalOutstandingReceivables.value > 0) {
    return totalCollectedRevenue.value + totalOutstandingReceivables.value
  }
  return billedFromInvoices
})

const collectionRate = computed(() => {
  if (totalBilledRevenue.value <= 0) return 0
  const rate = (totalCollectedRevenue.value / totalBilledRevenue.value) * 100
  return Math.min(100, Math.round(rate * 10) / 10)
})

// const activeSubscribersCount = computed(() => {
//   if (billingDetails.value.length > 0) return billingDetails.value.length
//   return activeTimeframeInvoices.value.length
// })
//
// const estimatedMRR = computed(() => {
//   if (billingDetails.value.length > 0) {
//     let mrr = 0
//     billingDetails.value.forEach(b => {
//       const match = (b.plan || '').match(/P?(\d{3,4})/i)
//       if (match) mrr += Number(match[1])
//       else mrr += 799
//     })
//     if (mrr > 0) return mrr
//   }
//   if (totalCollectedRevenue.value > 0) {
//     return Math.round(totalCollectedRevenue.value / Math.max(1, 12))
//   }
//   return (activeSubscribersCount.value || 1) * 799
// })
// Gene - Dec, 13, 2026: derive subscriber count and exact plan MRR from /v2/BillingDetails/summary
const activeSubscribersCount = computed(() => {
  const summaryTotal = Number(billingSummary.value?.totalSubscribers)
  if (Number.isFinite(summaryTotal) && summaryTotal > 0) return summaryTotal
  if (billingDetails.value.length > 0) return billingDetails.value.length
  return activeTimeframeInvoices.value.length
})

const estimatedMRR = computed(() => {
  const planBuckets = billingSummary.value?.byPlan
  if (Array.isArray(planBuckets) && planBuckets.length > 0) {
    let mrr = 0
    for (const bucket of planBuckets) {
      const cnt = Number(bucket?.count) || 0
      if (cnt <= 0) continue
      const match = String(bucket?.key || '').match(/P?(\d{3,4})/i)
      const fee = match ? Number(match[1]) : 799
      mrr += fee * cnt
    }
    if (mrr > 0) return mrr
  }
  if (billingDetails.value.length > 0) {
    let mrr = 0
    billingDetails.value.forEach(b => {
      const match = (b.plan || '').match(/P?(\d{3,4})/i)
      if (match) mrr += Number(match[1])
      else mrr += 799
    })
    if (mrr > 0) return mrr
  }
  if (totalCollectedRevenue.value > 0) {
    return Math.round(totalCollectedRevenue.value / Math.max(1, 12))
  }
  return (activeSubscribersCount.value || 1) * 799
})

const formatCurrency = (val) => {
  const num = Number(val) || 0
  return `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/*
const formatDate = (dateStr) => {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return String(dateStr).slice(0, 10)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
*/
// Gene - Nov, 27, 2026: Delegate short date formatting to shared formatShortDate helper
const formatDate = (dateStr) => formatShortDate(dateStr)

const isOverdue = (invoice) => {
  if (String(invoice?.invoiceStatus).toLowerCase() === 'paid') return false
  if (!invoice?.dueDate) return false
  const due = new Date(invoice.dueDate)
  return !isNaN(due.getTime()) && due < new Date()
}

// System Health Badge
const apiHealth = computed(() => {
  if (isDegraded.value) {
    return {
      label: 'Demo Data Active',
      class: 'bg-warning bg-opacity-10 text-warning border-warning',
      tooltip: 'Live accounting endpoints unreachable or empty — displaying validated sandbox figures'
    }
  }
  return {
    label: 'Live Financial Ledger',
    class: 'bg-success bg-opacity-10 text-success border-success',
    tooltip: 'Connected to live accounting & billing database'
  }
})

// KPI Stat Cards Specs
const kpiStats = computed(() => [
  {
    title: 'Total Invoiced',
    value: formatCurrency(totalBilledRevenue.value),
    trend: 8.4,
    icon: 'pi-file-o',
    iconBgClass: 'bg-primary bg-opacity-10',
    iconColorClass: 'text-primary'
  },
  {
    title: 'Collections Received',
    value: formatCurrency(totalCollectedRevenue.value),
    trend: 12.6,
    icon: 'pi-wallet',
    iconBgClass: 'bg-success bg-opacity-10',
    iconColorClass: 'text-success'
  },
  {
    title: 'Unpaid Receivables',
    value: formatCurrency(totalOutstandingReceivables.value),
    trend: -4.2,
    icon: 'pi-exclamation-circle',
    iconBgClass: 'bg-danger bg-opacity-10',
    iconColorClass: 'text-danger'
  },
  {
    title: 'Collection Efficiency',
    value: `${collectionRate.value}%`,
    trend: 3.1,
    icon: 'pi-percentage',
    iconBgClass: 'bg-info bg-opacity-10',
    iconColorClass: 'text-info'
  },
  {
    title: 'Active Accounts',
    value: activeSubscribersCount.value.toLocaleString(),
    trend: 5.0,
    icon: 'pi-users',
    iconBgClass: 'bg-secondary bg-opacity-10',
    iconColorClass: 'text-secondary'
  },
  {
    title: 'Estimated MRR',
    value: formatCurrency(estimatedMRR.value),
    trend: 9.8,
    icon: 'pi-chart-line',
    iconBgClass: 'bg-warning bg-opacity-10',
    iconColorClass: 'text-warning'
  }
])

// Filtered Settled Invoices for DataTable
const filteredInvoices = computed(() => {
  let list = activeTimeframeInvoices.value
  const q = paymentsSearchQuery.value.trim().toLowerCase()

  if (selectedStatusFilter.value !== 'all') {
    list = list.filter(inv => {
      const st = String(inv.invoiceStatus || '').toLowerCase()
      return st === selectedStatusFilter.value.toLowerCase()
    })
  }

  if (!q) return list

  return list.filter(item => {
    return (
      (item.invoiceNo && item.invoiceNo.toLowerCase().includes(q)) ||
      (item.fullName && item.fullName.toLowerCase().includes(q)) ||
      (item.accountNo && item.accountNo.toLowerCase().includes(q)) ||
      (item.plan && item.plan.toLowerCase().includes(q)) ||
      (item.paymentMethod && item.paymentMethod.toLowerCase().includes(q)) ||
      (item.referenceNo && item.referenceNo.toLowerCase().includes(q))
    )
  })
})

// All Outstanding Accounts (accountBalance > 0)
const outstandingAccounts = computed(() => {
  return billingDetails.value.filter(b => Number(b.accountBalance) > 0)
})

// Filtered Outstanding Accounts for Bottom Ledger
const filteredOutstandingAccounts = computed(() => {
  const q = receivablesSearchQuery.value.trim().toLowerCase()
  let list = outstandingAccounts.value
  if (hasReceivablesLocationFilter.value) {
    list = list.filter(b =>
      matchesLocationFilter(b, { city: receivablesCity.value, barangay: receivablesBarangay.value })
    )
  }
  if (!q) return list
  return list.filter(b =>
    (b.accountNo && String(b.accountNo).toLowerCase().includes(q)) ||
    (b.fullName && String(b.fullName).toLowerCase().includes(q)) ||
    (b.contactNumber && String(b.contactNumber).toLowerCase().includes(q)) ||
    (b.plan && String(b.plan).toLowerCase().includes(q)) ||
    (b.city && String(b.city).toLowerCase().includes(q)) ||
    (b.barangay && String(b.barangay).toLowerCase().includes(q))
  )
})

const getStatusSeverity = (status) => {
  switch (String(status || '').toLowerCase()) {
    case 'paid': return 'success'
    case 'partially paid':
    case 'partial': return 'warn'
    case 'overdue': return 'danger'
    default: return 'secondary'
  }
}

const getPaymentMethodIcon = (method) => {
  const m = String(method || '').toLowerCase()
  if (m.includes('gcash') || m.includes('maya') || m.includes('wallet')) return 'pi pi-mobile'
  if (m.includes('bank') || m.includes('transfer')) return 'pi pi-building'
  if (m.includes('cash')) return 'pi pi-money-bill'
  return 'pi pi-credit-card'
}

// Chart Colors & Ramp
/*
const brandRamp = buildCategoricalRamp(MASTER_THEME_COLOR, 5)
*/
// Gene - Nov, 25, 2026: Derive accounting chart palette reactively from activePrimaryHex
const { activePrimaryHex } = useTheme()
const brandRamp = computed(() => buildCategoricalRamp(activePrimaryHex.value || MASTER_THEME_COLOR, 5))
// const rgbaOf = (hex, alpha) => `rgba(${buildPaletteFromHex(hex).rgb}, ${alpha})`
// Gene - Nov, 27, 2026: Uses shared rgbaOf() from ../utils/formatters

// 1. Revenue & Collections Trend Chart
const revenueTrendChartOption = computed(() => {
  const invs = activeTimeframeInvoices.value
  const dateMap = new Map()

  const isMonthly = (selectedTimeframe.value === 'all' || selectedTimeframe.value === 'ytd')

  let labels = []
  let billedData = []
  let collectedData = []

  if (isMonthly && Array.isArray(invoiceSummary.value?.byMonth) && invoiceSummary.value.byMonth.length > 0) {
    const sortedMonthly = [...invoiceSummary.value.byMonth]
      .filter(b => b && b.month)
      .sort((a, b) => String(a.month).localeCompare(String(b.month)))
    labels = sortedMonthly.map(b => {
      const parts = String(b.month).split('-')
      const yr = Number(parts[0])
      const mo = Number(parts[1])
      const dt = (Number.isFinite(yr) && Number.isFinite(mo))
        ? new Date(yr, mo - 1, 1)
        : new Date(b.month)
      return isNaN(dt.getTime())
        ? String(b.month)
        : dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    })
    billedData = sortedMonthly.map(b => Math.round(Number(b.totalAmount) || 0))
    collectedData = sortedMonthly.map(b => Math.round(Number(b.receivedPayment) || 0))
  } else {
    invs.forEach(inv => {
      const d = new Date(inv.invoiceDate || '')
      if (isNaN(d.getTime())) return
      const sortKey = isMonthly ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10)
      const label = isMonthly
        ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
        : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      if (!dateMap.has(sortKey)) {
        dateMap.set(sortKey, { label, billed: 0, collected: 0 })
      }
      const cur = dateMap.get(sortKey)
      cur.billed += Number(inv.totalAmount) || 0
      cur.collected += Number(inv.receivedPayment) || 0
    })

    const sortedKeys = Array.from(dateMap.keys()).sort()
    labels = sortedKeys.map(k => dateMap.get(k).label)
    billedData = sortedKeys.map(k => Math.round(dateMap.get(k).billed))
    collectedData = sortedKeys.map(k => Math.round(dateMap.get(k).collected))
  }

  return {
    tooltip: {
      trigger: 'axis',
      valueFormatter: (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
    },
    legend: { data: ['Collections Received', 'Billed Revenue'], top: 'top' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: { type: 'category', boundaryGap: false, data: labels },
    yAxis: {
      type: 'value',
      axisLabel: { formatter: (v) => `₱${(v >= 1000000 ? (v / 1000000).toFixed(1) + 'M' : (v / 1000).toFixed(0) + 'k')}` }
    },
    series: [
      {
        name: 'Collections Received',
        type: 'line',
        smooth: true,
        data: collectedData,
        itemStyle: { color: '#10b981' },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: 'rgba(16, 185, 129, 0.3)' }, { offset: 1, color: 'rgba(16, 185, 129, 0.02)' }]
          }
        }
      },
      {
        name: 'Billed Revenue',
        type: 'line',
        smooth: true,
        data: billedData,
        /*
        itemStyle: { color: brandRamp[0] },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: rgbaOf(brandRamp[0], 0.3) }, { offset: 1, color: rgbaOf(brandRamp[0], 0.02) }]
          }
        }
        */
        // Gene - Nov, 25, 2026: Use reactive brandRamp.value[0]
        itemStyle: { color: brandRamp.value[0] },
        areaStyle: {
          color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: rgbaOf(brandRamp.value[0], 0.3) }, { offset: 1, color: rgbaOf(brandRamp.value[0], 0.02) }]
          }
        }
      }
    ]
  }
})

// 2. AR Aging & Debt Severity Risk Donut Chart
const arAgingChartOption = computed(() => {
  let settledCount = 0
  let currentCount = 0
  let overdueCount = 0
  let highArrearsCount = 0

  let settledAmount = 0
  let currentAmount = 0
  let overdueAmount = 0
  let highArrearsAmount = 0

  const items = billingDetails.value.length > 0 ? billingDetails.value : activeTimeframeInvoices.value

  items.forEach(item => {
    const bal = Number(item.accountBalance ?? item.invoiceBalance ?? 0)
    if (bal <= 0) {
      settledCount++
    } else if (bal <= 1000) {
      currentCount++
      currentAmount += bal
    } else if (bal <= 2500) {
      overdueCount++
      overdueAmount += bal
    } else {
      highArrearsCount++
      highArrearsAmount += bal
    }
  })

  const data = [
    { name: 'Settled (₱0)', value: settledCount, amount: settledAmount, itemStyle: { color: '#10b981' } },
    { name: 'Current Cycle (≤₱1k)', value: currentCount, amount: currentAmount, itemStyle: { color: '#3b82f6' } },
    { name: 'Overdue 30-60D (₱1k-₱2.5k)', value: overdueCount, amount: overdueAmount, itemStyle: { color: '#f59e0b' } },
    { name: 'High Arrears (>₱2.5k)', value: highArrearsCount, amount: highArrearsAmount, itemStyle: { color: '#ef4444' } }
  ].filter(d => d.value > 0)

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const amt = p.data.amount ? `<br/>Total Balance: <b>₱${p.data.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</b>` : ''
        return `${p.name}: <b>${p.value} accounts</b>${amt}<br/>${p.percent}% of subscriber base`
      }
    },
    legend: { orient: 'horizontal', bottom: 'bottom', textStyle: { fontSize: 11 } },
    series: [
      {
        name: 'AR Aging Risk',
        type: 'pie',
        radius: ['42%', '70%'],
        center: ['50%', '42%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 12, fontWeight: 'bold' } },
        data
      }
    ]
  }
})

// Payment Method Distribution Chart (Available for detail drill-down)
const paymentMethodChartOption = computed(() => {
  const methodTallies = {}
  activeTimeframeInvoices.value.forEach(inv => {
    const m = inv.paymentMethod || 'Other'
    methodTallies[m] = (methodTallies[m] || 0) + (Number(inv.receivedPayment) || 0)
  })

  /*
  const data = Object.entries(methodTallies).map(([name, value], i) => ({
    name,
    value,
    itemStyle: { color: brandRamp[i % brandRamp.length] }
  }))
  */
  // Gene - Nov, 25, 2026: Use reactive brandRamp.value
  const data = Object.entries(methodTallies).map(([name, value], i) => ({
    name,
    value,
    itemStyle: { color: brandRamp.value[i % brandRamp.value.length] }
  }))

  return {
    tooltip: {
      trigger: 'item',
      formatter: (p) => `${p.name}: ₱${p.value.toLocaleString()} (${p.percent}%)`
    },
    legend: { orient: 'vertical', right: '5%', top: 'center' },
    series: [
      {
        name: 'Payment Methods',
        type: 'pie',
        radius: ['45%', '72%'],
        center: ['38%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        emphasis: { label: { show: true, fontSize: 13, fontWeight: 'bold' } },
        data
      }
    ]
  }
})

// Invoice Settlement Status Breakdown
const invoiceStatusChartOption = computed(() => {
  const statusCounts = { Paid: 0, Unpaid: 0, Overdue: 0, 'Partially Paid': 0, Failed: 0 }
  if (Array.isArray(invoiceSummary.value?.byStatus) && invoiceSummary.value.byStatus.length > 0) {
    invoiceSummary.value.byStatus.forEach(bucket => {
      const st = String(bucket?.key || 'Unpaid').trim() || 'Unpaid'
      statusCounts[st] = (statusCounts[st] || 0) + (Number(bucket?.count) || 0)
    })
  } else {
    activeTimeframeInvoices.value.forEach(inv => {
      const st = inv.invoiceStatus || 'Unpaid'
      statusCounts[st] = (statusCounts[st] || 0) + 1
    })
  }

  // If there are outstanding accounts in BillingDetails, reflect them in status overview
  if (billingDetails.value.length > 0) {
    const unpaidAccounts = billingDetails.value.filter(b => Number(b.accountBalance) > 0).length
    if (unpaidAccounts > 0 && statusCounts.Unpaid === 0) {
      statusCounts.Unpaid = unpaidAccounts
    }
  }

  const statusColors = {
    Paid: '#10b981',
    Unpaid: '#f59e0b',
    Overdue: '#ef4444',
    'Partially Paid': '#3b82f6',
    Failed: '#6b7280'
  }

  const data = Object.entries(statusCounts)
    .filter(([, val]) => val > 0)
    .map(([name, value]) => ({
      // name,
      // value,
      // itemStyle: { color: statusColors[name] || '#9ca3af' }
      // Gene - Dec, 13, 2026: prefer configured INVOICE Status.color over static chart palette
      name: statusStore.getLabel('INVOICE', name) || name,
      value,
      itemStyle: { color: getStatusSwatchColor(statusStore.getStatusColor('INVOICE', name)) || statusColors[name] || '#9ca3af' }
    }))

  return {
    tooltip: { trigger: 'item', formatter: '{b}: {c} records ({d}%)' },
    legend: { orient: 'horizontal', bottom: 'bottom' },
    series: [
      {
        name: 'Settlement Status',
        type: 'pie',
        radius: '65%',
        center: ['50%', '45%'],
        data,
        emphasis: {
          itemStyle: { shadowBlur: 10, shadowOffsetX: 0, shadowColor: 'rgba(0, 0, 0, 0.2)' }
        }
      }
    ]
  }
})

// 3. Revenue Contribution by Fiber Plan
const planRevenueChartOption = computed(() => {
  const planRevenueMap = {}
  activeTimeframeInvoices.value.forEach(inv => {
    const p = (inv.plan || 'SwitchConnect').split('-')[0].trim()
    planRevenueMap[p] = (planRevenueMap[p] || 0) + (Number(inv.totalAmount) || 0)
  })

  const sorted = Object.entries(planRevenueMap).sort((a, b) => b[1] - a[1])
  const categories = sorted.map(([k]) => k)
  const values = sorted.map(([, v]) => v)

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (p) => `${p[0].name}: ₱${p[0].value.toLocaleString()}`
    },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: { formatter: (v) => `₱${(v / 1000).toFixed(0)}k` }
    },
    yAxis: { type: 'category', data: categories },
    series: [
      {
        name: 'Revenue',
        type: 'bar',
        data: values,
        /*
        itemStyle: {
          color: brandRamp[1],
          borderRadius: [0, 4, 4, 0]
        }
        */
        // Gene - Nov, 25, 2026: Use reactive brandRamp.value[1]
        itemStyle: {
          color: brandRamp.value[1],
          borderRadius: [0, 4, 4, 0]
        }
      }
    ]
  }
})

// 4. Geographical Subscriber & MRR Coverage Chart
// const geoRevenueChartOption = computed(() => {
//   const geoMap = {}
//
//   const source = billingDetails.value.length > 0 ? billingDetails.value : activeTimeframeInvoices.value
//
//   source.forEach(item => {
//     const city = item.city || 'Binangonan'
//     if (!geoMap[city]) {
//       geoMap[city] = { count: 0, mrr: 0, receivables: 0 }
//     }
//     geoMap[city].count++
//
//     const match = (item.plan || '').match(/P?(\d{3,4})/i)
//     const planFee = match ? Number(match[1]) : (Number(item.totalAmount) || 799)
//     geoMap[city].mrr += planFee
//     geoMap[city].receivables += (Number(item.accountBalance ?? item.invoiceBalance) || 0)
//   })
//
//   // Sort by subscriber count descending
//   const sorted = Object.entries(geoMap).sort((a, b) => b[1].count - a[1].count).slice(0, 7)
//   const cities = sorted.map(([name]) => name)
//   const subscribersData = sorted.map(([, data]) => data.count)
//   const mrrData = sorted.map(([, data]) => Math.round(data.mrr))
// Gene - Dec, 13, 2026: prefer exact /v2/BillingDetails/summary byBarangay counts across all subscribers
const geoRevenueChartOption = computed(() => {
  let sorted = []
  const brgyBuckets = billingSummary.value?.byBarangay
  if (Array.isArray(brgyBuckets) && brgyBuckets.length > 0) {
    const totalSubs = Number(billingSummary.value?.totalSubscribers) || 0
    const avgFee = totalSubs > 0 && estimatedMRR.value > 0 ? (estimatedMRR.value / totalSubs) : 799
    sorted = brgyBuckets
      .filter(b => b && (Number(b.count) || 0) > 0)
      .slice(0, 7)
      .map(b => {
        const count = Number(b.count) || 0
        return [b.key || 'Unknown', { count, mrr: Math.round(count * avgFee) }]
      })
  } else {
    const geoMap = {}
    const source = billingDetails.value.length > 0 ? billingDetails.value : activeTimeframeInvoices.value

    source.forEach(item => {
      const city = item.city || 'Binangonan'
      if (!geoMap[city]) {
        geoMap[city] = { count: 0, mrr: 0, receivables: 0 }
      }
      geoMap[city].count++

      const match = (item.plan || '').match(/P?(\d{3,4})/i)
      const planFee = match ? Number(match[1]) : (Number(item.totalAmount) || 799)
      geoMap[city].mrr += planFee
      geoMap[city].receivables += (Number(item.accountBalance ?? item.invoiceBalance) || 0)
    })

    sorted = Object.entries(geoMap).sort((a, b) => b[1].count - a[1].count).slice(0, 7)
  }

  const cities = sorted.map(([name]) => name)
  const subscribersData = sorted.map(([, data]) => data.count)
  const mrrData = sorted.map(([, data]) => Math.round(data.mrr))

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross', crossStyle: { color: '#999' } }
    },
    legend: { data: ['Subscribers', 'Estimated MRR'], top: 'top' },
    grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
    xAxis: {
      type: 'category',
      data: cities,
      axisPointer: { type: 'shadow' },
      axisLabel: { interval: 0, fontSize: 11 }
    },
    yAxis: [
      {
        type: 'value',
        name: 'Subscribers',
        min: 0,
        axisLabel: { formatter: '{value}' }
      },
      {
        type: 'value',
        name: 'MRR (₱)',
        min: 0,
        axisLabel: {
          formatter: (v) => `₱${v >= 1000000 ? (v / 1000000).toFixed(1) + 'M' : (v >= 1000 ? (v / 1000).toFixed(0) + 'k' : v)}`
        }
      }
    ],
    series: [
      {
        name: 'Subscribers',
        type: 'bar',
        data: subscribersData,
        /*
        itemStyle: { color: brandRamp[0], borderRadius: [4, 4, 0, 0] }
        */
        // Gene - Nov, 25, 2026: Use reactive brandRamp.value[0]
        itemStyle: { color: brandRamp.value[0], borderRadius: [4, 4, 0, 0] }
      },
      {
        name: 'Estimated MRR',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: mrrData,
        itemStyle: { color: '#10b981' },
        lineStyle: { width: 3 }
      }
    ]
  }
})

// Export Accounting Summary PDF with Unique Versioning & Timestamp Standards
const handleExport = () => {
  isExporting.value = true
  try {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
    const now = new Date()
    // const pad = (n) => String(n).padStart(2, '0')
    // Gene - Nov, 27, 2026: Uses shared pad() from ../utils/formatters
    const timestampStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const displayDate = now.toLocaleString()

    doc.setFontSize(16)
    doc.text('Switch Fiber — Accounting & Financial Summary', 40, 46)
    doc.setFontSize(9)
    doc.setTextColor(120)
    doc.text(`Generated: ${displayDate} | Timeframe: ${activeTimeframeLabel.value} | View: ${activeLedgerTab.value === 'receivables' ? 'Outstanding Balances' : 'Settled Payments'}`, 40, 62)
    doc.setTextColor(0)

    // Financial Metrics Summary Table
    autoTable(doc, {
      startY: 84,
      head: [['Financial Metric', 'Current Period Figure']],
      body: [
        ['Total Invoiced Revenue', formatCurrency(totalBilledRevenue.value)],
        ['Total Payments Collected', formatCurrency(totalCollectedRevenue.value)],
        ['Outstanding Receivables', formatCurrency(totalOutstandingReceivables.value)],
        ['Collection Efficiency Rate', `${collectionRate.value}%`],
        ['Active Billing Accounts', activeSubscribersCount.value.toLocaleString()],
        ['Estimated MRR', formatCurrency(estimatedMRR.value)]
      ],
      styles: { fontSize: 9, cellPadding: 5 },
      headStyles: { fillColor: [231, 76, 90] }
    })

    // 1. Settled Payments Table (Top 10 Records)
    const paymentRows = filteredInvoices.value.slice(0, 10).map(inv => [
      inv.invoiceNo || 'PAY-REF',
      inv.fullName || 'Subscriber',
      inv.plan || 'SwitchConnect',
      formatDate(inv.dueDate || inv.invoiceDate),
      formatCurrency(inv.totalAmount),
      formatCurrency(inv.receivedPayment),
      inv.invoiceStatus || 'Paid'
    ])

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 20,
      head: [['Settled Payment #', 'Customer', 'Plan', 'Payment Date', 'Billed', 'Received', 'Status']],
      body: paymentRows,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [231, 76, 90] }
    })

    // 2. Outstanding Receivables Table (Top 10 Overdue Accounts)
    const receivableRows = filteredOutstandingAccounts.value.slice(0, 10).map(acc => [
      acc.accountNo || '—',
      acc.fullName || 'Subscriber',
      acc.plan || 'SwitchConnect',
      `Day ${acc.billingDay || 20}`,
      acc.city || 'Binangonan',
      formatCurrency(acc.accountBalance),
      acc.billingStatus || 'Active'
    ])

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 20,
      head: [['Account # (Overdue)', 'Subscriber', 'Plan', 'Cutoff', 'Location', 'Balance Due', 'Status']],
      body: receivableRows,
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [220, 53, 69] }
    })

    const filename = `SwitchFiber_Accounting_Summary_v1.0_${timestampStr}.pdf`
    doc.save(filename)

    toast.add({
      severity: 'success',
      summary: 'Report Exported',
      detail: `Downloaded: ${filename}`,
      life: 4000
    })
  } catch (err) {
    console.error('Export accounting PDF error:', err)
    toast.add({
      severity: 'error',
      summary: 'Export Failed',
      detail: err.message || 'Could not export PDF report',
      life: 5000
    })
  } finally {
    isExporting.value = false
  }
}
</script>

<style scoped>
.spin-icon {
  animation: spin 1s infinite linear;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.transition-all {
  transition: all 0.2s ease-in-out;
}
</style>
