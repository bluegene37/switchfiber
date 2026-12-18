<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Defective & RMA Tracking</h1>
        <p class="small text-secondary mt-1 mb-0">
          Quarantine faulty equipment, track vendor RMAs, restock repaired units, or scrap damaged items.
        </p>
      </div>
      <div class="d-flex gap-2">
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="loadAll" />
        <Button type="button" icon="pi pi-plus" label="Report Defective" size="small" @click="createOpen = true" />
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <Select v-model="dispositionFilter" :options="DISPOSITION_OPTIONS" placeholder="All Dispositions" showClear class="p-inputtext-sm" style="min-width: 220px;" @change="loadAll" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden">
      <DataTable :value="logs" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small">
        <template #empty>
          <div class="text-center py-5 text-secondary">No defective or RMA records found.</div>
        </template>
        <Column field="itemDisplayName" header="Item" sortable>
          <template #body="{ data }">
            <div class="fw-semibold">{{ data.itemDisplayName }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">{{ data.skuCode }}</div>
          </template>
        </Column>
        <Column field="serialNumber" header="Serial #">
          <template #body="{ data }"><span class="font-monospace">{{ data.serialNumber || '—' }}</span></template>
        </Column>
        <Column field="quantityBase" header="Qty">
          <template #body="{ data }">{{ data.quantityBase }} {{ data.consumeUnit }}</template>
        </Column>
        <Column field="sourceType" header="Source" />
        <Column field="reason" header="Reason" />
        <Column field="disposition" header="Disposition">
          <template #body="{ data }"><Tag :value="data.disposition" :severity="dispSeverity(data.disposition)" /></template>
        </Column>
        <Column field="rmaReference" header="RMA Ref" />
        <Column header="Action" style="width: 140px;">
          <template #body="{ data }">
            <Button label="Disposition" icon="pi pi-sliders-h" size="small" outlined @click="openDisposition(data)" />
          </template>
        </Column>
      </DataTable>
    </div>

    <Dialog v-model:visible="createOpen" modal header="Report Defective Item" :style="{ width: '500px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div>
          <label class="form-label small fw-semibold">Item *</label>
          <Select v-model="createForm.itemId" :options="store.items" optionLabel="displayName" optionValue="id" filter class="w-100 p-inputtext-sm" />
        </div>
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label small fw-semibold">Qty *</label>
            <input v-model.number="createForm.quantity" type="number" min="0.01" step="0.01" class="form-control form-control-sm" />
          </div>
          <div class="col-6">
            <label class="form-label small fw-semibold">Serial Number</label>
            <input v-model="createForm.serialNumber" type="text" class="form-control form-control-sm font-monospace" />
          </div>
        </div>
        <div>
          <label class="form-label small fw-semibold">Source Type</label>
          <Select v-model="createForm.sourceType" :options="['WAREHOUSE', 'TEAM_RETURN', 'SERVICE_ORDER_PULLOUT', 'BORROWED_TOOL']" class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Reason *</label>
          <textarea v-model="createForm.reason" rows="3" class="form-control form-control-sm"></textarea>
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="createOpen = false" />
        <Button label="Submit" icon="pi pi-check" :loading="saving" @click="submitCreate" />
      </template>
    </Dialog>

    <Dialog v-model:visible="dispOpen" modal header="Update Defective Disposition" :style="{ width: '460px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3" v-if="dispTarget">
        <div class="small fw-semibold">{{ dispTarget.itemDisplayName }} <span v-if="dispTarget.serialNumber" class="font-monospace">({{ dispTarget.serialNumber }})</span></div>
        <div>
          <label class="form-label small fw-semibold">Disposition *</label>
          <Select v-model="dispForm.disposition" :options="DISPOSITION_OPTIONS" class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">RMA Reference</label>
          <input v-model="dispForm.rmaReference" type="text" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Resolution Notes</label>
          <textarea v-model="dispForm.resolutionNotes" rows="2" class="form-control form-control-sm"></textarea>
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="dispOpen = false" />
        <Button label="Update" icon="pi pi-check" :loading="saving" @click="submitDisposition" />
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()
const DISPOSITION_OPTIONS = ['PENDING_INSPECTION', 'QUARANTINE', 'SENT_RMA', 'REPAIRED_RESTOCKED', 'SCRAPPED']

const loading = ref(false)
const saving = ref(false)
const logs = ref([])
const dispositionFilter = ref(null)

const createOpen = ref(false)
const createForm = ref({ itemId: null, quantity: 1, serialNumber: '', sourceType: 'WAREHOUSE', reason: '' })

const dispOpen = ref(false)
const dispTarget = ref(null)
const dispForm = ref({ disposition: 'QUARANTINE', rmaReference: '', resolutionNotes: '' })

const dispSeverity = (d) => ({
  PENDING_INSPECTION: 'warn',
  QUARANTINE: 'contrast',
  SENT_RMA: 'info',
  REPAIRED_RESTOCKED: 'success',
  SCRAPPED: 'danger'
}[d] || 'secondary')

async function loadAll() {
  loading.value = true
  try {
    await store.loadReferenceData()
    logs.value = await InventoryV2Service.getDefectiveLogs({ disposition: dispositionFilter.value || undefined })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

async function submitCreate() {
  if (!createForm.value.itemId || !createForm.value.reason.trim()) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Item and Reason are required.', life: 3000 })
    return
  }
  saving.value = true
  try {
    await InventoryV2Service.createDefectiveLog(createForm.value)
    toast.add({ severity: 'success', summary: 'Logged', detail: 'Defective record created.', life: 3000 })
    createOpen.value = false
    createForm.value = { itemId: null, quantity: 1, serialNumber: '', sourceType: 'WAREHOUSE', reason: '' }
    await loadAll()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

function openDisposition(row) {
  dispTarget.value = row
  dispForm.value = { disposition: row.disposition, rmaReference: row.rmaReference || '', resolutionNotes: row.resolutionNotes || '' }
  dispOpen.value = true
}

async function submitDisposition() {
  saving.value = true
  try {
    await InventoryV2Service.updateDefectiveDisposition(dispTarget.value.id, dispForm.value)
    toast.add({ severity: 'success', summary: 'Updated', detail: 'Disposition saved.', life: 3000 })
    dispOpen.value = false
    await loadAll()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

onMounted(loadAll)
</script>
