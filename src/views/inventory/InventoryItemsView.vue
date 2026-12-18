<template>
  <div class="d-flex flex-column gap-4">
    <!-- Header -->
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Inventory Master Catalog</h1>
        <p class="small text-secondary mt-1 mb-0">
          All materials, ONT modems, tools, and server equipment with warehouse & team van balances and conversion units.
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="reload" />
        <Button type="button" icon="pi pi-plus" label="New Item" size="small" @click="openCreate" />
      </div>
    </div>

    <!-- Filter Bar -->
    <div class="card shadow-sm border-0 rounded-4 bg-body p-3 d-flex flex-column gap-3">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <div class="input-group input-group-sm" style="max-width: 320px;">
          <span class="input-group-text bg-body border-end-0 text-secondary"><i class="pi pi-search"></i></span>
          <input v-model="search" type="text" class="form-control border-start-0 shadow-none" placeholder="Search SKU, item name, description, AppSheet Row ID..." />
          <button v-if="search" type="button" class="btn btn-outline-secondary" @click="search = ''"><i class="pi pi-times"></i></button>
        </div>

        <Select
          v-model="selectedCategoryId"
          :options="categoryOptions"
          optionLabel="name"
          optionValue="id"
          placeholder="All Categories"
          showClear
          class="p-inputtext-sm"
          style="min-width: 170px;"
        />

        <Select
          v-model="selectedMode"
          :options="TRACKING_MODE_OPTIONS"
          optionLabel="label"
          optionValue="value"
          placeholder="All Tracking Modes"
          showClear
          class="p-inputtext-sm"
          style="min-width: 190px;"
        />

        <Select
          v-model="selectedScope"
          :options="FIELD_SCOPE_OPTIONS"
          optionLabel="label"
          optionValue="value"
          placeholder="All Scopes"
          showClear
          class="p-inputtext-sm"
          style="min-width: 160px;"
        />

        <div class="form-check form-switch ms-2 mb-0">
          <input id="lowStockToggle" v-model="lowStockOnly" class="form-check-input" type="checkbox" />
          <label class="form-check-label small fw-medium" for="lowStockToggle">Low Stock Only</label>
        </div>

        <span class="ms-auto small text-secondary fw-medium">
          Showing {{ filteredItems.length }} of {{ store.items.length }} items
        </span>
      </div>
    </div>

    <!-- Catalog Table -->
    <div class="card shadow-sm border-0 rounded-4 bg-body overflow-hidden">
      <DataTable
        :value="filteredItems"
        :loading="loading"
        paginator
        :rows="25"
        :rowsPerPageOptions="[25, 50, 100]"
        scrollable
        rowHover
        class="p-datatable-sm small"
        @row-click="e => openDetail(e.data)"
      >
        <template #empty>
          <div class="text-center py-5 text-secondary">No inventory items match the current filters.</div>
        </template>
        <Column field="skuCode" header="SKU" sortable style="min-width: 130px;">
          <template #body="{ data }">
            <span class="font-monospace fw-semibold text-primary">{{ data.skuCode }}</span>
          </template>
        </Column>
        <Column field="categoryName" header="Category" sortable style="min-width: 115px;">
          <template #body="{ data }">
            <Tag :value="data.categoryName" severity="secondary" />
          </template>
        </Column>
        <Column field="displayName" header="Item & Description" sortable style="min-width: 260px;">
          <template #body="{ data }">
            <div class="fw-semibold text-body">{{ data.displayName }}</div>
            <div class="text-secondary" style="font-size: 0.72rem;">
              <span v-if="data.legacyAppSheetRowId">Row #{{ data.legacyAppSheetRowId }}</span>
              <span v-if="data.conversionFactor > 1"> · 1 {{ data.stockUnit }} = {{ data.conversionFactor }} {{ data.consumeUnit }}</span>
            </div>
          </template>
        </Column>
        <Column field="trackingMode" header="Tracking Mode" sortable style="min-width: 165px;">
          <template #body="{ data }">
            <Tag :value="modeLabel(data.trackingMode)" :severity="modeSeverity(data.trackingMode)" />
          </template>
        </Column>
        <Column field="fieldScope" header="App Scope" sortable style="min-width: 110px;">
          <template #body="{ data }">
            <span class="small fw-medium text-secondary">{{ data.fieldScope }}</span>
          </template>
        </Column>
        <Column field="warehouseQtyBase" header="Warehouse" sortable style="min-width: 140px;">
          <template #body="{ data }">
            <span class="fw-semibold" :class="data.warehouseQtyBase <= 0 ? 'text-danger' : 'text-body'">
              {{ Number(data.warehouseQtyBase || 0).toLocaleString() }} {{ data.consumeUnit }}
            </span>
            <div v-if="data.conversionFactor > 1" class="text-secondary" style="font-size: 0.72rem;">
              {{ Number((data.warehouseQtyBase / data.conversionFactor).toFixed(2)) }} {{ data.stockUnit }}
            </div>
          </template>
        </Column>
        <Column field="teamVansQtyBase" header="Team Vans" sortable style="min-width: 115px;">
          <template #body="{ data }">
            <span :class="data.teamVansQtyBase < 0 ? 'text-danger fw-bold' : 'text-secondary'">
              {{ Number(data.teamVansQtyBase || 0).toLocaleString() }} {{ data.consumeUnit }}
            </span>
          </template>
        </Column>
        <Column field="reorderLevelBase" header="Reorder Alert" sortable style="min-width: 120px;">
          <template #body="{ data }">
            <Tag
              v-if="data.isLowStock"
              :value="`Low (≤${data.reorderLevelBase})`"
              :severity="data.isOutOfStock ? 'danger' : 'warn'"
            />
            <span v-else class="text-secondary">{{ Number(data.reorderLevelBase || 0).toLocaleString() }}</span>
          </template>
        </Column>
        <Column header="Actions" style="width: 110px;">
          <template #body="{ data }">
            <div class="d-flex gap-1" @click.stop>
              <Button icon="pi pi-eye" severity="secondary" text rounded size="small" v-tooltip.top="'Inspect details'" @click="openDetail(data)" />
              <Button icon="pi pi-pencil" severity="secondary" text rounded size="small" v-tooltip.top="'Edit item'" @click="openEdit(data)" />
            </div>
          </template>
        </Column>
      </DataTable>
    </div>

    <!-- Item Detail Drawer -->
    <Drawer v-model:visible="detailOpen" position="right" :style="{ width: '820px', maxWidth: '94vw' }" header="Inventory Item Details">
      <div v-if="detailLoading" class="py-5 text-center text-secondary">Loading item history...</div>
      <div v-else-if="detailData" class="d-flex flex-column gap-3">
        <div class="card border rounded-3 p-3 bg-body-tertiary">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
            <div>
              <div class="font-monospace small text-primary fw-bold">{{ detailData.item.skuCode }}</div>
              <h3 class="fs-5 fw-bold mb-1">{{ detailData.item.displayName }}</h3>
              <div class="small text-secondary">
                Category: <strong>{{ detailData.item.categoryName }}</strong> ·
                Stock Unit: <strong>{{ detailData.item.stockUnit }}</strong> ·
                Consume Unit: <strong>{{ detailData.item.consumeUnit }}</strong> (×{{ detailData.item.conversionFactor }})
              </div>
            </div>
            <div class="text-end">
              <div class="small text-secondary">Total Stock IN</div>
              <div class="fs-5 fw-bold text-body">{{ Number(detailData.item.totalStockInBase || 0).toLocaleString() }} {{ detailData.item.consumeUnit }}</div>
            </div>
          </div>
        </div>

        <Tabs value="balances">
          <TabList>
            <Tab value="balances">Locations ({{ detailData.balancesByLocation.length }})</Tab>
            <Tab value="movements">Stock Logs ({{ detailData.recentMovements.length }})</Tab>
            <Tab value="orders">JO / SO Used ({{ detailData.recentOrderUsages.length }})</Tab>
            <Tab value="serials">Serials ({{ detailData.serializedUnits.length }})</Tab>
            <Tab value="borrowed">Borrowed ({{ detailData.borrowedLogs.length }})</Tab>
            <Tab value="defective">Defective ({{ detailData.defectiveLogs.length }})</Tab>
          </TabList>
          <TabPanels>
            <TabPanel value="balances">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Location</th><th>Type</th><th class="text-end">On Hand</th><th class="text-end">Stock Units</th></tr>
                </thead>
                <tbody>
                  <tr v-for="b in detailData.balancesByLocation" :key="b.balanceId">
                    <td class="fw-medium">{{ b.locationName }}</td>
                    <td>{{ b.locationType }}</td>
                    <td class="text-end fw-semibold" :class="b.qtyOnHandBase < 0 ? 'text-danger' : ''">{{ b.qtyOnHandBase }} {{ detailData.item.consumeUnit }}</td>
                    <td class="text-end text-secondary">{{ b.qtyOnHandStockUnits }} {{ detailData.item.stockUnit }}</td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
            <TabPanel value="movements">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Date</th><th>Type</th><th>From / To</th><th class="text-end">Qty</th><th>Actor</th></tr>
                </thead>
                <tbody>
                  <tr v-for="m in detailData.recentMovements" :key="m.id">
                    <td class="text-nowrap">{{ formatDate(m.occurredAtUtc) }}</td>
                    <td><Tag :value="m.movementType" :severity="m.hasVariance ? 'danger' : 'secondary'" /></td>
                    <td>{{ m.fromLocationName || '—' }} → {{ m.toLocationName || m.referenceId || '—' }}</td>
                    <td class="text-end fw-semibold">{{ m.quantityBase }} {{ m.consumeUnit }}</td>
                    <td class="text-secondary">{{ m.actorEmail || 'system' }}</td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
            <TabPanel value="orders">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Order</th><th>Customer</th><th>Team</th><th class="text-end">Qty</th><th>Serial / Status</th></tr>
                </thead>
                <tbody>
                  <tr v-for="u in detailData.recentOrderUsages" :key="u.id">
                    <td class="fw-medium">{{ u.entityType }} #{{ u.entityId }} ({{ u.orderReference }})</td>
                    <td>{{ u.customerName || '—' }}</td>
                    <td>{{ u.teamName || '—' }}</td>
                    <td class="text-end fw-semibold">{{ u.quantityBase }} {{ u.consumeUnit }}</td>
                    <td>{{ u.serialNumber || u.status }}</td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
            <TabPanel value="serials">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Serial #</th><th>Status</th><th>Team / Location</th><th>Account</th></tr>
                </thead>
                <tbody>
                  <tr v-for="s in detailData.serializedUnits" :key="s.id">
                    <td class="font-monospace fw-semibold">{{ s.serialNumber }}</td>
                    <td><Tag :value="s.status" /></td>
                    <td>{{ s.currentTeamName || s.currentLocationName || '—' }}</td>
                    <td>{{ s.accountNo || '—' }}</td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
            <TabPanel value="borrowed">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Team / User</th><th>Qty</th><th>Expected Return</th><th>Status</th></tr>
                </thead>
                <tbody>
                  <tr v-for="b in detailData.borrowedLogs" :key="b.id">
                    <td>{{ b.borrowerTeamName || b.borrowerUserName || '—' }}</td>
                    <td>{{ b.returnedQuantity }} / {{ b.quantity }}</td>
                    <td>{{ b.expectedReturnDate ? b.expectedReturnDate.slice(0, 10) : '—' }}</td>
                    <td><Tag :value="b.status" :severity="b.isOverdue ? 'danger' : 'info'" /></td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
            <TabPanel value="defective">
              <table class="table table-sm small mb-0">
                <thead>
                  <tr><th>Source</th><th>Serial</th><th>Qty</th><th>Reason</th><th>Disposition</th></tr>
                </thead>
                <tbody>
                  <tr v-for="d in detailData.defectiveLogs" :key="d.id">
                    <td>{{ d.sourceType }}</td>
                    <td class="font-monospace">{{ d.serialNumber || '—' }}</td>
                    <td>{{ d.quantityBase }}</td>
                    <td>{{ d.reason }}</td>
                    <td><Tag :value="d.disposition" /></td>
                  </tr>
                </tbody>
              </table>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </div>
    </Drawer>

    <!-- Create / Edit Item Modal -->
    <Dialog v-model:visible="editOpen" modal :header="editingId ? 'Edit Inventory Item' : 'Create Inventory Item'" :style="{ width: '680px', maxWidth: '94vw' }">
      <div class="row g-3 pt-1">
        <div class="col-12 col-md-4">
          <label class="form-label small fw-semibold">SKU Code</label>
          <input v-model="form.skuCode" type="text" class="form-control form-control-sm" placeholder="Auto or custom SKU" />
        </div>
        <div class="col-12 col-md-8">
          <label class="form-label small fw-semibold">Category *</label>
          <Select v-model="form.categoryId" :options="store.categories" optionLabel="name" optionValue="id" class="w-100 p-inputtext-sm" />
        </div>
        <div class="col-12 col-md-6">
          <label class="form-label small fw-semibold">Item Name *</label>
          <input v-model="form.itemName" type="text" class="form-control form-control-sm" />
        </div>
        <div class="col-12 col-md-6">
          <label class="form-label small fw-semibold">Item Description</label>
          <input v-model="form.itemDescription" type="text" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Disambiguated Display Name</label>
          <input v-model="form.displayName" type="text" class="form-control form-control-sm" placeholder="Leave blank to auto-combine Name + Description" />
        </div>
        <div class="col-12 col-md-6">
          <label class="form-label small fw-semibold">Tracking Mode *</label>
          <Select v-model="form.trackingMode" :options="TRACKING_MODE_OPTIONS" optionLabel="label" optionValue="value" class="w-100 p-inputtext-sm" />
        </div>
        <div class="col-12 col-md-6">
          <label class="form-label small fw-semibold">Tech App Scope *</label>
          <Select v-model="form.fieldScope" :options="FIELD_SCOPE_OPTIONS" optionLabel="label" optionValue="value" class="w-100 p-inputtext-sm" />
        </div>
        <div class="col-4">
          <label class="form-label small fw-semibold">Stock Unit</label>
          <Select v-model="form.stockUnit" :options="UNIT_OPTIONS" class="w-100 p-inputtext-sm" />
        </div>
        <div class="col-4">
          <label class="form-label small fw-semibold">Consume Unit</label>
          <Select v-model="form.consumeUnit" :options="UNIT_OPTIONS" class="w-100 p-inputtext-sm" />
        </div>
        <div class="col-4">
          <label class="form-label small fw-semibold">Conversion Factor</label>
          <input v-model.number="form.conversionFactor" type="number" min="0.01" step="0.01" class="form-control form-control-sm" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Reorder Level ({{ form.consumeUnit }})</label>
          <input v-model.number="form.reorderLevelBase" type="number" min="0" step="1" class="form-control form-control-sm" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Max Per-Order Anomaly Threshold</label>
          <input v-model.number="form.maxPerOrderThreshold" type="number" min="0" step="1" class="form-control form-control-sm" placeholder="Optional" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Notes</label>
          <textarea v-model="form.notes" rows="2" class="form-control form-control-sm"></textarea>
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="editOpen = false" />
        <Button label="Save Item" icon="pi pi-check" :loading="saving" @click="saveItem" />
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import Drawer from 'primevue/drawer'
import Select from 'primevue/select'
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service, {
  FIELD_SCOPE_OPTIONS,
  TRACKING_MODE_OPTIONS,
  UNIT_OPTIONS
} from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const route = useRoute()
const toast = useToast()
const store = useInventoryStore()

const loading = ref(false)
const saving = ref(false)
const search = ref('')
const selectedCategoryId = ref(null)
const selectedMode = ref(null)
const selectedScope = ref(null)
const lowStockOnly = ref(route.query.lowStock === '1')

const detailOpen = ref(false)
const detailLoading = ref(false)
const detailData = ref(null)

const editOpen = ref(false)
const editingId = ref(null)
const form = ref(createEmptyForm())

function createEmptyForm() {
  return {
    skuCode: '',
    categoryId: store.categories[0]?.id || null,
    itemName: '',
    itemDescription: '',
    displayName: '',
    trackingMode: 'CONSUMABLE',
    fieldScope: 'FTTH',
    stockUnit: 'PCS',
    consumeUnit: 'PCS',
    conversionFactor: 1,
    reorderLevelBase: 0,
    maxPerOrderThreshold: null,
    notes: '',
    isActive: true
  }
}

const categoryOptions = computed(() => store.categories)

const filteredItems = computed(() => {
  const q = search.value.trim().toLowerCase()
  return store.items.filter(item => {
    if (selectedCategoryId.value && item.categoryId !== selectedCategoryId.value) return false
    if (selectedMode.value && item.trackingMode !== selectedMode.value) return false
    if (selectedScope.value && item.fieldScope !== selectedScope.value) return false
    if (lowStockOnly.value && !item.isLowStock) return false
    if (!q) return true
    return (
      String(item.skuCode || '').toLowerCase().includes(q) ||
      String(item.displayName || '').toLowerCase().includes(q) ||
      String(item.itemName || '').toLowerCase().includes(q) ||
      String(item.itemDescription || '').toLowerCase().includes(q) ||
      String(item.legacyAppSheetRowId || '').toLowerCase().includes(q)
    )
  })
})

const modeLabel = (mode) => TRACKING_MODE_OPTIONS.find(m => m.value === mode)?.label || mode
const modeSeverity = (mode) => TRACKING_MODE_OPTIONS.find(m => m.value === mode)?.severity || 'secondary'
const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')

async function reload() {
  loading.value = true
  try {
    await store.loadReferenceData(true)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Catalog Load Failed', detail: err?.message, life: 4000 })
  } finally {
    loading.value = false
  }
}

async function openDetail(item) {
  detailOpen.value = true
  detailLoading.value = true
  detailData.value = null
  try {
    detailData.value = await InventoryV2Service.getItemDetail(item.id)
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Detail Load Failed', detail: err?.message, life: 4000 })
    detailOpen.value = false
  } finally {
    detailLoading.value = false
  }
}

function openCreate() {
  editingId.value = null
  form.value = createEmptyForm()
  editOpen.value = true
}

function openEdit(item) {
  editingId.value = item.id
  form.value = {
    skuCode: item.skuCode,
    categoryId: item.categoryId,
    itemName: item.itemName,
    itemDescription: item.itemDescription || '',
    displayName: item.displayName,
    trackingMode: item.trackingMode,
    fieldScope: item.fieldScope,
    stockUnit: item.stockUnit,
    consumeUnit: item.consumeUnit,
    conversionFactor: item.conversionFactor,
    reorderLevelBase: item.reorderLevelBase,
    maxPerOrderThreshold: item.maxPerOrderThreshold,
    notes: item.notes || '',
    isActive: item.isActive
  }
  editOpen.value = true
}

async function saveItem() {
  if (!form.value.itemName.trim() || !form.value.categoryId) {
    toast.add({ severity: 'warn', summary: 'Validation', detail: 'Category and Item Name are required.', life: 3000 })
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      await InventoryV2Service.updateItem(editingId.value, form.value)
    } else {
      await InventoryV2Service.createItem(form.value)
    }
    toast.add({ severity: 'success', summary: 'Saved', detail: 'Inventory item saved.', life: 2500 })
    editOpen.value = false
    await reload()
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Save Failed', detail: err?.response?.data?.error || err?.message, life: 4000 })
  } finally {
    saving.value = false
  }
}

onMounted(reload)
</script>
