<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Modem & ONT Serial Tracking</h1>
        <p class="small text-secondary mt-1 mb-0">
          Full lifecycle traceability from Supplier Stock IN → Team Van → Installed Account → Service Order Pullout → RMA.
        </p>
      </div>
      <div class="d-flex gap-2">
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="loadUnits" />
        <Button type="button" icon="pi pi-plus" label="Batch Register SNs" size="small" @click="regOpen = true" />
      </div>
    </div>

    <!-- Search & Filters -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="input-group input-group-sm" style="max-width: 340px;">
          <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-barcode"></i></span>
          <input v-model="search" type="text" class="form-control border-start-0 shadow-none" placeholder="Search Serial Number or Account No..." @keyup.enter="loadUnits" />
        </div>
        <Select v-model="statusFilter" :options="STATUS_OPTIONS" optionLabel="label" optionValue="value" placeholder="All Statuses" showClear class="p-inputtext-sm" style="min-width: 190px;" @change="loadUnits" />
        <Select v-model="teamFilter" :options="store.fieldTeams" optionLabel="name" optionValue="id" placeholder="All Teams" showClear class="p-inputtext-sm" style="min-width: 170px;" @change="loadUnits" />
        <Button type="button" label="Search" size="small" outlined @click="loadUnits" />
      </div>
    </div>

    <!-- Units Table -->
    <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden">
      <DataTable :value="units" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small" @row-click="e => openTimeline(e.data.serialNumber)">
        <template #empty>
          <div class="text-center py-5 text-secondary">No serialized units found.</div>
        </template>
        <Column field="serialNumber" header="Serial Number" sortable>
          <template #body="{ data }"><span class="font-monospace fw-bold text-primary">{{ data.serialNumber }}</span></template>
        </Column>
        <Column field="itemDisplayName" header="ONT / Modem Model" sortable />
        <Column field="status" header="Status" sortable>
          <template #body="{ data }"><Tag :value="data.status" :severity="statusSeverity(data.status)" /></template>
        </Column>
        <Column field="currentTeamName" header="Team / Location">
          <template #body="{ data }">{{ data.currentTeamName || data.currentLocationName || 'Customer Premise' }}</template>
        </Column>
        <Column field="accountNo" header="Subscriber / Order">
          <template #body="{ data }">
            <span v-if="data.accountNo" class="fw-medium">{{ data.accountNo }}</span>
            <span v-if="data.lastOrderId" class="text-secondary ms-1">({{ data.lastOrderType }} #{{ data.lastOrderId }})</span>
          </template>
        </Column>
        <Column field="modifiedAtUtc" header="Updated">
          <template #body="{ data }">{{ formatDate(data.modifiedAtUtc) }}</template>
        </Column>
      </DataTable>
    </div>

    <!-- Serial Timeline Drawer -->
    <Drawer v-model:visible="timelineOpen" position="right" :style="{ width: '680px', maxWidth: '94vw' }" header="Serial Number Lifecycle Timeline">
      <div v-if="timelineLoading" class="py-5 text-center text-secondary">Loading serial history...</div>
      <div v-else-if="timeline" class="d-flex flex-column gap-3">
        <div class="border rounded-3 p-3 bg-body-tertiary">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="font-monospace fs-5 fw-bold text-primary">{{ timeline.unit.serialNumber }}</div>
              <div class="fw-semibold">{{ timeline.unit.itemDisplayName }}</div>
            </div>
            <Tag :value="timeline.unit.status" :severity="statusSeverity(timeline.unit.status)" />
          </div>
          <div class="small text-secondary mt-2">
            Location: <strong>{{ timeline.unit.currentLocationName || 'Customer Premise' }}</strong> ·
            Account: <strong>{{ timeline.unit.accountNo || '—' }}</strong>
          </div>
        </div>

        <h3 class="fs-6 fw-bold mb-0">Movement History</h3>
        <div class="list-group list-group-flush border rounded-3">
          <div v-for="m in timeline.movements" :key="m.id" class="list-group-item small">
            <div class="d-flex justify-content-between">
              <span class="fw-semibold">{{ m.movementType }}</span>
              <span class="text-secondary">{{ formatDate(m.occurredAtUtc) }}</span>
            </div>
            <div class="text-secondary">{{ m.fromLocationName || 'Supplier' }} → {{ m.toLocationName || m.referenceId || 'Installed' }} · {{ m.actorEmail || 'system' }}</div>
          </div>
        </div>
      </div>
    </Drawer>

    <!-- Batch Register Dialog -->
    <Dialog v-model:visible="regOpen" modal header="Batch Register Serialized Units" :style="{ width: '540px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div>
          <label class="form-label small fw-semibold">Modem / ONT SKU *</label>
          <Select v-model="regForm.itemId" :options="cpeItems" optionLabel="displayName" optionValue="id" class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Assign Directly to Team (optional)</label>
          <Select v-model="regForm.teamId" :options="store.fieldTeams" optionLabel="name" optionValue="id" placeholder="Main Warehouse if blank" showClear class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Delivery Ref</label>
          <input v-model="regForm.deliveryReference" type="text" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Serial Numbers (one per line) *</label>
          <textarea v-model="regForm.serialText" rows="5" class="form-control form-control-sm font-monospace"></textarea>
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="regOpen = false" />
        <Button label="Register Serials" icon="pi pi-check" :loading="saving" @click="submitRegister" />
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()

const loading = ref(false)
const saving = ref(false)
const units = ref([])
const search = ref('')
const statusFilter = ref(null)
const teamFilter = ref(null)

const timelineOpen = ref(false)
const timelineLoading = ref(false)
const timeline = ref(null)

const regOpen = ref(false)
const regForm = ref({ itemId: null, teamId: null, deliveryReference: '', serialText: '' })

const STATUS_OPTIONS = [
  { value: 'IN_WAREHOUSE', label: 'In Warehouse' },
  { value: 'ISSUED_TO_TEAM', label: 'Issued to Team' },
  { value: 'INSTALLED', label: 'Installed' },
  { value: 'PULLED_OUT_IN_TRANSIT', label: 'Pulled Out (In Transit)' },
  { value: 'DEFECTIVE', label: 'Defective' },
  { value: 'RMA', label: 'RMA' },
  { value: 'RETIRED', label: 'Retired' }
]

const cpeItems = computed(() => store.items.filter(i => i.trackingMode === 'SERIALIZED_CPE'))

const statusSeverity = (s) => ({
  IN_WAREHOUSE: 'info',
  ISSUED_TO_TEAM: 'warn',
  INSTALLED: 'success',
  PULLED_OUT_IN_TRANSIT: 'contrast',
  DEFECTIVE: 'danger',
  RMA: 'danger',
  RETIRED: 'secondary'
}[s] || 'secondary')

const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

async function loadUnits() {
  loading.value = true
  try {
    await store.loadReferenceData()
    units.value = await InventoryV2Service.getSerializedUnits({
      status: statusFilter.value || undefined,
      teamId: teamFilter.value || undefined,
      search: search.value.trim() || undefined,
      limit: 500
    })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

async function openTimeline(sn) {
  timelineOpen.value = true
  timelineLoading.value = true
  timeline.value = null
  try {
    timeline.value = await InventoryV2Service.lookupSerial(sn)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Lookup Failed', detail: err?.message, life: 4000 })
    timelineOpen.value = false
  } finally {
    timelineLoading.value = false
  }
}

async function submitRegister() {
  const serialNumbers = regForm.value.serialText.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean)
  if (!regForm.value.itemId || serialNumbers.length === 0) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Select a modem SKU and enter at least 1 serial.', life: 3000 })
    return
  }
  saving.value = true
  try {
    await InventoryV2Service.registerSerials({
      itemId: regForm.value.itemId,
      teamId: regForm.value.teamId,
      deliveryReference: regForm.value.deliveryReference,
      serialNumbers
    })
    toast.add({ severity: 'success', summary: 'Registered', detail: `${serialNumbers.length} serials registered.`, life: 3000 })
    regOpen.value = false
    regForm.value = { itemId: null, teamId: null, deliveryReference: '', serialText: '' }
    await loadUnits()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Register Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

onMounted(loadUnits)
</script>
