<template>
  <div class="d-flex flex-column gap-2">
    <div v-if="loading" class="small text-secondary py-2">
      <i class="pi pi-spinner pi-spin me-1"></i> Loading structured inventory deductions...
    </div>

    <template v-else-if="orderInventory && orderInventory.items && orderInventory.items.length > 0">
      <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
        <div class="small text-secondary">
          <span v-if="orderInventory.assignedTeamName">Team Van: <strong>{{ orderInventory.assignedTeamName }}</strong></span>
          <Tag v-if="orderInventory.isLocked" value="LOCKED" severity="contrast" class="ms-2" />
        </div>
        <div class="d-flex gap-1">
          <Button
            v-if="!orderInventory.isLocked"
            type="button"
            label="Lock Materials"
            icon="pi pi-lock"
            severity="secondary"
            outlined
            size="small"
            :loading="acting"
            @click="toggleLock(true)"
          />
          <Button
            v-else
            type="button"
            label="Unlock"
            icon="pi pi-lock-open"
            severity="secondary"
            outlined
            size="small"
            :loading="acting"
            @click="toggleLock(false)"
          />
          <Button
            type="button"
            label="Reverse Stock"
            icon="pi pi-replay"
            severity="danger"
            outlined
            size="small"
            :loading="acting"
            @click="reverseAll"
          />
        </div>
      </div>

      <div class="table-responsive rounded-3 border overflow-hidden">
        <table class="table table-sm table-hover mb-0 small align-middle">
          <thead class="bg-body-tertiary text-secondary">
            <tr>
              <th class="ps-3 py-2">SKU / Item</th>
              <th class="py-2">Action</th>
              <th class="py-2">Serial #</th>
              <th class="py-2 text-end">Qty</th>
              <th class="py-2 pe-3 text-end">Flags</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="line in orderInventory.items" :key="line.id">
              <td class="ps-3 py-2">
                <div class="fw-semibold text-body">{{ line.itemDisplayName }}</div>
                <div class="text-secondary" style="font-size: 0.72rem;">{{ line.skuCode }} · {{ line.locationName }}</div>
              </td>
              <td><Tag :value="line.actionType" severity="info" /></td>
              <td><span class="font-monospace">{{ line.serialNumber || '—' }}</span></td>
              <td class="text-end fw-semibold">{{ line.quantityBase }} {{ line.consumeUnit }}</td>
              <td class="pe-3 text-end">
                <Tag v-if="line.status === 'REVERSED'" value="REVERSED" severity="secondary" />
                <Tag v-else-if="line.hasVariance" value="VARIANCE" severity="danger" />
                <Tag v-else-if="line.isAnomaly" value="HIGH QTY" severity="warn" />
                <Tag v-else value="OK" severity="success" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Fallback to legacy flat columns for historical pre-v2 orders -->
    <template v-else>
      <div v-if="legacyMaterials.length > 0" class="table-responsive rounded-3 border overflow-hidden">
        <table class="table table-sm table-hover mb-0">
          <thead class="bg-body-tertiary">
            <tr class="small text-secondary fw-semibold">
              <th style="width: 50px;" class="ps-3 py-2">#</th>
              <th class="py-2">Item / Material Description (Legacy)</th>
              <th style="width: 140px;" class="text-end pe-3 py-2">Quantity</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in legacyMaterials" :key="item.index" class="small align-middle">
              <td class="ps-3 py-2 text-muted fw-medium">{{ item.index }}</td>
              <td class="py-2 fw-medium text-body">{{ item.name }}</td>
              <td class="text-end pe-3 py-2">
                <span class="badge bg-secondary-subtle text-secondary border rounded-pill px-2.5 py-1 fw-semibold">{{ item.qty }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="text-muted small py-3 text-center bg-body-tertiary rounded-3 border border-dashed">
        <i class="pi pi-box me-1"></i> No items or materials recorded for this order.
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import Button from 'primevue/button'
import Tag from 'primevue/tag'
import { useToast } from 'primevue/usetoast'
import InventoryV2Service from '../services/inventory.js'

const props = defineProps({
  entityType: { type: String, required: true },
  entityId: { type: [Number, String], required: true },
  legacyMaterials: { type: Array, default: () => [] }
})

const toast = useToast()
const loading = ref(false)
const acting = ref(false)
const orderInventory = ref(null)

async function load() {
  if (!props.entityId) return
  loading.value = true
  try {
    orderInventory.value = await InventoryV2Service.getOrderMaterials(props.entityType, props.entityId)
  } catch {
    orderInventory.value = null
  } finally {
    loading.value = false
  }
}

async function toggleLock(lock) {
  acting.value = true
  try {
    orderInventory.value = lock
      ? await InventoryV2Service.lockOrderMaterials(props.entityType, props.entityId)
      : await InventoryV2Service.unlockOrderMaterials(props.entityType, props.entityId)
    toast.add({ severity: 'success', summary: lock ? 'Locked' : 'Unlocked', life: 2500 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Action Failed', detail: err?.message, life: 3500 })
  } finally {
    acting.value = false
  }
}

async function reverseAll() {
  acting.value = true
  try {
    orderInventory.value = await InventoryV2Service.reverseOrderMaterials(props.entityType, props.entityId, 'Reversed from Admin order modal')
    toast.add({ severity: 'success', summary: 'Materials Reversed', detail: 'Stock restored to team van.', life: 3000 })
  } catch (err) {
    toast.add({ severity: 'error', summary: 'Reversal Failed', detail: err?.message, life: 3500 })
  } finally {
    acting.value = false
  }
}

watch(() => [props.entityType, props.entityId], load, { immediate: true })
</script>
