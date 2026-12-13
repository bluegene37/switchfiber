<!-- Gene - Dec, 13, 2026: responsive City/Town -> Barangay navigation panel (inline desktop sidebar / mobile drawer) -->
<template>
  <aside
    v-if="useDesktopSplit && open"
    class="border rounded-3 bg-body shadow-xs overflow-hidden flex-shrink-0 sfa-location-nav-panel"
    aria-label="City / Town and Barangay navigation"
  >
    <div class="px-3 py-2.5 border-bottom d-flex align-items-center justify-content-between gap-2 bg-body">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <i class="pi pi-map-marker text-primary flex-shrink-0" aria-hidden="true"></i>
        <span class="fw-bold small text-body text-truncate">Areas</span>
        <span v-if="tree.totalCities > 0" class="badge rounded-pill bg-secondary bg-opacity-10 text-secondary" style="font-size: 0.68rem;">
          {{ tree.totalCities }}
        </span>
      </div>
      <div class="d-flex align-items-center gap-1 flex-shrink-0">
        <button
          v-if="hasSelection"
          type="button"
          class="btn btn-sm btn-link text-decoration-none p-1 small fw-semibold"
          @click="handleClear"
        >
          Clear
        </button>
        <button
          type="button"
          class="btn btn-sm btn-link text-secondary p-1 border-0 shadow-none"
          aria-label="Close areas panel"
          @click="closePanel"
        >
          <i class="pi pi-times" style="font-size: 0.78rem;" aria-hidden="true"></i>
        </button>
      </div>
    </div>

    <LocationNavigatorTree
      :city="city"
      :barangay="barangay"
      :extra-rows="extraRows"
      :open="open"
      @select="handleSelect"
      @clear="handleClear"
    />
  </aside>

  <Drawer
    v-if="!useDesktopSplit"
    :visible="open"
    position="left"
    header="City / Town & Barangay"
    :style="{ width: '92vw', maxWidth: '340px' }"
    @update:visible="handleDrawerVisible"
  >
    <div class="d-flex flex-column h-100 border rounded-3 overflow-hidden">
      <div v-if="hasSelection" class="px-3 py-2 border-bottom d-flex align-items-center justify-content-between gap-2 bg-body-tertiary">
        <span class="small text-secondary text-truncate">
          Active: <strong class="text-body">{{ barangay ? `${city} / ${barangay}` : city }}</strong>
        </span>
        <button
          type="button"
          class="btn btn-sm btn-link text-decoration-none p-0 small fw-semibold flex-shrink-0"
          @click="handleClear"
        >
          Clear
        </button>
      </div>
      <LocationNavigatorTree
        :city="city"
        :barangay="barangay"
        :extra-rows="extraRows"
        :open="open"
        @select="handleSelect"
        @clear="handleClear"
        @picked-leaf="closePanel"
      />
    </div>
  </Drawer>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import Drawer from 'primevue/drawer'
import LocationNavigatorTree from './LocationNavigatorTree.vue'
import { useLocationStore } from '../stores/locations'
import { buildLocationTree } from '../utils/locationCatalog'

const props = defineProps({
  open: { type: Boolean, default: false },
  city: { type: String, default: '' },
  barangay: { type: String, default: '' },
  extraRows: { type: Array, default: () => [] },
  drawerOnly: { type: Boolean, default: false }
})

const emit = defineEmits(['update:open', 'select', 'clear'])

const locationStore = useLocationStore()
const isDesktop = ref(typeof window !== 'undefined' ? window.innerWidth >= 992 : true)

let mediaQuery = null
const updateMediaMatch = (e) => {
  isDesktop.value = Boolean(e?.matches ?? (typeof window !== 'undefined' ? window.innerWidth >= 992 : true))
}

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    mediaQuery = window.matchMedia('(min-width: 992px)')
    isDesktop.value = mediaQuery.matches
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateMediaMatch)
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(updateMediaMatch)
    }
  }
})

onUnmounted(() => {
  if (!mediaQuery) return
  if (typeof mediaQuery.removeEventListener === 'function') {
    mediaQuery.removeEventListener('change', updateMediaMatch)
  } else if (typeof mediaQuery.removeListener === 'function') {
    mediaQuery.removeListener(updateMediaMatch)
  }
})

const useDesktopSplit = computed(() => !props.drawerOnly && isDesktop.value)
const tree = computed(() => buildLocationTree(locationStore.rawBarangays, props.extraRows))
const hasSelection = computed(() => Boolean(String(props.city || '').trim() || String(props.barangay || '').trim()))

const handleSelect = (loc) => {
  emit('select', loc)
}

const handleClear = () => {
  emit('clear')
}

const closePanel = () => {
  emit('update:open', false)
}

const handleDrawerVisible = (visible) => {
  emit('update:open', Boolean(visible))
}
</script>

<style scoped>
.sfa-location-nav-panel {
  width: 268px;
}
</style>
