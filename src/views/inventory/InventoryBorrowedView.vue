<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Borrowed Tools & Equipment Custody</h1>
        <p class="small text-secondary mt-1 mb-0">
          Track ladders, fusion machines, OTDRs, drills, event gear, and laptops checked out to field teams or technicians.
        </p>
      </div>
      <div class="d-flex gap-2">
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="loadAll" />
        <Button type="button" icon="pi pi-plus" label="Checkout Tool" size="small" @click="checkoutOpen = true" />
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <div class="d-flex flex-wrap align-items-center gap-3">
        <Select v-model="statusFilter" :options="STATUS_OPTIONS" optionLabel="label" optionValue="value" placeholder="All Statuses" showClear class="p-inputtext-sm" style="min-width: 170px;" @change="loadAll" />
        <Select v-model="teamFilter" :options="store.fieldTeams" optionLabel="name" optionValue="id" placeholder="All Teams" showClear class="p-inputtext-sm" style="min-width: 170px;" @change="loadAll" />
        <div class="form-check form-switch mb-0">
          <input id="overdueOnlyToggle" v-model="overdueOnly" class="form-check-input" type="checkbox" @change="loadAll" />
          <label class="form-check-label small fw-medium" for="overdueOnlyToggle">Overdue Only</label>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden">
      <DataTable :value="logs" :loading="loading" paginator :rows="25" rowHover class="p-datatable-sm small">
        <template #empty>
          <div class="text-center py-5 text-secondary">No borrowed tool records found.</div>
        </template>
        <Column field="itemDisplayName" header="Tool / Equipment" sortable>
          <template #body="{ data }">
            <div class="fw-semibold">{{ data.itemDisplayName }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">{{ data.skuCode }} · {{ data.categoryName }}</div>
          </template>
        </Column>
        <Column field="assetTagOrSerial" header="Asset Tag / SN">
          <template #body="{ data }"><span class="font-monospace">{{ data.assetTagOrSerial || '—' }}</span></template>
        </Column>
        <Column header="Borrower">
          <template #body="{ data }">{{ data.borrowerTeamName || data.borrowerUserName || '—' }}</template>
        </Column>
        <Column header="Qty (Ret / Out)">
          <template #body="{ data }">{{ data.returnedQuantity }} / {{ data.quantity }}</template>
        </Column>
        <Column field="expectedReturnDate" header="Due Date">
          <template #body="{ data }">
            <span :class="data.isOverdue ? 'text-danger fw-bold' : ''">{{ data.expectedReturnDate ? data.expectedReturnDate.slice(0, 10) : '—' }}</span>
          </template>
        </Column>
        <Column field="status" header="Status">
          <template #body="{ data }">
            <Tag :value="data.isOverdue ? 'OVERDUE' : data.status" :severity="data.isOverdue || data.status === 'LOST' ? 'danger' : (data.status === 'RETURNED' ? 'success' : 'warn')" />
          </template>
        </Column>
        <Column header="Actions" style="width: 120px;">
          <template #body="{ data }">
            <Button
              v-if="data.remainingQuantity > 0 && data.status !== 'LOST'"
              label="Return"
              icon="pi pi-replay"
              size="small"
              outlined
              @click="openReturn(data)"
            />
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Checkout Modal -->
    <Dialog v-model:visible="checkoutOpen" modal header="Checkout Borrowable Tool" :style="{ width: '520px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div>
          <label class="form-label small fw-semibold">Tool / Equipment *</label>
          <Select v-model="checkoutForm.itemId" :options="toolItems" optionLabel="displayName" optionValue="id" filter class="w-100 p-inputtext-sm" />
        </div>
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label small fw-semibold">Quantity *</label>
            <input v-model.number="checkoutForm.quantity" type="number" min="1" class="form-control form-control-sm" />
          </div>
          <div class="col-6">
            <label class="form-label small fw-semibold">Asset Tag / Serial</label>
            <input v-model="checkoutForm.assetTagOrSerial" type="text" class="form-control form-control-sm" />
          </div>
        </div>
        <div>
          <label class="form-label small fw-semibold">Borrower Team</label>
          <Select v-model="checkoutForm.borrowerTeamId" :options="store.fieldTeams" optionLabel="name" optionValue="id" showClear class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Expected Return Date</label>
          <input v-model="checkoutForm.expectedReturnDate" type="date" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Remarks</label>
          <input v-model="checkoutForm.remarks" type="text" class="form-control form-control-sm" />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="checkoutOpen = false" />
        <Button label="Checkout" icon="pi pi-check" :loading="saving" @click="submitCheckout" />
      </template>
    </Dialog>

    <!-- Return Modal -->
    <Dialog v-model:visible="returnOpen" modal header="Return Borrowed Tool" :style="{ width: '460px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3" v-if="returnTarget">
        <div class="small fw-semibold">{{ returnTarget.itemDisplayName }} (Remaining: {{ returnTarget.remainingQuantity }})</div>
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label small fw-semibold">Return Qty *</label>
            <input v-model.number="returnForm.returnedQuantity" type="number" min="1" :max="returnTarget.remainingQuantity" class="form-control form-control-sm" />
          </div>
          <div class="col-6">
            <label class="form-label small fw-semibold">Condition *</label>
            <Select v-model="returnForm.returnedCondition" :options="['GOOD', 'DAMAGED', 'LOST']" class="w-100 p-inputtext-sm" />
          </div>
        </div>
        <div>
          <label class="form-label small fw-semibold">Remarks</label>
          <input v-model="returnForm.remarks" type="text" class="form-control form-control-sm" />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="returnOpen = false" />
        <Button label="Confirm Return" icon="pi pi-check" :loading="saving" @click="submitReturn" />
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
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()

const loading = ref(false)
const saving = ref(false)
const logs = ref([])
const statusFilter = ref(null)
const teamFilter = ref(null)
const overdueOnly = ref(false)

const checkoutOpen = ref(false)
const checkoutForm = ref({ itemId: null, quantity: 1, assetTagOrSerial: '', borrowerTeamId: null, expectedReturnDate: '', remarks: '' })

const returnOpen = ref(false)
const returnTarget = ref(null)
const returnForm = ref({ returnedQuantity: 1, returnedCondition: 'GOOD', remarks: '' })

const STATUS_OPTIONS = [
  { value: 'BORROWED', label: 'Borrowed' },
  { value: 'PARTIAL_RETURN', label: 'Partial Return' },
  { value: 'RETURNED', label: 'Returned' },
  { value: 'LOST', label: 'Lost' }
]

const toolItems = computed(() => store.items.filter(i => i.trackingMode === 'BORROWABLE_TOOL'))

async function loadAll() {
  loading.value = true
  try {
    await store.loadReferenceData()
    logs.value = await InventoryV2Service.getBorrowedLogs({
      status: statusFilter.value || undefined,
      teamId: teamFilter.value || undefined,
      overdueOnly: overdueOnly.value || undefined
    })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

async function submitCheckout() {
  if (!checkoutForm.value.itemId || !checkoutForm.value.borrowerTeamId) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Select tool and borrower team.', life: 3000 })
    return
  }
  saving.value = true
  try {
    await InventoryV2Service.checkoutTool({
      ...checkoutForm.value,
      expectedReturnDate: checkoutForm.value.expectedReturnDate || null
    })
    toast.add({ severity: 'success', summary: 'Checked Out', detail: 'Tool checked out successfully.', life: 3000 })
    checkoutOpen.value = false
    checkoutForm.value = { itemId: null, quantity: 1, assetTagOrSerial: '', borrowerTeamId: null, expectedReturnDate: '', remarks: '' }
    await loadAll()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Checkout Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

function openReturn(row) {
  returnTarget.value = row
  returnForm.value = { returnedQuantity: row.remainingQuantity, returnedCondition: 'GOOD', remarks: '' }
  returnOpen.value = true
}

async function submitReturn() {
  saving.value = true
  try {
    await InventoryV2Service.returnTool(returnTarget.value.id, returnForm.value)
    toast.add({ severity: 'success', summary: 'Returned', detail: 'Tool return recorded.', life: 3000 })
    returnOpen.value = false
    await loadAll()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Return Failed', detail: err?.response?.data?.error || err?.message, life: 4500 })
  } finally {
    saving.value = false
  }
}

onMounted(loadAll)
</script>
