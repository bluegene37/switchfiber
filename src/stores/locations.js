// Gene - Dec, 13, 2026: shared City/Town -> Barangay lookup cache backed by /api/Barangays with PSGC CALABARZON fallback
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { BarangayService } from '../services/barangays.js'
import { unwrapApiPayload } from '../utils/imageActions.js'
import {
  buildFallbackRowsFromPsgc,
  buildLocationTree,
  getBarangaysForCity
} from '../utils/locationCatalog.js'

const CALABARZON_REGION_CODE = '040000000'

const extractBarangayRows = (res) => {
  const unwrapped = unwrapApiPayload(res)
  if (Array.isArray(unwrapped)) return unwrapped
  if (unwrapped && typeof unwrapped === 'object') {
    if (Array.isArray(unwrapped.items)) return unwrapped.items
    if (Array.isArray(unwrapped.data)) return unwrapped.data
  }
  return []
}

const loadDefaultPsgcFallback = async () => {
  try {
    const mod = await import('../services/phAddressService.js')
    const phAddressService = mod?.default || mod?.phAddressService
    if (!phAddressService) return []
    const calCities = await phAddressService.getCities(CALABARZON_REGION_CODE)
    if (!Array.isArray(calCities) || calCities.length === 0) return []

    // Warm phAddressService's barangaysCache once before reading all city lists.
    const firstCode = calCities[0]?.code
    const byCityCode = {}
    if (firstCode) {
      byCityCode[firstCode] = await phAddressService.getBarangays(firstCode)
    }
    const rest = await Promise.all(
      calCities.slice(1).map(async (c) => [c.code, await phAddressService.getBarangays(c.code)])
    )
    for (const [code, list] of rest) {
      if (code) byCityCode[code] = list
    }
    return buildFallbackRowsFromPsgc(calCities, byCityCode, CALABARZON_REGION_CODE)
  } catch {
    return []
  }
}

export const useLocationStore = defineStore('locations', () => {
  const rawBarangays = ref([])
  const isLoaded = ref(false)
  const isLoading = ref(false)
  const isUsingFallback = ref(false)
  const error = ref(null)

  let inFlightLoad = null

  const tree = computed(() => buildLocationTree(rawBarangays.value))
  const cities = computed(() => tree.value.cities)
  const barangayById = computed(() => tree.value.barangayById)

  const getBarangays = (cityName) => getBarangaysForCity(tree.value, cityName)

  const ensureLoaded = async ({ force = false, fallbackLoader = null } = {}) => {
    if (isLoaded.value && !force && rawBarangays.value.length > 0) {
      return tree.value
    }
    if (inFlightLoad && !force) {
      return inFlightLoad
    }

    const loader = typeof fallbackLoader === 'function' ? fallbackLoader : loadDefaultPsgcFallback
    isLoading.value = true
    error.value = null

    const run = (async () => {
      try {
        const res = await BarangayService.getBarangays({ cancelOnNavigate: false })
        const rows = extractBarangayRows(res)
        if (rows.length > 0) {
          rawBarangays.value = rows
          isUsingFallback.value = false
          isLoaded.value = true
          return tree.value
        }
        const fallbackRows = await loader()
        rawBarangays.value = Array.isArray(fallbackRows) ? fallbackRows : []
        isUsingFallback.value = true
        isLoaded.value = true
        return tree.value
      } catch (err) {
        error.value = err?.message || 'Failed to load locations'
        const fallbackRows = await loader()
        if (Array.isArray(fallbackRows) && fallbackRows.length > 0) {
          rawBarangays.value = fallbackRows
          isUsingFallback.value = true
          isLoaded.value = true
        }
        return tree.value
      } finally {
        isLoading.value = false
        inFlightLoad = null
      }
    })()

    inFlightLoad = run
    return run
  }

  const refresh = (options = {}) => ensureLoaded({ ...options, force: true })

  // Gene - Dec, 13, 2026: track open inline Areas panels by id so AppLayout can collapse and restore the sidebar safely
  const activeDockedPanelIds = ref(new Set())
  const isAnyAreasPanelOpen = computed(() => activeDockedPanelIds.value.size > 0)

  const registerAreasPanelOpen = (panelId) => {
    if (!panelId || activeDockedPanelIds.value.has(panelId)) return
    const next = new Set(activeDockedPanelIds.value)
    next.add(panelId)
    activeDockedPanelIds.value = next
  }

  const unregisterAreasPanelOpen = (panelId) => {
    if (!panelId || !activeDockedPanelIds.value.has(panelId)) return
    const next = new Set(activeDockedPanelIds.value)
    next.delete(panelId)
    activeDockedPanelIds.value = next
  }

  /*
  return {
    rawBarangays,
    isLoaded,
    isLoading,
    isUsingFallback,
    error,
    tree,
    cities,
    barangayById,
    getBarangays,
    ensureLoaded,
    refresh
  }
  */
  return {
    rawBarangays,
    isLoaded,
    isLoading,
    isUsingFallback,
    error,
    tree,
    cities,
    barangayById,
    getBarangays,
    ensureLoaded,
    refresh,
    activeDockedPanelIds,
    isAnyAreasPanelOpen,
    registerAreasPanelOpen,
    unregisterAreasPanelOpen
  }
})
