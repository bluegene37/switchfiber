<template>
  <div class="d-flex flex-column gap-4">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Warehouse Operations &amp; Transfers</h1>
        <p class="small text-secondary mt-1 mb-0">
          Receive supplier deliveries, issue Materials Transfer Forms (MTF) with Tech App sign-off, inspect pulled-out modems, and run cycle counts.
        </p>
      </div>
      <Button type="button" icon="pi pi-refresh" label="Reload Catalog" severity="secondary" outlined size="small" :loading="loading" @click="reload" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="stock-in">Stock IN (Supplier)</Tab>
          <Tab value="issue">Materials Transfer Form (MTF)</Tab>
          <Tab value="transfers">MTF History ({{ pendingTransferCount }} pending)</Tab>
          <Tab value="returns">Returns &amp; Pullout Inspection ({{ pendingPullouts.length }})</Tab>
          <Tab value="cycle">Cycle Count &amp; Adjustment</Tab>
        </TabList>

        <TabPanels>
          <!-- 1. Stock IN -->
          <TabPanel value="stock-in">
            <div class="row g-3 pt-2">
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Supplier</label>
                <Select v-model="stockInForm.supplierId" :options="store.suppliers" optionLabel="name" optionValue="id" placeholder="Optional supplier" showClear class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Delivery Receipt / PO Reference</label>
                <input v-model="stockInForm.deliveryReference" type="text" class="form-control form-control-sm" placeholder="DR-2026-001" />
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Remarks</label>
                <input v-model="stockInForm.remarks" type="text" class="form-control form-control-sm" placeholder="Notes" />
              </div>
            </div>

            <div class="mt-3 d-flex flex-column gap-2">
              <div class="d-flex justify-content-between align-items-center">
                <h3 class="fs-6 fw-bold mb-0">Delivery Lines</h3>
                <Button type="button" icon="pi pi-plus" label="Add Line" size="small" outlined @click="addStockInLine" />
              </div>

              <div v-for="(line, idx) in stockInForm.lines" :key="idx" class="border rounded-3 p-3 bg-body-tertiary">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-md-5">
                    <label class="form-label small fw-medium mb-1">Item *</label>
                    <Select v-model="line.itemId" :options="store.items" optionLabel="displayName" optionValue="id" filter placeholder="Select item" class="w-100 p-inputtext-sm" @change="onLineItemPicked(line, 'stockUnit')" />
                  </div>
                  <div class="col-6 col-md-2">
                    <label class="form-label small fw-medium mb-1">Qty *</label>
                    <input v-model.number="line.quantity" type="number" min="0" step="0.01" class="form-control form-control-sm" />
                  </div>
                  <div class="col-6 col-md-2">
                    <label class="form-label small fw-medium mb-1">Unit</label>
                    <Select v-model="line.unit" :options="unitChoicesFor(line.itemId)" class="w-100 p-inputtext-sm" />
                  </div>
                  <div class="col-12 col-md-3 d-flex justify-content-end gap-2">
                    <Button v-if="stockInForm.lines.length > 1" type="button" icon="pi pi-trash" severity="danger" text size="small" @click="stockInForm.lines.splice(idx, 1)" />
                  </div>
                  <div v-if="isSerializedItem(line.itemId)" class="col-12 mt-2">
                    <label class="form-label small fw-medium mb-1">ONT / Modem Serial Numbers (one per line or comma-separated)</label>
                    <textarea v-model="line.serialText" rows="2" class="form-control form-control-sm font-monospace" placeholder="HWTC12345678&#10;HWTC12345679"></textarea>
                  </div>
                </div>
              </div>

              <div class="d-flex justify-content-end mt-2">
                <Button type="button" icon="pi pi-check" label="Post Stock IN" :loading="submitting" @click="submitStockIn" />
              </div>
            </div>
          </TabPanel>

          <!-- 2. Materials Transfer Form (MTF) Creation -->
          <TabPanel value="issue">
            <div class="row g-3 pt-2">
              <div class="col-12 col-md-3">
                <label class="form-label small fw-semibold">Transfer Type *</label>
                <Select
                  v-model="mtfForm.transferType"
                  :options="TRANSFER_TYPE_OPTIONS"
                  optionLabel="label"
                  optionValue="value"
                  class="w-100 p-inputtext-sm"
                />
              </div>

              <div v-if="mtfForm.transferType !== 'SITE_OUT'" class="col-12 col-md-4">
                <label class="form-label small fw-semibold">
                  {{ mtfForm.transferType === 'RETURN_TO_WAREHOUSE' ? 'Source Field Team *' : 'Target Field Team *' }}
                </label>
                <Select
                  v-model="mtfForm.teamId"
                  :options="store.fieldTeams"
                  optionLabel="name"
                  optionValue="id"
                  placeholder="Select Tech Team"
                  class="w-100 p-inputtext-sm"
                />
              </div>

              <div v-else class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Site / OSP Project Destination *</label>
                <input
                  v-model="mtfForm.destinationLabel"
                  type="text"
                  class="form-control form-control-sm"
                  placeholder="e.g. Brgy. San Jose OSP Backbone Build"
                />
              </div>

              <div class="col-6 col-md-2">
                <label class="form-label small fw-semibold">Transfer Date *</label>
                <input v-model="mtfForm.transferDate" type="date" class="form-control form-control-sm" />
              </div>

              <div class="col-6 col-md-3">
                <label class="form-label small fw-semibold">Reference # (Optional)</label>
                <input v-model="mtfForm.referenceNo" type="text" class="form-control form-control-sm font-monospace" placeholder="Auto (MTF-2026-####)" />
              </div>

              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Load Material Kit Preset</label>
                <div class="d-flex gap-2">
                  <Select v-model="selectedKitId" :options="store.kits" optionLabel="name" optionValue="id" placeholder="Optional kit preset" class="flex-grow-1 p-inputtext-sm" />
                  <Button type="button" label="Apply" size="small" outlined :disabled="!selectedKitId" @click="applyKitToMtf" />
                </div>
              </div>

              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Released By (Name)</label>
                <input v-model="mtfForm.releasedByName" type="text" class="form-control form-control-sm" placeholder="Warehouse Custodian" />
              </div>

              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">General Remarks</label>
                <input v-model="mtfForm.remarks" type="text" class="form-control form-control-sm" placeholder="Morning dispatch / OSP rollout" />
              </div>

              <div v-if="mtfForm.transferType === 'ISSUE_TO_TEAM'" class="col-12 d-flex flex-wrap align-items-center gap-3 pt-1">
                <div class="form-check form-switch mb-0">
                  <input id="immediateReceiptToggle" v-model="mtfForm.immediateReceipt" class="form-check-input" type="checkbox" />
                  <label class="form-check-label small fw-medium" for="immediateReceiptToggle">
                    Immediate Receipt (signed on paper / in person instead of waiting for Tech App sign-off)
                  </label>
                </div>
                <div v-if="mtfForm.immediateReceipt" style="min-width: 240px;">
                  <input v-model="mtfForm.receivedByName" type="text" class="form-control form-control-sm" placeholder="Received By (Technician Name)" />
                </div>
              </div>
            </div>

            <div class="mt-3 d-flex flex-column gap-2">
              <div class="d-flex justify-content-between align-items-center">
                <h3 class="fs-6 fw-bold mb-0">
                  Transfer Line Items ({{ mtfForm.transferType === 'RETURN_TO_WAREHOUSE' ? 'Team Van → Warehouse' : 'From Main Warehouse' }})
                </h3>
                <Button type="button" icon="pi pi-plus" label="Add Line" size="small" outlined @click="addMtfLine" />
              </div>

              <div v-for="(line, idx) in mtfForm.lines" :key="idx" class="border rounded-3 p-3 bg-body-tertiary">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-md-4">
                    <label class="form-label small fw-medium mb-1">#{{ idx + 1 }} · Material / SKU *</label>
                    <Select v-model="line.itemId" :options="consumableAndCpeItems" optionLabel="displayName" optionValue="id" filter placeholder="Select item" class="w-100 p-inputtext-sm" @change="onLineItemPicked(line, 'consumeUnit')" />
                  </div>
                  <div class="col-4 col-md-2">
                    <label class="form-label small fw-medium mb-1">Requested Qty *</label>
                    <input v-model.number="line.requestedQty" type="number" min="0" step="0.01" class="form-control form-control-sm" @input="syncIssuedWithRequested(line)" />
                  </div>
                  <div class="col-4 col-md-2">
                    <label class="form-label small fw-medium mb-1">Actual Issued *</label>
                    <input v-model.number="line.actualIssuedQty" type="number" min="0" step="0.01" class="form-control form-control-sm" @input="line.issuedDirty = true" />
                  </div>
                  <div class="col-4 col-md-1">
                    <label class="form-label small fw-medium mb-1">UOM</label>
                    <Select v-model="line.unit" :options="unitChoicesFor(line.itemId)" class="w-100 p-inputtext-sm" />
                  </div>
                  <div class="col-12 col-md-3 d-flex align-items-end gap-2">
                    <div class="flex-grow-1">
                      <label class="form-label small fw-medium mb-1">
                        Remarks <span v-if="line.itemId" class="text-secondary">(WH: {{ warehouseQtyText(line.itemId) }})</span>
                      </label>
                      <input v-model="line.remarks" type="text" class="form-control form-control-sm" placeholder="Line notes" />
                    </div>
                    <Button v-if="mtfForm.lines.length > 1" type="button" icon="pi pi-trash" severity="danger" text size="small" @click="mtfForm.lines.splice(idx, 1)" />
                  </div>
                  <div v-if="isSerializedItem(line.itemId)" class="col-12 mt-2">
                    <label class="form-label small fw-medium mb-1">Modem / ONT Serial Numbers (one per line or comma-separated)</label>
                    <textarea v-model="line.serialText" rows="2" class="form-control form-control-sm font-monospace" placeholder="Enter serials separated by newline or comma"></textarea>
                  </div>
                </div>
              </div>

              <div class="d-flex justify-content-end gap-2 mt-2">
                <Button type="button" icon="pi pi-file-check" label="Create Materials Transfer Form & Open Slip" :loading="submitting" @click="submitMtfForm" />
              </div>
            </div>
          </TabPanel>

          <!-- 3. Materials Transfer Form History -->
          <TabPanel value="transfers">
            <div class="d-flex flex-wrap align-items-center gap-2 py-2">
              <div class="input-group input-group-sm" style="max-width: 280px;">
                <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-search"></i></span>
                <input v-model="transferFilters.search" type="text" class="form-control border-start-0 shadow-none" placeholder="Search MTF #, team, site, receiver..." @keyup.enter="loadTransfers" />
              </div>
              <Select
                v-model="transferFilters.status"
                :options="MTF_STATUS_FILTER_OPTIONS"
                optionLabel="label"
                optionValue="value"
                placeholder="All Statuses"
                showClear
                class="p-inputtext-sm"
                style="min-width: 190px;"
                @change="loadTransfers"
              />
              <Select
                v-model="transferFilters.transferType"
                :options="TRANSFER_TYPE_OPTIONS"
                optionLabel="label"
                optionValue="value"
                placeholder="All Types"
                showClear
                class="p-inputtext-sm"
                style="min-width: 190px;"
                @change="loadTransfers"
              />
              <Button type="button" label="Apply" size="small" outlined @click="loadTransfers" />
            </div>

            <DataTable :value="transfers" :loading="loading" paginator :rows="20" rowHover class="p-datatable-sm small mt-2">
              <template #empty>
                <div class="text-center py-5 text-secondary">No Materials Transfer Forms match your filters.</div>
              </template>
              <Column field="referenceNo" header="Reference #" sortable>
                <template #body="{ data }">
                  <button type="button" class="btn btn-link btn-sm p-0 font-monospace fw-bold text-decoration-none" @click="openSlip(data.id)">
                    {{ data.referenceNo }}
                  </button>
                </template>
              </Column>
              <Column field="transferDate" header="Date" sortable>
                <template #body="{ data }">{{ formatDateOnly(data.transferDate) }}</template>
              </Column>
              <Column field="transferType" header="Type">
                <template #body="{ data }">
                  <Tag :value="transferTypeLabel(data.transferType)" :severity="transferTypeSeverity(data.transferType)" />
                </template>
              </Column>
              <Column header="Route">
                <template #body="{ data }">
                  {{ data.fromLocationName }} → <strong>{{ data.destinationLabel || data.toLocationName }}</strong>
                </template>
              </Column>
              <Column field="lineCount" header="Lines" class="text-end" />
              <Column field="releasedByName" header="Released By" />
              <Column header="Received By">
                <template #body="{ data }">
                  <span v-if="data.receivedByName">{{ data.receivedByName }}</span>
                  <span v-else class="text-secondary">—</span>
                  <i v-if="data.hasReceivedSignature" class="pi pi-verified text-success ms-1" title="Digital signature captured"></i>
                </template>
              </Column>
              <Column field="status" header="Custody Status" sortable>
                <template #body="{ data }">
                  <Tag :value="transferStatusMeta(data.status).label" :severity="transferStatusMeta(data.status).severity" />
                </template>
              </Column>
              <Column header="Slip" class="text-end">
                <template #body="{ data }">
                  <Button type="button" icon="pi pi-print" label="View / Print" size="small" outlined @click="openSlip(data.id)" />
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <!-- 4. Returns & Pullout Inspection -->
          <TabPanel value="returns">
            <div class="row g-4 pt-2">
              <div class="col-12 col-lg-5">
                <div class="border rounded-3 p-3 bg-body-tertiary d-flex flex-column gap-3">
                  <h3 class="fs-6 fw-bold mb-0">Quick Return Unused Stock from Team Van</h3>
                  <div>
                    <label class="form-label small fw-medium mb-1">From Team *</label>
                    <Select v-model="returnForm.teamId" :options="store.fieldTeams" optionLabel="name" optionValue="id" placeholder="Select Team" class="w-100 p-inputtext-sm" />
                  </div>
                  <div>
                    <label class="form-label small fw-medium mb-1">Item *</label>
                    <Select v-model="returnForm.itemId" :options="consumableAndCpeItems" optionLabel="displayName" optionValue="id" filter placeholder="Select Item" class="w-100 p-inputtext-sm" @change="onLineItemPicked(returnForm, 'consumeUnit')" />
                  </div>
                  <div class="row g-2">
                    <div class="col-6">
                      <label class="form-label small fw-medium mb-1">Qty *</label>
                      <input v-model.number="returnForm.quantity" type="number" min="0" step="0.01" class="form-control form-control-sm" />
                    </div>
                    <div class="col-6">
                      <label class="form-label small fw-medium mb-1">Unit</label>
                      <Select v-model="returnForm.unit" :options="unitChoicesFor(returnForm.itemId)" class="w-100 p-inputtext-sm" />
                    </div>
                  </div>
                  <div v-if="isSerializedItem(returnForm.itemId)">
                    <label class="form-label small fw-medium mb-1">Serial Numbers</label>
                    <textarea v-model="returnForm.serialText" rows="2" class="form-control form-control-sm font-monospace"></textarea>
                  </div>
                  <div>
                    <label class="form-label small fw-medium mb-1">Remarks</label>
                    <input v-model="returnForm.remarks" type="text" class="form-control form-control-sm" />
                  </div>
                  <Button type="button" icon="pi pi-replay" label="Return to Main Warehouse" :loading="submitting" @click="submitReturnToWarehouse" />
                </div>
              </div>

              <div class="col-12 col-lg-7">
                <h3 class="fs-6 fw-bold mb-2">Pending Service-Order Pullout Modems</h3>
                <div class="table-responsive border rounded-3">
                  <table class="table table-sm table-hover align-middle mb-0 small">
                    <thead class="bg-body-tertiary text-secondary">
                      <tr>
                        <th class="ps-3 py-2">Serial #</th>
                        <th class="py-2">Model</th>
                        <th class="py-2">Team / SO</th>
                        <th class="py-2 text-end pe-3">Inspect</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-if="pendingPullouts.length === 0">
                        <td colspan="4" class="text-center py-4 text-secondary">No pulled-out modems waiting for warehouse inspection.</td>
                      </tr>
                      <tr v-for="u in pendingPullouts" :key="u.id">
                        <td class="ps-3 font-monospace fw-semibold">{{ u.serialNumber }}</td>
                        <td>{{ u.itemDisplayName }}</td>
                        <td>{{ u.currentTeamName || '—' }} · {{ u.lastOrderType || '' }} #{{ u.lastOrderId || '' }}</td>
                        <td class="text-end pe-3">
                          <div class="d-inline-flex gap-1">
                            <Button label="Restock Good" severity="success" size="small" outlined @click="inspectPullout(u, 'RESTOCK_GOOD')" />
                            <Button label="Defective" severity="danger" size="small" outlined @click="inspectPullout(u, 'MARK_DEFECTIVE')" />
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </TabPanel>

          <!-- 5. Cycle Count & Adjustment -->
          <TabPanel value="cycle">
            <div class="row g-3 pt-2">
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Location to Count *</label>
                <Select v-model="cycleForm.locationId" :options="store.locations" optionLabel="name" optionValue="id" placeholder="Select Warehouse or Team Van" class="w-100 p-inputtext-sm" />
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Count Reference</label>
                <input v-model="cycleForm.referenceNo" type="text" class="form-control form-control-sm" placeholder="CC-WEEKLY-01" />
              </div>
              <div class="col-12 col-md-4">
                <label class="form-label small fw-semibold">Notes</label>
                <input v-model="cycleForm.remarks" type="text" class="form-control form-control-sm" placeholder="Physical count verification" />
              </div>
            </div>

            <div class="mt-3 d-flex flex-column gap-2">
              <div class="d-flex justify-content-between align-items-center">
                <h3 class="fs-6 fw-bold mb-0">Physical Counted Quantities</h3>
                <Button type="button" icon="pi pi-plus" label="Add Line" size="small" outlined @click="addCycleLine" />
              </div>

              <div v-for="(line, idx) in cycleForm.lines" :key="idx" class="border rounded-3 p-3 bg-body-tertiary">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-md-5">
                    <label class="form-label small fw-medium mb-1">Item *</label>
                    <Select v-model="line.itemId" :options="store.items" optionLabel="displayName" optionValue="id" filter placeholder="Select item" class="w-100 p-inputtext-sm" @change="onLineItemPicked(line, 'consumeUnit')" />
                  </div>
                  <div class="col-6 col-md-3">
                    <label class="form-label small fw-medium mb-1">Actual Physical Qty *</label>
                    <input v-model.number="line.countedQuantity" type="number" min="0" step="0.01" class="form-control form-control-sm" />
                  </div>
                  <div class="col-6 col-md-2">
                    <label class="form-label small fw-medium mb-1">Unit</label>
                    <Select v-model="line.unit" :options="unitChoicesFor(line.itemId)" class="w-100 p-inputtext-sm" />
                  </div>
                  <div class="col-12 col-md-2 text-end">
                    <Button v-if="cycleForm.lines.length > 1" type="button" icon="pi pi-trash" severity="danger" text size="small" @click="cycleForm.lines.splice(idx, 1)" />
                  </div>
                </div>
              </div>

              <div class="d-flex justify-content-end mt-2">
                <Button type="button" icon="pi pi-check-square" label="Post Cycle Count Variance" :loading="submitting" @click="submitCycleCount" />
              </div>
            </div>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>

    <MaterialsTransferSlipModal v-model:visible="slipOpen" :transferId="activeSlipId" @updated="onSlipUpdated" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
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
import InventoryV2Service, { TRANSFER_STATUS_META, TRANSFER_TYPE_OPTIONS } from '../../services/inventory.js'
import { useAuthStore } from '../../stores/auth.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const auth = useAuthStore()
const store = useInventoryStore()

const MTF_STATUS_FILTER_OPTIONS = [
  { value: 'PENDING_RECEIPT', label: 'Pending Tech Sign-Off' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'CANCELLED', label: 'Cancelled' }
]

const todayIso = () => new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
const defaultReleasedBy = () => {
  const u = auth.user
  if (!u) return 'Warehouse'
  const full = `${u.fname || ''} ${u.lname || ''}`.trim()
  return full || u.username || u.email || 'Warehouse'
}

const activeTab = ref('issue')
const loading = ref(false)
const submitting = ref(false)
const selectedKitId = ref(null)
const pendingPullouts = ref([])
const transfers = ref([])
const slipOpen = ref(false)
const activeSlipId = ref(null)

const transferFilters = ref({
  search: '',
  status: null,
  transferType: null
})

const stockInForm = ref({
  supplierId: null,
  deliveryReference: '',
  remarks: '',
  lines: [{ itemId: null, quantity: 1, unit: 'PCS', serialText: '' }]
})

const makeMtfLine = () => ({
  itemId: null,
  requestedQty: 1,
  actualIssuedQty: 1,
  issuedDirty: false,
  unit: 'PCS',
  serialText: '',
  remarks: ''
})

const mtfForm = ref({
  transferType: 'ISSUE_TO_TEAM',
  teamId: null,
  destinationLabel: '',
  transferDate: todayIso(),
  referenceNo: '',
  releasedByName: defaultReleasedBy(),
  receivedByName: '',
  immediateReceipt: false,
  remarks: '',
  lines: [makeMtfLine()]
})

const returnForm = ref({
  teamId: null,
  itemId: null,
  quantity: 1,
  unit: 'PCS',
  serialText: '',
  remarks: ''
})

const cycleForm = ref({
  locationId: null,
  referenceNo: '',
  remarks: '',
  lines: [{ itemId: null, countedQuantity: 0, unit: 'PCS' }]
})

const consumableAndCpeItems = computed(() =>
  store.items.filter(i => i.trackingMode === 'CONSUMABLE' || i.trackingMode === 'SERIALIZED_CPE')
)

const pendingTransferCount = computed(() =>
  transfers.value.filter(t => t.status === 'PENDING_RECEIPT').length
)

const findItem = (id) => store.items.find(i => i.id === id)
const isSerializedItem = (id) => findItem(id)?.trackingMode === 'SERIALIZED_CPE'
const warehouseQtyText = (id) => {
  const item = findItem(id)
  return item ? `${Number(item.warehouseQtyBase || 0).toLocaleString()} ${item.consumeUnit}` : '—'
}
const unitChoicesFor = (id) => {
  const item = findItem(id)
  if (!item) return ['PCS']
  return item.stockUnit === item.consumeUnit ? [item.consumeUnit] : [item.consumeUnit, item.stockUnit]
}

const formatDateOnly = (iso) => (iso ? String(iso).slice(0, 10) : '—')
const transferStatusMeta = (s) => TRANSFER_STATUS_META[s] || { label: s, severity: 'secondary' }
const transferTypeLabel = (t) => TRANSFER_TYPE_OPTIONS.find(x => x.value === t)?.label || t
const transferTypeSeverity = (t) => TRANSFER_TYPE_OPTIONS.find(x => x.value === t)?.severity || 'secondary'

function onLineItemPicked(line, preferField) {
  const item = findItem(line.itemId)
  if (item) {
    line.unit = item[preferField] || item.consumeUnit
  }
}

function syncIssuedWithRequested(line) {
  if (!line.issuedDirty) {
    line.actualIssuedQty = line.requestedQty
  }
}

function parseSerials(text) {
  return String(text || '')
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean)
}

function addStockInLine() {
  stockInForm.value.lines.push({ itemId: null, quantity: 1, unit: 'PCS', serialText: '' })
}

function addMtfLine() {
  mtfForm.value.lines.push(makeMtfLine())
}

function addCycleLine() {
  cycleForm.value.lines.push({ itemId: null, countedQuantity: 0, unit: 'PCS' })
}

function applyKitToMtf() {
  const kit = store.kits.find(k => k.id === selectedKitId.value)
  if (!kit) return
  mtfForm.value.lines = kit.items.map(k => ({
    itemId: k.itemId,
    requestedQty: Number(k.defaultQuantity),
    actualIssuedQty: Number(k.defaultQuantity),
    issuedDirty: false,
    unit: k.unit,
    serialText: '',
    remarks: ''
  }))
}

function openSlip(id) {
  activeSlipId.value = id
  slipOpen.value = true
}

async function onSlipUpdated() {
  await reload()
}

async function loadTransfers() {
  transfers.value = await InventoryV2Service.getTransfers({
    search: transferFilters.value.search.trim() || undefined,
    status: transferFilters.value.status || undefined,
    transferType: transferFilters.value.transferType || undefined,
    limit: 200
  })
}

async function submitStockIn() {
  const valid = stockInForm.value.lines.filter(l => l.itemId && (l.quantity > 0 || parseSerials(l.serialText).length > 0))
  if (!valid.length) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Add at least one item with positive quantity.', life: 3000 })
    return
  }
  submitting.value = true
  try {
    const res = await InventoryV2Service.stockIn({
      supplierId: stockInForm.value.supplierId,
      deliveryReference: stockInForm.value.deliveryReference,
      remarks: stockInForm.value.remarks,
      lines: valid.map(l => ({
        itemId: l.itemId,
        quantity: l.quantity,
        unit: l.unit,
        serialNumbers: parseSerials(l.serialText)
      }))
    })
    toast.add({ severity: 'success', summary: 'Stock IN Posted', detail: `Ref ${res.referenceNo} (${res.processedLines} lines)`, life: 3500 })
    stockInForm.value = { supplierId: null, deliveryReference: '', remarks: '', lines: [{ itemId: null, quantity: 1, unit: 'PCS', serialText: '' }] }
    await reload()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Stock IN Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    submitting.value = false
  }
}

async function submitMtfForm() {
  if (mtfForm.value.transferType !== 'SITE_OUT' && !mtfForm.value.teamId) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Select a target field team.', life: 3000 })
    return
  }
  if (mtfForm.value.transferType === 'SITE_OUT' && !mtfForm.value.destinationLabel.trim()) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Enter the Site / OSP Project destination.', life: 3000 })
    return
  }
  const valid = mtfForm.value.lines.filter(l => l.itemId && (l.actualIssuedQty > 0 || l.requestedQty > 0 || parseSerials(l.serialText).length > 0))
  if (!valid.length) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Add at least one material line.', life: 3000 })
    return
  }
  submitting.value = true
  try {
    const created = await InventoryV2Service.createTransfer({
      transferType: mtfForm.value.transferType,
      teamId: mtfForm.value.transferType === 'SITE_OUT' ? null : mtfForm.value.teamId,
      destinationLabel: mtfForm.value.transferType === 'SITE_OUT' ? mtfForm.value.destinationLabel.trim() : undefined,
      transferDate: mtfForm.value.transferDate || undefined,
      referenceNo: mtfForm.value.referenceNo.trim() || undefined,
      releasedByName: mtfForm.value.releasedByName.trim() || undefined,
      receivedByName: mtfForm.value.immediateReceipt ? mtfForm.value.receivedByName.trim() || undefined : undefined,
      immediateReceipt: mtfForm.value.immediateReceipt,
      remarks: mtfForm.value.remarks.trim() || undefined,
      lines: valid.map(l => ({
        itemId: l.itemId,
        requestedQty: Number(l.requestedQty ?? 0),
        actualIssuedQty: Number(l.actualIssuedQty ?? 0),
        unit: l.unit,
        serialNumbers: parseSerials(l.serialText),
        remarks: l.remarks?.trim() || undefined
      }))
    })
    toast.add({
      severity: 'success',
      summary: 'MTF Created',
      detail: `${created.referenceNo} (${created.lineCount} lines) posted.`,
      life: 3500
    })
    mtfForm.value.lines = [makeMtfLine()]
    mtfForm.value.referenceNo = ''
    mtfForm.value.remarks = ''
    mtfForm.value.receivedByName = ''
    mtfForm.value.destinationLabel = ''
    await reload()
    openSlip(created.id)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'MTF Creation Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    submitting.value = false
  }
}

async function submitReturnToWarehouse() {
  if (!returnForm.value.teamId || !returnForm.value.itemId) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Select team and item.', life: 3000 })
    return
  }
  submitting.value = true
  try {
    await InventoryV2Service.returnToWarehouse({
      teamId: returnForm.value.teamId,
      remarks: returnForm.value.remarks,
      lines: [{
        itemId: returnForm.value.itemId,
        quantity: returnForm.value.quantity,
        unit: returnForm.value.unit,
        serialNumbers: parseSerials(returnForm.value.serialText)
      }]
    })
    toast.add({ severity: 'success', summary: 'Returned', detail: 'Stock returned to Main Warehouse.', life: 3000 })
    returnForm.value = { teamId: null, itemId: null, quantity: 1, unit: 'PCS', serialText: '', remarks: '' }
    await reload()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Return Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    submitting.value = false
  }
}

async function inspectPullout(unit, outcome) {
  submitting.value = true
  try {
    await InventoryV2Service.inspectPullout(unit.id, {
      outcome,
      reason: outcome === 'MARK_DEFECTIVE' ? 'Failed warehouse pullout bench test' : 'Tested good on bench'
    })
    toast.add({ severity: 'success', summary: 'Pullout Processed', detail: `${unit.serialNumber} -> ${outcome}`, life: 3000 })
    await reload()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Inspection Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    submitting.value = false
  }
}

async function submitCycleCount() {
  if (!cycleForm.value.locationId) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Select a location.', life: 3000 })
    return
  }
  const valid = cycleForm.value.lines.filter(l => l.itemId && l.countedQuantity >= 0)
  if (!valid.length) return
  submitting.value = true
  try {
    const res = await InventoryV2Service.submitCycleCount({
      locationId: cycleForm.value.locationId,
      referenceNo: cycleForm.value.referenceNo,
      remarks: cycleForm.value.remarks,
      lines: valid
    })
    toast.add({
      severity: 'success',
      summary: 'Cycle Count Posted',
      detail: `${res.movements.length} variance adjustments recorded.`,
      life: 3500
    })
    await reload()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Cycle Count Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    submitting.value = false
  }
}

async function reload() {
  loading.value = true
  try {
    await store.loadReferenceData(true)
    const [pullouts] = await Promise.all([
      InventoryV2Service.getSerializedUnits({ status: 'PULLED_OUT_IN_TRANSIT', limit: 200 }),
      loadTransfers()
    ])
    pendingPullouts.value = pullouts
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

onMounted(reload)
</script>
