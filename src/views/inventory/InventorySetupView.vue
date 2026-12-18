<template>
  <div class="d-flex flex-column gap-4">
    <div class="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-3">
      <div>
        <h1 class="fs-3 fw-bold text-body mb-0">Inventory Setup: Categories, Suppliers & Kits</h1>
        <p class="small text-secondary mt-1 mb-0">
          Configure inventory categories, approved suppliers, and one-tap FTTH/van restock kit templates.
        </p>
      </div>
      <Button type="button" icon="pi pi-refresh" label="Refresh" severity="secondary" outlined size="small" :loading="loading" @click="reload" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 bg-body p-3">
      <Tabs v-model:value="activeTab">
        <TabList>
          <Tab value="categories">Categories ({{ store.categories.length }})</Tab>
          <Tab value="suppliers">Suppliers ({{ store.suppliers.length }})</Tab>
          <Tab value="kits">Material Kits ({{ store.kits.length }})</Tab>
        </TabList>

        <TabPanels>
          <TabPanel value="categories">
            <div class="d-flex justify-content-end mb-2 pt-2">
              <Button icon="pi pi-plus" label="New Category" size="small" @click="openCatModal(null)" />
            </div>
            <DataTable :value="store.categories" class="p-datatable-sm small">
              <Column field="code" header="Code" />
              <Column field="name" header="Name" />
              <Column field="defaultTrackingMode" header="Default Tracking" />
              <Column field="defaultFieldScope" header="Default Scope" />
              <Column field="itemCount" header="Items" />
              <Column header="Actions" style="width: 90px;">
                <template #body="{ data }">
                  <Button icon="pi pi-pencil" text rounded size="small" @click="openCatModal(data)" />
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <TabPanel value="suppliers">
            <div class="d-flex justify-content-end mb-2 pt-2">
              <Button icon="pi pi-plus" label="New Supplier" size="small" @click="openSupModal(null)" />
            </div>
            <DataTable :value="store.suppliers" class="p-datatable-sm small">
              <Column field="name" header="Supplier Name" />
              <Column field="contactPerson" header="Contact Person" />
              <Column field="phone" header="Phone" />
              <Column field="email" header="Email" />
              <Column field="linkedItemCount" header="Linked SKUs" />
              <Column header="Actions" style="width: 90px;">
                <template #body="{ data }">
                  <Button icon="pi pi-pencil" text rounded size="small" @click="openSupModal(data)" />
                </template>
              </Column>
            </DataTable>
          </TabPanel>

          <TabPanel value="kits">
            <div class="d-flex justify-content-end mb-2 pt-2">
              <Button icon="pi pi-plus" label="New Kit Template" size="small" @click="openKitModal(null)" />
            </div>
            <div class="row g-3">
              <div v-for="kit in store.kits" :key="kit.id" class="col-12 col-lg-6">
                <div class="border rounded-3 p-3 bg-body-tertiary h-100">
                  <div class="d-flex justify-content-between align-items-start mb-2">
                    <div>
                      <div class="font-monospace small text-primary fw-semibold">{{ kit.code }}</div>
                      <h3 class="fs-6 fw-bold mb-0">{{ kit.name }}</h3>
                      <div class="small text-secondary">{{ kit.description }}</div>
                    </div>
                    <Button icon="pi pi-pencil" text rounded size="small" @click="openKitModal(kit)" />
                  </div>
                  <ul class="list-unstyled small mb-0">
                    <li v-for="line in kit.items" :key="line.id" class="d-flex justify-content-between py-1 border-top">
                      <span>{{ line.displayName }}</span>
                      <span class="fw-semibold">{{ line.defaultQuantity }} {{ line.unit }}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>

    <!-- Category Dialog -->
    <Dialog v-model:visible="catOpen" modal :header="catId ? 'Edit Category' : 'New Category'" :style="{ width: '480px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div>
          <label class="form-label small fw-semibold">Code *</label>
          <input v-model="catForm.code" type="text" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Name *</label>
          <input v-model="catForm.name" type="text" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Default Tracking Mode</label>
          <Select v-model="catForm.defaultTrackingMode" :options="TRACKING_MODE_OPTIONS" optionLabel="label" optionValue="value" class="w-100 p-inputtext-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Default Scope</label>
          <Select v-model="catForm.defaultFieldScope" :options="FIELD_SCOPE_OPTIONS" optionLabel="label" optionValue="value" class="w-100 p-inputtext-sm" />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="catOpen = false" />
        <Button label="Save" icon="pi pi-check" :loading="saving" @click="saveCat" />
      </template>
    </Dialog>

    <!-- Supplier Dialog -->
    <Dialog v-model:visible="supOpen" modal :header="supId ? 'Edit Supplier' : 'New Supplier'" :style="{ width: '480px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div>
          <label class="form-label small fw-semibold">Name *</label>
          <input v-model="supForm.name" type="text" class="form-control form-control-sm" />
        </div>
        <div>
          <label class="form-label small fw-semibold">Contact Person</label>
          <input v-model="supForm.contactPerson" type="text" class="form-control form-control-sm" />
        </div>
        <div class="row g-2">
          <div class="col-6">
            <label class="form-label small fw-semibold">Phone</label>
            <input v-model="supForm.phone" type="text" class="form-control form-control-sm" />
          </div>
          <div class="col-6">
            <label class="form-label small fw-semibold">Email</label>
            <input v-model="supForm.email" type="email" class="form-control form-control-sm" />
          </div>
        </div>
        <div>
          <label class="form-label small fw-semibold">Address</label>
          <input v-model="supForm.address" type="text" class="form-control form-control-sm" />
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="supOpen = false" />
        <Button label="Save" icon="pi pi-check" :loading="saving" @click="saveSup" />
      </template>
    </Dialog>

    <!-- Kit Dialog -->
    <Dialog v-model:visible="kitOpen" modal :header="kitId ? 'Edit Material Kit' : 'New Material Kit'" :style="{ width: '680px', maxWidth: '94vw' }">
      <div class="d-flex flex-column gap-3">
        <div class="row g-2">
          <div class="col-4">
            <label class="form-label small fw-semibold">Code *</label>
            <input v-model="kitForm.code" type="text" class="form-control form-control-sm" />
          </div>
          <div class="col-8">
            <label class="form-label small fw-semibold">Name *</label>
            <input v-model="kitForm.name" type="text" class="form-control form-control-sm" />
          </div>
        </div>
        <div class="d-flex justify-content-between align-items-center">
          <span class="small fw-semibold">Kit Items</span>
          <Button type="button" icon="pi pi-plus" label="Add Item" size="small" outlined @click="kitForm.items.push({ itemId: null, defaultQuantity: 1, unit: 'PCS' })" />
        </div>
        <div v-for="(line, idx) in kitForm.items" :key="idx" class="row g-2 align-items-center">
          <div class="col-6">
            <Select v-model="line.itemId" :options="store.items" optionLabel="displayName" optionValue="id" filter class="w-100 p-inputtext-sm" />
          </div>
          <div class="col-2">
            <input v-model.number="line.defaultQuantity" type="number" min="0.01" step="0.01" class="form-control form-control-sm" />
          </div>
          <div class="col-3">
            <Select v-model="line.unit" :options="UNIT_OPTIONS" class="w-100 p-inputtext-sm" />
          </div>
          <div class="col-1">
            <Button icon="pi pi-trash" severity="danger" text size="small" @click="kitForm.items.splice(idx, 1)" />
          </div>
        </div>
      </div>
      <template #footer>
        <Button label="Cancel" severity="secondary" text @click="kitOpen = false" />
        <Button label="Save Kit" icon="pi pi-check" :loading="saving" @click="saveKit" />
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
import Tab from 'primevue/tab'
import TabList from 'primevue/tablist'
import TabPanel from 'primevue/tabpanel'
import TabPanels from 'primevue/tabpanels'
import Tabs from 'primevue/tabs'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service, { FIELD_SCOPE_OPTIONS, TRACKING_MODE_OPTIONS, UNIT_OPTIONS } from '../../services/inventory.js'
import { useInventoryStore } from '../../stores/inventory.js'

const toast = useToast()
const store = useInventoryStore()
const activeTab = ref('categories')
const loading = ref(false)
const saving = ref(false)

const catOpen = ref(false)
const catId = ref(null)
const catForm = ref({ code: '', name: '', defaultTrackingMode: 'CONSUMABLE', defaultFieldScope: 'BOTH', sortOrder: 0, isActive: true })

const supOpen = ref(false)
const supId = ref(null)
const supForm = ref({ name: '', contactPerson: '', phone: '', email: '', address: '', isActive: true })

const kitOpen = ref(false)
const kitId = ref(null)
const kitForm = ref({ code: '', name: '', kitType: 'CUSTOM', description: '', isActive: true, items: [] })

async function reload() {
  loading.value = true
  try {
    await store.loadReferenceData(true)
  } finally {
    loading.value = false
  }
}

function openCatModal(row) {
  catId.value = row?.id || null
  catForm.value = row
    ? { code: row.code, name: row.name, defaultTrackingMode: row.defaultTrackingMode, defaultFieldScope: row.defaultFieldScope, sortOrder: row.sortOrder, isActive: row.isActive }
    : { code: '', name: '', defaultTrackingMode: 'CONSUMABLE', defaultFieldScope: 'BOTH', sortOrder: 0, isActive: true }
  catOpen.value = true
}

async function saveCat() {
  saving.value = true
  try {
    if (catId.value) await InventoryV2Service.updateCategory(catId.value, catForm.value)
    else await InventoryV2Service.createCategory(catForm.value)
    catOpen.value = false
    await reload()
    toast.add({ severity: 'success', summary: 'Saved', detail: 'Category saved.', life: 2500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Error', detail: err?.response?.data?.error || err?.message, life: 4000 })
  } finally {
    saving.value = false
  }
}

function openSupModal(row) {
  supId.value = row?.id || null
  supForm.value = row
    ? { name: row.name, contactPerson: row.contactPerson || '', phone: row.phone || '', email: row.email || '', address: row.address || '', isActive: row.isActive }
    : { name: '', contactPerson: '', phone: '', email: '', address: '', isActive: true }
  supOpen.value = true
}

async function saveSup() {
  saving.value = true
  try {
    if (supId.value) await InventoryV2Service.updateSupplier(supId.value, supForm.value)
    else await InventoryV2Service.createSupplier(supForm.value)
    supOpen.value = false
    await reload()
    toast.add({ severity: 'success', summary: 'Saved', detail: 'Supplier saved.', life: 2500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Error', detail: err?.response?.data?.error || err?.message, life: 4000 })
  } finally {
    saving.value = false
  }
}

function openKitModal(row) {
  kitId.value = row?.id || null
  kitForm.value = row
    ? {
        code: row.code,
        name: row.name,
        kitType: row.kitType,
        description: row.description || '',
        isActive: row.isActive,
        items: (row.items || []).map(l => ({ itemId: l.itemId, defaultQuantity: Number(l.defaultQuantity), unit: l.unit }))
      }
    : { code: '', name: '', kitType: 'CUSTOM', description: '', isActive: true, items: [{ itemId: null, defaultQuantity: 1, unit: 'PCS' }] }
  kitOpen.value = true
}

async function saveKit() {
  saving.value = true
  try {
    const payload = { ...kitForm.value, items: kitForm.value.items.filter(l => l.itemId && l.defaultQuantity > 0) }
    if (kitId.value) await InventoryV2Service.updateKit(kitId.value, payload)
    else await InventoryV2Service.createKit(payload)
    kitOpen.value = false
    await reload()
    toast.add({ severity: 'success', summary: 'Saved', detail: 'Material kit saved.', life: 2500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Error', detail: err?.response?.data?.error || err?.message, life: 4000 })
  } finally {
    saving.value = false
  }
}

onMounted(reload)
</script>
