<!-- Gene - Dec, 13, 2026: searchable City/Town -> Barangay tree list shared by inline panel and drawer -->
<template>
  <div class="d-flex flex-column h-100 sfa-location-nav-tree">
    <div class="p-2 border-bottom bg-body-tertiary bg-opacity-50">
      <div class="input-group input-group-sm">
        <span class="input-group-text bg-body border-end-0 text-secondary">
          <i class="pi pi-search" style="font-size: 0.75rem;" aria-hidden="true"></i>
        </span>
        <input
          v-model="searchQuery"
          type="text"
          class="form-control border-start-0 shadow-none"
          placeholder="Search city, town, barangay..."
          aria-label="Search city, town, or barangay"
          @keydown.esc="clearSearch"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="btn btn-outline-secondary"
          aria-label="Clear location search"
          @click="clearSearch"
        >
          <i class="pi pi-times" style="font-size: 0.72rem;" aria-hidden="true"></i>
        </button>
      </div>
    </div>

    <div class="sfa-location-tree-scroll flex-grow-1 overflow-y-auto" role="tree" aria-label="Cities and Barangays">
      <button
        type="button"
        class="w-100 text-start btn btn-sm border-0 border-bottom rounded-0 px-3 py-2 d-flex align-items-center justify-content-between gap-2 sfa-loc-item"
        :class="{ 'sfa-loc-item-active': !city && !barangay }"
        @click="handleSelectAll"
      >
        <span class="d-inline-flex align-items-center gap-2 fw-semibold small text-truncate">
          <i class="pi pi-globe" style="font-size: 0.78rem;" aria-hidden="true"></i>
          <span>All Cities / Towns</span>
        </span>
        <span
          class="badge rounded-pill sfa-loc-count"
          :class="!city && !barangay ? 'bg-white bg-opacity-25 text-white' : 'bg-secondary bg-opacity-10 text-secondary'"
        >
          {{ tree.totalCities }}
        </span>
      </button>

      <div v-if="locationStore.isLoading && tree.totalCities === 0" class="p-3 text-center small text-secondary">
        <i class="pi pi-spin pi-spinner me-1" aria-hidden="true"></i>Loading areas...
      </div>

      <div v-else-if="filteredCities.length === 0" class="p-3 text-center small text-secondary">
        No matching city or barangay
      </div>

      <div
        v-for="cityItem in filteredCities"
        :key="cityItem.key"
        class="border-bottom sfa-loc-city-group"
        role="treeitem"
        :aria-expanded="isCityExpanded(cityItem)"
      >
        <div
          class="d-flex align-items-center sfa-loc-item"
          :class="{ 'sfa-loc-city-selected': isCitySelected(cityItem.name) && !barangay, 'sfa-loc-city-parent': isCitySelected(cityItem.name) && barangay }"
        >
          <button
            type="button"
            class="btn btn-sm border-0 rounded-0 px-2 py-2 sfa-loc-chevron-btn"
            :aria-label="`Toggle ${cityItem.name} barangays`"
            @click.stop="toggleExpandCity(cityItem.key)"
          >
            <i
              :class="['pi', isCityExpanded(cityItem) ? 'pi-chevron-down' : 'pi-chevron-right']"
              style="font-size: 0.7rem;"
              aria-hidden="true"
            ></i>
          </button>

          <button
            type="button"
            class="btn btn-sm border-0 rounded-0 py-2 pe-3 ps-1 flex-grow-1 text-start d-flex align-items-center justify-content-between gap-2 min-w-0 sfa-loc-city-btn"
            @click="handleSelectCity(cityItem)"
          >
            <span class="fw-semibold small text-truncate">{{ cityItem.name }}</span>
            <span
              class="badge rounded-pill flex-shrink-0 sfa-loc-count"
              :class="isCitySelected(cityItem.name) && !barangay ? 'bg-white bg-opacity-25 text-white' : 'bg-secondary bg-opacity-10 text-secondary'"
            >
              {{ cityItem.barangayCount }}
            </span>
          </button>
        </div>

        <div
          v-if="isCityExpanded(cityItem)"
          class="sfa-loc-children bg-body-tertiary bg-opacity-50 py-1"
          role="group"
        >
          <button
            type="button"
            class="w-100 text-start btn btn-sm border-0 rounded-0 ps-4 pe-3 py-1.5 d-flex align-items-center gap-2 sfa-loc-child-item"
            :class="{ 'sfa-loc-item-active': isCitySelected(cityItem.name) && !barangay }"
            @click="handleSelectCity(cityItem)"
          >
            <i class="pi pi-map-marker" style="font-size: 0.68rem;" aria-hidden="true"></i>
            <span class="small text-truncate">All in {{ cityItem.name }}</span>
          </button>

          <button
            v-for="brgy in cityItem.barangays"
            :key="`${cityItem.key}-${brgy.key}`"
            type="button"
            class="w-100 text-start btn btn-sm border-0 rounded-0 ps-4 pe-3 py-1.5 d-flex align-items-center gap-2 sfa-loc-child-item"
            :class="{ 'sfa-loc-item-active': isBarangaySelected(cityItem.name, brgy.name) }"
            @click="handleSelectBarangay(cityItem.name, brgy.name)"
          >
            <span class="sfa-loc-bullet flex-shrink-0" aria-hidden="true"></span>
            <span class="small text-truncate">{{ brgy.name }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useLocationStore } from '../stores/locations'
import {
  buildLocationTree,
  filterLocationTree,
  normalizeExactLocation
} from '../utils/locationCatalog'

const props = defineProps({
  city: { type: String, default: '' },
  barangay: { type: String, default: '' },
  extraRows: { type: Array, default: () => [] },
  open: { type: Boolean, default: true }
})

const emit = defineEmits(['select', 'clear', 'picked-leaf'])

const locationStore = useLocationStore()
const searchQuery = ref('')
const expandedCities = ref(new Set())

onMounted(() => {
  if (!locationStore.isLoaded && !locationStore.isLoading) {
    locationStore.ensureLoaded().catch(() => {})
  }
})

const tree = computed(() => buildLocationTree(locationStore.rawBarangays, props.extraRows))
const filteredCities = computed(() => filterLocationTree(tree.value, searchQuery.value))

watch(
  [() => props.city, () => props.open],
  ([c, isOpen]) => {
    if (!isOpen || !c) return
    const key = normalizeExactLocation(c)
    if (key && !expandedCities.value.has(key)) {
      const next = new Set(expandedCities.value)
      next.add(key)
      expandedCities.value = next
    }
  },
  { immediate: true }
)

const isCityExpanded = (cityItem) =>
  Boolean(cityItem?.expandedBySearch || expandedCities.value.has(cityItem?.key))

const isCitySelected = (cityName) =>
  Boolean(props.city && normalizeExactLocation(props.city) === normalizeExactLocation(cityName))

const isBarangaySelected = (cityName, barangayName) =>
  Boolean(
    isCitySelected(cityName) &&
    props.barangay &&
    normalizeExactLocation(props.barangay) === normalizeExactLocation(barangayName)
  )

const toggleExpandCity = (cityKey) => {
  if (!cityKey) return
  const next = new Set(expandedCities.value)
  if (next.has(cityKey)) {
    next.delete(cityKey)
  } else {
    next.add(cityKey)
  }
  expandedCities.value = next
}

const expandCityKey = (cityKey) => {
  if (!cityKey || expandedCities.value.has(cityKey)) return
  const next = new Set(expandedCities.value)
  next.add(cityKey)
  expandedCities.value = next
}

const handleSelectAll = () => {
  emit('clear')
  emit('picked-leaf')
}

const handleSelectCity = (cityItem) => {
  if (!cityItem) return
  expandCityKey(cityItem.key)
  emit('select', { city: cityItem.name, barangay: '' })
}

const handleSelectBarangay = (cityName, barangayName) => {
  emit('select', { city: cityName, barangay: barangayName })
  emit('picked-leaf')
}

const clearSearch = () => {
  searchQuery.value = ''
}
</script>

<style scoped>
.sfa-location-tree-scroll {
  max-height: 62vh;
  scrollbar-width: thin;
}

.sfa-loc-item {
  background-color: transparent;
  color: var(--bs-body-color);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.sfa-loc-item:hover:not(.sfa-loc-item-active):not(.sfa-loc-city-selected),
.sfa-loc-child-item:hover:not(.sfa-loc-item-active) {
  background-color: var(--bs-tertiary-bg);
}

.sfa-loc-chevron-btn,
.sfa-loc-city-btn {
  color: inherit;
  background-color: transparent;
}

.sfa-loc-item-active,
.sfa-loc-city-selected {
  background-color: var(--bs-primary) !important;
  color: #ffffff !important;
}

/*
.sfa-loc-city-parent {
  background-color: var(--bs-primary-bg-subtle, rgba(231, 76, 90, 0.08));
  color: var(--bs-primary, #e74c5a);
}
*/
/* Gene - Dec, 13, 2026: translucent primary tint so parent city row adapts to light and dark drawers */
.sfa-loc-city-parent {
  background-color: rgba(var(--bs-primary-rgb, 231, 76, 90), 0.12);
  color: var(--bs-primary, #e74c5a);
}

.sfa-loc-child-item {
  color: var(--bs-body-color);
  transition: background-color 0.14s ease, color 0.14s ease;
}

.sfa-loc-bullet {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background-color: currentColor;
  opacity: 0.55;
}

.sfa-loc-count {
  font-size: 0.68rem;
  min-width: 1.5rem;
}
</style>
