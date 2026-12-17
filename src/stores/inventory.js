import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import InventoryV2Service from '../services/inventory.js'
import { TeamsV2Service, flattenTeamsResponse } from '../services/teams.js'

export const useInventoryStore = defineStore('inventoryV2', () => {
  const dashboard = ref(null)
  const items = ref([])
  const categories = ref([])
  const suppliers = ref([])
  const locations = ref([])
  const kits = ref([])
  const teams = ref([])

  const loadingDashboard = ref(false)
  const loadingCatalog = ref(false)
  const error = ref(null)

  const warehouseLocation = computed(() =>
    locations.value.find(l => l.locationType === 'WAREHOUSE') || null
  )
  const teamVanLocations = computed(() =>
    locations.value.filter(l => l.locationType === 'TEAM_VAN')
  )
  const fieldTeams = computed(() =>
    teams.value.filter(t => t.teamType === 'FIELD_TECH' && t.isActive !== false)
  )

  async function loadDashboard(fresh = false) {
    loadingDashboard.value = true
    error.value = null
    try {
      dashboard.value = await InventoryV2Service.getDashboard(fresh)
      return dashboard.value
    } catch (err) {
      error.value = err?.response?.data?.error || err?.message || 'Failed to load inventory dashboard'
      throw err
    } finally {
      loadingDashboard.value = false
    }
  }

  async function loadReferenceData(force = false) {
    if (!force && items.value.length > 0 && categories.value.length > 0 && locations.value.length > 0) {
      return
    }
    loadingCatalog.value = true
    error.value = null
    try {
      const [cats, sups, locs, kitList, itemList, teamList] = await Promise.all([
        InventoryV2Service.getCategories(true),
        InventoryV2Service.getSuppliers(true),
        InventoryV2Service.getLocations(),
        InventoryV2Service.getKits(true),
        InventoryV2Service.getItems({ includeInactive: true }),
        TeamsV2Service.getTeamsPaged({ pageSize: 200, includeInactive: true }).then(flattenTeamsResponse)
      ])
      categories.value = Array.isArray(cats) ? cats : []
      suppliers.value = Array.isArray(sups) ? sups : []
      locations.value = Array.isArray(locs) ? locs : []
      kits.value = Array.isArray(kitList) ? kitList : []
      items.value = Array.isArray(itemList) ? itemList : []
      teams.value = Array.isArray(teamList) ? teamList : (Array.isArray(teamList?.items) ? teamList.items : [])
    } catch (err) {
      error.value = err?.response?.data?.error || err?.message || 'Failed to load inventory catalog'
      throw err
    } finally {
      loadingCatalog.value = false
    }
  }

  async function refreshAll() {
    await Promise.all([loadDashboard(true), loadReferenceData(true)])
  }

  return {
    dashboard,
    items,
    categories,
    suppliers,
    locations,
    kits,
    teams,
    loadingDashboard,
    loadingCatalog,
    error,
    warehouseLocation,
    teamVanLocations,
    fieldTeams,
    loadDashboard,
    loadReferenceData,
    refreshAll
  }
})
