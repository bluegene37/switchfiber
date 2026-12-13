// Gene - Dec, 13, 2026: shared City/Town -> Barangay filter state, navigator drawer toggle, and URL query sync
import { ref, computed, watch, unref } from 'vue'
import { useLocationStore } from '../stores/locations.js'
import {
  getBarangaysForCity,
  normalizeExactLocation,
  normalizeLooseLocation
} from '../utils/locationCatalog.js'
import { patchRouteQuery } from '../utils/urlQuerySync.js'

const readDesktopNavigatorPref = (storageKey) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return false
  if (window.innerWidth < 1200) return false
  try {
    return localStorage.getItem(storageKey) === 'true'
  } catch {
    return false
  }
}

const persistDesktopNavigatorPref = (storageKey, value) => {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  if (window.innerWidth < 1200) return
  try {
    localStorage.setItem(storageKey, value ? 'true' : 'false')
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function useLocationFilter({
  route = null,
  router = null,
  syncUrl = true,
  storageKey = 'sfa_location_nav_open',
  defaultNavigatorOpen = null,
  enabled = true
} = {}) {
  const locationStore = useLocationStore()

  const selectedCity = ref('')
  const selectedBarangay = ref('')
  const navigatorOpen = ref(
    typeof defaultNavigatorOpen === 'boolean'
      ? defaultNavigatorOpen
      : readDesktopNavigatorPref(storageKey)
  )

  const isEnabled = () => Boolean(unref(enabled))

  watch(
    () => unref(enabled),
    (active) => {
      if (active && !locationStore.isLoaded && !locationStore.isLoading) {
        locationStore.ensureLoaded().catch(() => {})
      }
    },
    { immediate: true }
  )

  const setCity = (city) => {
    const nextCity = String(city || '').trim()
    if (!nextCity) {
      selectedCity.value = ''
      selectedBarangay.value = ''
      return
    }

    const prevKey = normalizeExactLocation(selectedCity.value)
    const nextKey = normalizeExactLocation(nextCity)
    selectedCity.value = nextCity

    if (prevKey !== nextKey && selectedBarangay.value) {
      const childBarangays = getBarangaysForCity(locationStore.tree, nextCity)
      const currentExact = normalizeExactLocation(selectedBarangay.value)
      const currentLoose = normalizeLooseLocation(selectedBarangay.value)
      const stillValid = childBarangays.some((b) =>
        normalizeExactLocation(b.name) === currentExact ||
        (currentLoose && normalizeLooseLocation(b.name) === currentLoose)
      )
      if (!stillValid) {
        selectedBarangay.value = ''
      }
    }
  }

  const setBarangay = (barangay) => {
    const nextBrgy = String(barangay || '').trim()
    selectedBarangay.value = selectedCity.value ? nextBrgy : ''
  }

  const selectLocation = (city, barangay = '') => {
    const nextCity = String(city || '').trim()
    const nextBrgy = String(barangay || '').trim()
    selectedCity.value = nextCity
    selectedBarangay.value = nextCity ? nextBrgy : ''
  }

  const clearLocation = () => {
    selectedCity.value = ''
    selectedBarangay.value = ''
  }

  const toggleNavigator = () => {
    navigatorOpen.value = !navigatorOpen.value
    persistDesktopNavigatorPref(storageKey, navigatorOpen.value)
  }

  watch(navigatorOpen, (val) => {
    if (!isEnabled()) return
    persistDesktopNavigatorPref(storageKey, Boolean(val))
  })

  const hasLocationFilter = computed(() =>
    Boolean(String(selectedCity.value || '').trim() || String(selectedBarangay.value || '').trim())
  )

  const locationClientFilters = computed(() => {
    const c = String(selectedCity.value || '').trim()
    const b = c ? String(selectedBarangay.value || '').trim() : ''
    return {
      city: c,
      barangay: b
    }
  })

  const locationSummaryLabel = computed(() => {
    const c = String(selectedCity.value || '').trim()
    const b = c ? String(selectedBarangay.value || '').trim() : ''
    if (!c) return ''
    return b ? `${c} / ${b}` : c
  })

  let isHydratingFromUrl = false

  if (syncUrl && route) {
    const hydrateFromRoute = () => {
      if (!isEnabled()) return
      isHydratingFromUrl = true
      try {
        const qCity = route.query?.city ? String(route.query.city).trim() : ''
        const qBrgy = qCity && route.query?.barangay ? String(route.query.barangay).trim() : ''
        if (selectedCity.value !== qCity) selectedCity.value = qCity
        if (selectedBarangay.value !== qBrgy) selectedBarangay.value = qBrgy
      } finally {
        isHydratingFromUrl = false
      }
    }

    watch(
      [() => unref(enabled), () => route.path, () => route.query?.city, () => route.query?.barangay],
      () => {
        hydrateFromRoute()
      },
      { immediate: true }
    )

    if (router?.replace) {
      watch([selectedCity, selectedBarangay], ([cityVal, brgyVal]) => {
        if (!isEnabled() || isHydratingFromUrl) return
        const cleanCity = String(cityVal || '').trim()
        const cleanBrgy = cleanCity ? String(brgyVal || '').trim() : ''
        patchRouteQuery(
          router,
          {
            city: cleanCity || undefined,
            barangay: cleanBrgy || undefined
          },
          route.path || ''
        )
      })
    }
  }

  return {
    selectedCity,
    selectedBarangay,
    navigatorOpen,
    hasLocationFilter,
    locationClientFilters,
    locationSummaryLabel,
    setCity,
    setBarangay,
    selectLocation,
    clearLocation,
    toggleNavigator
  }
}
