<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Stock Monitoring, Bin Card &amp; Variance</h1>
        <p class="small text-secondary mt-1 mb-0">
          Bin-card stock summary (Beginning, Stock-In, Transfer Out, Return In, Current Balance), Running Balance ledger linked to MTF slips, and team variance reconciliation.
        </p>
      </div>
      <div class="d-flex gap-2">
        <Button type="button" icon="pi pi-file-excel" label="Export Bin Card & Logs (.xlsx)" severity="secondary" outlined size="small" @click="exportLedger" />
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="loadAll" />
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="summary">INVENTORY ITEMS ({{ summaryRows.length }})</Tab>
          <Tab value="ledger">INVENTORY LOGS ({{ movements.length }})</Tab>
          <Tab value="variance">Team Van Variance ({{ varianceRows.length }})</Tab>
          <Tab value="anomalies">Anomaly Queue ({{ anomalies.length }})</Tab>
        </TabList>

        <TabPanels>
          <!-- Tab 0: INVENTORY ITEMS (Stock Summary / Bin Card matching Image 2) -->
          <TabPanel value="summary">
            <div class="d-flex flex-wrap align-items-end gap-2 py-2">
              <div style="min-width: 210px;">
                <label class="form-label small fw-semibold mb-1">Location</label>
                <Select
                  v-model="summaryLocationId"
                  :options="store.locations"
                  optionLabel="name"
                  optionValue="id"
                  placeholder="Main Warehouse"
                  class="w-100 p-inputtext-sm"
                  @change="onSummaryLocationChanged"
                />
              </div>
              <div style="min-width: 170px;">
                <label class="form-label small fw-semibold mb-1">Category</label>
                <Select
                  v-model="summaryCategoryId"
                  :options="store.categories"
                  optionLabel="name"
                  optionValue="id"
                  placeholder="All Categories"
                  showClear
                  class="w-100 p-inputtext-sm"
                  @change="loadSummary"
                />
              </div>
              <div>
                <label class="form-label small fw-semibold mb-1">From Date</label>
                <input v-model="dateFrom" type="date" class="form-control form-control-sm" @change="reloadSummaryAndLogs" />
              </div>
              <div>
                <label class="form-label small fw-semibold mb-1">To Date</label>
                <input v-model="dateTo" type="date" class="form-control form-control-sm" @change="reloadSummaryAndLogs" />
              </div>
              <div class="input-group input-group-sm" style="max-width: 250px;">
                <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-search"></i></span>
                <input v-model="summarySearch" type="text" class="form-control border-start-0 shadow-none" placeholder="Search Item Code or Description..." @keyup.enter="loadSummary" />
              </div>
              <div class="form-check form-switch mb-1 ms-1">
                <input id="includeZeroToggle" v-model="includeZero" class="form-check-input" type="checkbox" @change="loadSummary" />
                <label class="form-check-label small fw-medium" for="includeZeroToggle">Show zero rows</label>
              </div>
              <Button type="button" label="Apply" size="small" outlined @click="loadSummary" />
            </div>

            <!-- KPI Strip -->
            <div class="row g-2 mb-3 mt-1">
              <div class="col-6 col-md-3">
                <div class="border rounded-3 p-2 bg-body-tertiary">
                  <div class="text-secondary" style="font-size: 0.72rem;">Location</div>
                  <div class="fw-bold small">{{ summaryMeta.locationName || 'Main Warehouse' }}</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="border rounded-3 p-2 bg-body-tertiary">
                  <div class="text-secondary" style="font-size: 0.72rem;">Total Stock-In</div>
                  <div class="fw-bold text-success">{{ formatNum(summaryTotals.stockIn) }}</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="border rounded-3 p-2 bg-body-tertiary">
                  <div class="text-secondary" style="font-size: 0.72rem;">Total Transfer (Out)</div>
                  <div class="fw-bold text-danger">{{ formatNum(summaryTotals.transferOut) }}</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="border rounded-3 p-2 bg-body-tertiary">
                  <div class="text-secondary" style="font-size: 0.72rem;">Total Return (In)</div>
                  <div class="fw-bold text-primary">{{ formatNum(summaryTotals.returnIn) }}</div>
                </div>
              </div>
            </div>

            <DataTable :value="summaryRows" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small">
              <Column field="skuCode" header="Item Code" sortable style="min-width: 120px;">
                <template #body="{ data }"><span class="font-monospace fw-semibold text-primary">{{ data.skuCode }}</span></template>
              </Column>
              <Column field="displayName" header="Item Description" sortable style="min-width: 230px;">
                <template #body="{ data }"><span class="fw-semibold">{{ data.displayName }}</span></template>
              </Column>
              <Column field="categoryName" header="Category" sortable style="min-width: 110px;">
                <template #body="{ data }"><Tag :value="data.categoryName" severity="secondary" /></template>
              </Column>
              <Column field="uom" header="UOM" sortable style="width: 80px;" />
              <Column field="beginningBalance" header="Beginning Balance" sortable class="text-end">
                <template #body="{ data }">{{ formatNum(data.beginningBalance) }}</template>
              </Column>
              <Column field="totalStockIn" header="Total Stock-In" sortable class="text-end">
                <template #body="{ data }">
                  <span :class="data.totalStockIn > 0 ? 'text-success fw-semibold' : 'text-secondary'">{{ formatNum(data.totalStockIn) }}</span>
                </template>
              </Column>
              <Column field="totalTransferOut" header="Total Transfer (Out)" sortable class="text-end">
                <template #body="{ data }">
                  <span :class="data.totalTransferOut > 0 ? 'text-danger fw-semibold' : 'text-secondary'">{{ formatNum(data.totalTransferOut) }}</span>
                </template>
              </Column>
              <Column field="totalReturnIn" header="Total Return (In)" sortable class="text-end">
                <template #body="{ data }">
                  <span :class="data.totalReturnIn > 0 ? 'text-primary fw-semibold' : 'text-secondary'">{{ formatNum(data.totalReturnIn) }}</span>
                </template>
              </Column>
              <Column field="currentBalance" header="Current Balance" sortable class="text-end">
                <template #body="{ data }">
                  <span class="fw-bold" :class="data.isOutOfStock ? 'text-danger' : (data.isLowStock ? 'text-warning' : 'text-body')">
                    {{ formatNum(data.currentBalance) }}
                  </span>
                  <span v-if="data.otherAdjustments" class="text-secondary ms-1" style="font-size: 0.7rem;" :title="`Adjustments: ${data.otherAdjustments}`">
                    ({{ data.otherAdjustments > 0 ? '+' : '' }}{{ formatNum(data.otherAdjustments) }} adj)
                  </span>
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <!-- Tab 1: INVENTORY LOGS (Running Balance Ledger matching Image 2) -->
          <TabPanel value="ledger">
            <div class="d-flex flex-wrap align-items-center gap-2 py-2">
              <div class="input-group input-group-sm" style="max-width: 280px;">
                <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-search"></i></span>
                <input v-model="search" type="text" class="form-control border-start-0 shadow-none" placeholder="SEARCH BOX: MTF #, SKU, SN, Actor, Remarks..." @keyup.enter="loadMovements" />
              </div>
              <Select
                v-model="logsLocationId"
                :options="store.locations"
                optionLabel="name"
                optionValue="id"
                placeholder="All Locations"
                showClear
                class="p-inputtext-sm"
                style="min-width: 200px;"
                @change="loadMovements"
              />
              <Select v-model="movementTypeFilter" :options="MOVEMENT_TYPES" placeholder="All Transaction Types" showClear class="p-inputtext-sm" style="min-width: 205px;" @change="loadMovements" />
              <div class="form-check form-switch mb-0 ms-2">
                <input id="varianceOnlyToggle" v-model="varianceOnly" class="form-check-input" type="checkbox" @change="loadMovements" />
                <label class="form-check-label small fw-medium" for="varianceOnlyToggle">Variance Flags Only</label>
              </div>
              <Button type="button" label="Apply" size="small" outlined @click="loadMovements" />
            </div>

            <DataTable :value="movements" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small mt-2">
              <Column field="occurredAtUtc" header="Date" sortable style="min-width: 145px;">
                <template #body="{ data }">{{ formatDate(data.occurredAtUtc) }}</template>
              </Column>
              <Column field="movementType" header="Transaction Type" sortable style="min-width: 155px;">
                <template #body="{ data }">
                  <Tag :value="data.movementType" :severity="data.hasVariance ? 'danger' : movementSeverity(data.movementType)" />
                </template>
              </Column>
              <Column header="Reference No." style="min-width: 135px;">
                <template #body="{ data }">
                  <button
                    v-if="data.transferFormId"
                    type="button"
                    class="btn btn-link btn-sm p-0 font-monospace fw-bold text-decoration-none"
                    @click="openMtfSlip(data.transferFormId)"
                  >
                    {{ data.referenceId }}
                  </button>
                  <span v-else-if="data.referenceId" class="font-monospace">
                    {{ data.referenceType ? `${data.referenceType} #${data.referenceId}` : data.referenceId }}
                  </span>
                  <span v-else class="text-secondary">—</span>
                </template>
              </Column>
              <Column field="skuCode" header="Item Code" sortable style="min-width: 115px;">
                <template #body="{ data }"><span class="font-monospace text-primary">{{ data.skuCode }}</span></template>
              </Column>
              <Column field="itemDisplayName" header="Item Description" style="min-width: 210px;">
                <template #body="{ data }">
                  <div class="fw-semibold">{{ data.itemDisplayName }}</div>
                  <div v-if="data.fromLocationName || data.toLocationName" class="text-secondary" style="font-size: 0.72rem;">
                    {{ data.fromLocationName || '—' }} → {{ data.toLocationName || data.referenceId || '—' }}
                  </div>
                </template>
              </Column>
              <Column field="consumeUnit" header="UOM" style="width: 75px;" />
              <Column field="inQtyBase" header="In" class="text-end" style="min-width: 80px;">
                <template #body="{ data }">
                  <span v-if="Number(data.inQtyBase) > 0" class="text-success fw-bold">+{{ formatNum(data.inQtyBase) }}</span>
                  <span v-else class="text-secondary">—</span>
                </template>
              </Column>
              <Column field="outQtyBase" header="Out" class="text-end" style="min-width: 80px;">
                <template #body="{ data }">
                  <span v-if="Number(data.outQtyBase) > 0" class="text-danger fw-bold">-{{ formatNum(data.outQtyBase) }}</span>
                  <span v-else class="text-secondary">—</span>
                </template>
              </Column>
              <Column field="runningBalanceBase" header="Running Balance" class="text-end" style="min-width: 120px;">
                <template #body="{ data }">
                  <span v-if="data.runningBalanceBase !== null && data.runningBalanceBase !== undefined" class="fw-bold">
                    {{ formatNum(data.runningBalanceBase) }}
                  </span>
                  <span v-else class="text-secondary">—</span>
                </template>
              </Column>
              <Column field="actorEmail" header="Encoded by" style="min-width: 145px;">
                <template #body="{ data }">
                  <div>{{ data.actorEmail || 'system' }}</div>
                  <div class="text-secondary" style="font-size: 0.72rem;">{{ data.source }}</div>
                </template>
              </Column>
              <Column header="Remarks" style="min-width: 190px;">
                <template #body="{ data }">{{ formatLogRemarks(data) }}</template>
              </Column>
            </DataTable>
          </TabPanel>

          <!-- Tab 2: Team Van Variance -->
          <TabPanel value="variance">
            <div class="d-flex flex-wrap align-items-center gap-2 py-2">
              <Select v-model="teamFilter" :options="store.fieldTeams" optionLabel="name" optionValue="id" placeholder="All Field Teams" showClear class="p-inputtext-sm" style="min-width: 210px;" @change="loadVariance" />
            </div>

            <DataTable :value="varianceRows" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small mt-2">
              <Column field="teamName" header="Team" sortable />
              <Column field="displayName" header="Item" sortable>
                <template #body="{ data }">
                  <span class="fw-semibold">{{ data.displayName }}</span>
                </template>
              </Column>
              <Column field="issuedBase" header="Issued" class="text-end" />
              <Column field="orderUsageBase" header="Used on JO/SO" class="text-end" />
              <Column field="returnedBase" header="Returned" class="text-end" />
              <Column field="adjustmentsBase" header="Adj / Cycle" class="text-end" />
              <Column field="currentOnHandBase" header="Current Van Stock" class="text-end">
                <template #body="{ data }">
                  <span :class="data.isNegative ? 'text-danger fw-bold' : 'fw-semibold'">
                    {{ data.currentOnHandBase }} {{ data.consumeUnit }}
                  </span>
                </template>
              </Column>
              <Column field="varianceEvents" header="Variance Events" class="text-end">
                <template #body="{ data }">
                  <Tag v-if="data.varianceEvents > 0 || data.isNegative" :value="data.isNegative ? 'NEGATIVE' : String(data.varianceEvents)" severity="danger" />
                  <span v-else class="text-secondary">0</span>
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <!-- Tab 3: Anomaly Queue -->
          <TabPanel value="anomalies">
            <DataTable :value="anomalies" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small mt-2">
              <template #empty>
                <div class="text-center py-5 text-secondary">No active anomalies detected.</div>
              </template>
              <Column field="severity" header="Severity" style="width: 100px;">
                <template #body="{ data }">
                  <Tag :value="data.severity" :severity="data.severity === 'HIGH' ? 'danger' : 'warn'" />
                </template>
              </Column>
              <Column field="anomalyType" header="Type" />
              <Column field="title" header="Summary" />
              <Column field="details" header="Details" />
              <Column field="teamName" header="Team" />
              <Column field="occurredAtUtc" header="Detected">
                <template #body="{ data }">{{ formatDate(data.occurredAtUtc) }}</template>
              </Column>
            </DataTable>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>

    <MaterialsTransferSlipModal v-model:visible="slipOpen" :transferId="activeSlipId" @updated="loadAll" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import * as XLSX from 'xlsx'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Select from 'primevue/select'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import MaterialsTransferSlipModal from '../../components/MaterialsTransferSlipModal.vue'
import InventoryV2Service from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()
const MOVEMENT_TYPES = [
  'OPENING_BALANCE', 'STOCK_IN', 'ISSUE_TO_TEAM', 'RETURN_TO_WAREHOUSE',
  'TRANSFER_REVERSAL', 'ORDER_USAGE', 'ORDER_USAGE_REVERSAL', 'PULLOUT_RECOVERY',
  'DEFECTIVE_WRITE_OFF', 'STOCK_ADJUSTMENT', 'SITE_OUT', 'CYCLE_COUNT_ADJUSTMENT'
]

const activeTab = ref('summary')
const loading = ref(false)
const search = ref('')
const movementTypeFilter = ref(null)
const varianceOnly = ref(false)
const teamFilter = ref(null)

const summaryLocationId = ref(null)
const logsLocationId = ref(null)
const summaryCategoryId = ref(null)
const summarySearch = ref('')
const includeZero = ref(false)
const dateFrom = ref('')
const dateTo = ref('')

const summaryMeta = ref({ locationName: 'Main Warehouse' })
const summaryRows = ref([])
const movements = ref([])
const varianceRows = ref([])
const anomalies = ref([])

const slipOpen = ref(false)
const activeSlipId = ref(null)

const summaryTotals = computed(() => {
  let stockIn = 0
  let transferOut = 0
  let returnIn = 0
  for (const r of summaryRows.value) {
    stockIn += Number(r.totalStockIn || 0)
    transferOut += Number(r.totalTransferOut || 0)
    returnIn += Number(r.totalReturnIn || 0)
  }
  return { stockIn, transferOut, returnIn }
})

const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')
const formatNum = (val) => {
  const num = Number(val ?? 0)
  return Number.isInteger(num) ? num.toLocaleString() : num.toLocaleString(undefined, { maximumFractionDigits: 3 })
}

const toManilaRangeIso = (dateStr, isEnd) => {
  if (!dateStr) return undefined
  return new Date(`${dateStr}T${isEnd ? '23:59:59.999' : '00:00:00.000'}+08:00`).toISOString()
}

function movementSeverity(t) {
  if (t === 'STOCK_IN' || t === 'RETURN_TO_WAREHOUSE' || t === 'ORDER_USAGE_REVERSAL' || t === 'TRANSFER_REVERSAL') return 'success'
  if (t === 'ISSUE_TO_TEAM' || t === 'ORDER_USAGE' || t === 'SITE_OUT') return 'info'
  if (t === 'DEFECTIVE_WRITE_OFF') return 'danger'
  return 'secondary'
}

function formatLogRemarks(m) {
  const parts = []
  if (m.serialNumber) parts.push(`SN: ${m.serialNumber}`)
  if (m.orderCustomerName) parts.push(m.orderCustomerName)
  if (m.remarks) parts.push(m.remarks)
  return parts.join(' · ') || '—'
}

function openMtfSlip(id) {
  activeSlipId.value = id
  slipOpen.value = true
}

async function loadSummary() {
  const res = await InventoryV2Service.getStockSummary({
    locationId: summaryLocationId.value || undefined,
    categoryId: summaryCategoryId.value || undefined,
    search: summarySearch.value.trim() || undefined,
    fromUtc: toManilaRangeIso(dateFrom.value, false),
    toUtc: toManilaRangeIso(dateTo.value, true),
    includeZero: includeZero.value
  })
  summaryMeta.value = {
    locationId: res.locationId,
    locationName: res.locationName,
    locationCode: res.locationCode
  }
  summaryRows.value = res.rows || []
}

async function loadMovements() {
  movements.value = await InventoryV2Service.getMovements({
    locationId: logsLocationId.value || undefined,
    movementType: movementTypeFilter.value || undefined,
    hasVarianceOnly: varianceOnly.value || undefined,
    fromUtc: toManilaRangeIso(dateFrom.value, false),
    toUtc: toManilaRangeIso(dateTo.value, true),
    search: search.value.trim() || undefined,
    limit: 500
  })
}

async function loadVariance() {
  varianceRows.value = await InventoryV2Service.getTeamVarianceReport({
    teamId: teamFilter.value || undefined
  })
}

async function onSummaryLocationChanged() {
  logsLocationId.value = summaryLocationId.value
  await Promise.all([loadSummary(), loadMovements()])
}

async function reloadSummaryAndLogs() {
  await Promise.all([loadSummary(), loadMovements()])
}

async function loadAll() {
  loading.value = true
  try {
    await store.loadReferenceData()
    if (!summaryLocationId.value && store.warehouseLocation?.id) {
      summaryLocationId.value = store.warehouseLocation.id
      logsLocationId.value = store.warehouseLocation.id
    }
    await Promise.all([
      loadSummary(),
      loadMovements(),
      loadVariance(),
      InventoryV2Service.getAnomalies().then(res => { anomalies.value = res })
    ])
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Monitoring Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

function exportLedger() {
  const summarySheetRows = summaryRows.value.map(r => ({
    'Item Code': r.skuCode,
    'Item Description': r.displayName,
    Category: r.categoryName,
    UOM: r.uom,
    'Beginning Balance': Number(r.beginningBalance ?? 0),
    'Total Stock-In': Number(r.totalStockIn ?? 0),
    'Total Transfer (Out)': Number(r.totalTransferOut ?? 0),
    'Total Return (In)': Number(r.totalReturnIn ?? 0),
    'Current Balance': Number(r.currentBalance ?? 0)
  }))

  const logSheetRows = movements.value.map(m => ({
    Date: m.occurredAtUtc ? new Date(m.occurredAtUtc).toLocaleString() : '',
    'Transaction Type': m.movementType,
    'Reference No.': m.referenceId || m.referenceType || '',
    'Item Code': m.skuCode,
    'Item Description': m.itemDisplayName,
    UOM: m.consumeUnit,
    In: Number(m.inQtyBase || 0) > 0 ? Number(m.inQtyBase) : 0,
    Out: Number(m.outQtyBase || 0) > 0 ? Number(m.outQtyBase) : 0,
    'Running Balance': m.runningBalanceBase !== null && m.runningBalanceBase !== undefined ? Number(m.runningBalanceBase) : '',
    'Encoded by': m.actorEmail || 'system',
    Remarks: formatLogRemarks(m) === '—' ? '' : formatLogRemarks(m)
  }))

  const wb = XLSX.utils.book_new()
  const wsSummary = XLSX.utils.json_to_sheet(summarySheetRows)
  const wsLogs = XLSX.utils.json_to_sheet(logSheetRows)
  XLSX.utils.book_append_sheet(wb, wsSummary, 'INVENTORY ITEMS')
  XLSX.utils.book_append_sheet(wb, wsLogs, 'INVENTORY LOGS')
  XLSX.writeFile(wb, `switchfiber_inventory_bincard_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

onMounted(loadAll)
</script>
