<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Material Usage & Team Variance Monitoring</h1>
        <p class="small text-secondary mt-1 mb-0">
          Full stock movement ledger linked to Job/Service Orders, per-team van accountability reconciliation, and anomaly flags.
        </p>
      </div>
      <div class="d-flex gap-2">
        <Button type="button" icon="pi pi-file-excel" label="Export Ledger (.xlsx)" severity="secondary" outlined size="small" @click="exportLedger" />
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="loadAll" />
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="ledger">Stock Movement Ledger ({{ movements.length }})</Tab>
          <Tab value="variance">Team Van Variance ({{ varianceRows.length }})</Tab>
          <Tab value="anomalies">Anomaly Queue ({{ anomalies.length }})</Tab>
        </TabList>

        <TabPanels>
          <TabPanel value="ledger">
            <div class="d-flex flex-wrap align-items-center gap-2 py-2">
              <div class="input-group input-group-sm" style="max-width: 280px;">
                <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-search"></i></span>
                <input v-model="search" type="text" class="form-control border-start-0 shadow-none" placeholder="Search SKU, SN, Order #, Actor..." @keyup.enter="loadMovements" />
              </div>
              <Select v-model="movementTypeFilter" :options="MOVEMENT_TYPES" placeholder="All Movement Types" showClear class="p-inputtext-sm" style="min-width: 210px;" @change="loadMovements" />
              <div class="form-check form-switch mb-0 ms-2">
                <input id="varianceOnlyToggle" v-model="varianceOnly" class="form-check-input" type="checkbox" @change="loadMovements" />
                <label class="form-check-label small fw-medium" for="varianceOnlyToggle">Variance Flags Only</label>
              </div>
              <Button type="button" label="Apply" size="small" outlined @click="loadMovements" />
            </div>

            <DataTable :value="movements" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small mt-2">
              <Column field="occurredAtUtc" header="Timestamp" sortable>
                <template #body="{ data }">{{ formatDate(data.occurredAtUtc) }}</template>
              </Column>
              <Column field="movementType" header="Movement" sortable>
                <template #body="{ data }">
                  <Tag :value="data.movementType" :severity="data.hasVariance ? 'danger' : 'secondary'" />
                </template>
              </Column>
              <Column field="itemDisplayName" header="Item">
                <template #body="{ data }">
                  <div class="fw-semibold">{{ data.itemDisplayName }}</div>
                  <div class="text-secondary" style="font-size: 0.72rem;">{{ data.skuCode }} <span v-if="data.serialNumber" class="font-monospace">· SN: {{ data.serialNumber }}</span></div>
                </template>
              </Column>
              <Column header="Route">
                <template #body="{ data }">{{ data.fromLocationName || '—' }} → {{ data.toLocationName || data.referenceId || '—' }}</template>
              </Column>
              <Column header="Order / Ref">
                <template #body="{ data }">
                  <span v-if="data.referenceType">{{ data.referenceType }} #{{ data.referenceId }}</span>
                  <div v-if="data.orderCustomerName" class="text-secondary" style="font-size: 0.72rem;">{{ data.orderCustomerName }}</div>
                </template>
              </Column>
              <Column header="Qty">
                <template #body="{ data }"><span class="fw-semibold">{{ data.quantityBase }} {{ data.consumeUnit }}</span></template>
              </Column>
              <Column field="actorEmail" header="Actor / Source">
                <template #body="{ data }">
                  <div>{{ data.actorEmail || 'system' }}</div>
                  <div class="text-secondary" style="font-size: 0.72rem;">{{ data.source }}</div>
                </template>
              </Column>
            </DataTable>
          </TabPanel>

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
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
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
import InventoryV2Service from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()
const MOVEMENT_TYPES = [
  'OPENING_BALANCE', 'STOCK_IN', 'ISSUE_TO_TEAM', 'RETURN_TO_WAREHOUSE',
  'ORDER_USAGE', 'ORDER_USAGE_REVERSAL', 'PULLOUT_RECOVERY',
  'DEFECTIVE_WRITE_OFF', 'STOCK_ADJUSTMENT', 'SITE_OUT', 'CYCLE_COUNT_ADJUSTMENT'
]

const activeTab = ref('ledger')
const loading = ref(false)
const search = ref('')
const movementTypeFilter = ref(null)
const varianceOnly = ref(false)
const teamFilter = ref(null)

const movements = ref([])
const varianceRows = ref([])
const anomalies = ref([])

const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

async function loadMovements() {
  movements.value = await InventoryV2Service.getMovements({
    movementType: movementTypeFilter.value || undefined,
    hasVarianceOnly: varianceOnly.value || undefined,
    search: search.value.trim() || undefined,
    limit: 500
  })
}

async function loadVariance() {
  varianceRows.value = await InventoryV2Service.getTeamVarianceReport({
    teamId: teamFilter.value || undefined
  })
}

async function loadAll() {
  loading.value = true
  try {
    await store.loadReferenceData()
    await Promise.all([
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
  const rows = movements.value.map(m => ({
    Timestamp: m.occurredAtUtc,
    Type: m.movementType,
    SKU: m.skuCode,
    Item: m.itemDisplayName,
    From: m.fromLocationName || '',
    To: m.toLocationName || '',
    QtyBase: m.quantityBase,
    Unit: m.consumeUnit,
    ReferenceType: m.referenceType || '',
    ReferenceId: m.referenceId || '',
    SerialNumber: m.serialNumber || '',
    Variance: m.hasVariance ? 'YES' : 'NO',
    Actor: m.actorEmail || '',
    Source: m.source
  }))
  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'StockMovements')
  XLSX.writeFile(wb, `switchfiber_inventory_ledger_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

onMounted(loadAll)
</script>
