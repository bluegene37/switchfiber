<!-- Gene - Dec, 13, 2026: reusable City/Town -> Barangay cascading dropdowns and Areas drawer toggle -->
<template>
  <div
    class="d-flex align-items-center gap-2 flex-wrap sfa-location-filter-controls"
    :class="{ 'sfa-location-filter-compact': compact }"
  >
    <div class="d-flex align-items-center gap-1.5">
      <span v-if="!compact" class="small text-secondary fw-semibold text-nowrap">City / Town:</span>
      <Select
        :modelValue="city || null"
        :options="cityOptions"
        optionLabel="label"
        optionValue="value"
        :filterFields="['label']"
        :placeholder="compact ? 'City / Town' : 'All cities/towns'"
        filterPlaceholder="Search city or town"
        size="small"
        showClear
        filter
        :loading="locationStore.isLoading && cityOptions.length === 0"
        class="location-filter-select"
        :class="{ 'location-filter-select-compact': compact }"
        aria-label="Filter by City or Town"
        @update:model-value="onCityChange"
      >
        <template #option="{ option }">
          <div class="d-flex align-items-center justify-content-between gap-2 w-100">
            <span class="text-truncate">{{ option.label }}</span>
            <span
              v-if="option.barangayCount > 0"
              class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary"
              style="font-size: 0.68rem;"
            >
              {{ option.barangayCount }}
            </span>
          </div>
        </template>
      </Select>
    </div>

    <div class="d-flex align-items-center gap-1.5">
      <span v-if="!compact" class="small text-secondary fw-semibold text-nowrap">Barangay:</span>
      <Select
        :modelValue="barangay || null"
        :options="barangayOptions"
        optionLabel="label"
        optionValue="value"
        :filterFields="['label']"
        :disabled="!city"
        :placeholder="city ? (compact ? 'Barangay' : 'All barangays') : 'Select city first'"
        filterPlaceholder="Search barangay"
        size="small"
        showClear
        filter
        class="location-filter-select"
        :class="{ 'location-filter-select-compact': compact }"
        aria-label="Filter by Barangay"
        @update:model-value="onBarangayChange"
      />
    </div>

    <Button
      v-if="showNavigatorToggle"
      type="button"
      size="small"
      :severity="navigatorOpen ? undefined : 'secondary'"
      :outlined="!navigatorOpen"
      class="rounded-3 px-2.5 d-inline-flex align-items-center gap-1.5 flex-shrink-0 sfa-areas-toggle-btn"
      v-tooltip.top="'Browse City / Town & Barangay list'"
      :aria-pressed="navigatorOpen"
      aria-label="Toggle City / Town and Barangay navigation list"
      @click="onToggleNavigator"
    >
      <i class="pi pi-sitemap" style="font-size: 0.8rem;" aria-hidden="true"></i>
      <span>Areas</span>
      <span
        v-if="hasActiveLocation"
        class="rounded-circle flex-shrink-0"
        :style="activeDotStyle"
        aria-hidden="true"
      ></span>
    </Button>
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import Button from 'primevue/button'
import Select from 'primevue/select'
import { useLocationStore } from '../stores/locations'
import {
  buildLocationTree,
  getBarangaysForCity,
  normalizeExactLocation,
  normalizeLooseLocation
} from '../utils/locationCatalog'

const props = defineProps({
  city: { type: String, default: '' },
  barangay: { type: String, default: '' },
  extraRows: { type: Array, default: () => [] },
  navigatorOpen: { type: Boolean, default: false },
  showNavigatorToggle: { type: Boolean, default: true },
  compact: { type: Boolean, default: false }
})

const emit = defineEmits(['update:city', 'update:barangay', 'select-location', 'toggle-navigator', 'clear'])

const locationStore = useLocationStore()

onMounted(() => {
  if (!locationStore.isLoaded && !locationStore.isLoading) {
    locationStore.ensureLoaded().catch(() => {})
  }
})

const tree = computed(() => buildLocationTree(locationStore.rawBarangays, props.extraRows))

const cityOptions = computed(() => {
  const opts = tree.value.cities.map((c) => ({
    label: c.name,
    value: c.name,
    barangayCount: c.barangayCount
  }))
  const current = String(props.city || '').trim()
  if (current) {
    const exact = normalizeExactLocation(current)
    const exists = opts.some((o) => normalizeExactLocation(o.value) === exact)
    if (!exists) {
      opts.unshift({ label: current, value: current, barangayCount: 0 })
    }
  }
  return opts
})

const barangayOptions = computed(() => {
  if (!props.city) return []
  const list = getBarangaysForCity(tree.value, props.city).map((b) => ({
    label: b.name,
    value: b.name
  }))
  const current = String(props.barangay || '').trim()
  if (current) {
    const exact = normalizeExactLocation(current)
    const exists = list.some((o) => normalizeExactLocation(o.value) === exact)
    if (!exists) {
      list.unshift({ label: current, value: current })
    }
  }
  return list
})

const hasActiveLocation = computed(() =>
  Boolean(String(props.city || '').trim() || String(props.barangay || '').trim())
)

const activeDotStyle = computed(() => ({
  width: '7px',
  height: '7px',
  backgroundColor: props.navigatorOpen ? '#ffffff' : 'var(--bs-primary, #e74c5a)'
}))

const onCityChange = (val) => {
  const nextCity = String(val || '').trim()
  if (!nextCity) {
    emit('update:city', '')
    emit('update:barangay', '')
    emit('select-location', { city: '', barangay: '' })
    return
  }

  let nextBrgy = ''
  const currentBrgy = String(props.barangay || '').trim()
  if (currentBrgy) {
    const childList = getBarangaysForCity(tree.value, nextCity)
    const exact = normalizeExactLocation(currentBrgy)
    const loose = normalizeLooseLocation(currentBrgy)
    const match = childList.find(
      (b) =>
        normalizeExactLocation(b.name) === exact ||
        (loose && normalizeLooseLocation(b.name) === loose)
    )
    if (match) nextBrgy = match.name
  }

  emit('update:city', nextCity)
  emit('update:barangay', nextBrgy)
  emit('select-location', { city: nextCity, barangay: nextBrgy })
}

const onBarangayChange = (val) => {
  const nextBrgy = props.city ? String(val || '').trim() : ''
  emit('update:barangay', nextBrgy)
  emit('select-location', { city: String(props.city || '').trim(), barangay: nextBrgy })
}

const onToggleNavigator = () => {
  emit('toggle-navigator')
}
</script>

<style scoped>
.location-filter-select {
  width: 175px;
}

.location-filter-select-compact {
  width: 150px;
}

:deep(.location-filter-select.p-select) {
  height: 33px !important;
  border-radius: 8px !important;
  font-size: 0.8125rem;
  align-items: center;
}

:deep(.location-filter-select .p-select-label) {
  padding-top: 0.3rem !important;
  padding-bottom: 0.3rem !important;
  padding-left: 0.75rem !important;
  font-size: 0.8125rem;
  line-height: 1.5;
}

.sfa-areas-toggle-btn {
  height: 33px;
  font-size: 0.8125rem;
  font-weight: 500;
}
</style>
