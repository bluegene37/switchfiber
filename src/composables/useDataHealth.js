// Gene - Dec, 7, 2026: shared Data Health loader for views that render DataHealthCard without Dashboard KPI fetches
import { ref, computed } from 'vue'
import apiClient from '../services/api.js'
import { ApplicationService } from '../services/applications.js'
// Gene - Dec, 13, 2026: query /v2/RadiusUser/summary instead of fetching 12k rows on Home mount
import { RadiusUserService } from '../services/radiusUsers.js'
import { LcpNapLocationService, parseCoordinates } from '../services/lcpNapLocations.js'
import { useStatusStore } from '../stores/statuses.js'
import { usePermissions } from './usePermissions.js'
import { startOfDay } from '../utils/dateRangePresets.js'
import { unwrapApiPayload } from '../utils/imageActions.js'
import { buildDataHealthItems } from '../utils/dataHealthSummary.js'
import { loadKycOverrides } from '../utils/applicationKycChecker.js'

const extractRows = (payload) => {
  const unwrapped = unwrapApiPayload(payload)
  if (Array.isArray(unwrapped)) return unwrapped
  if (unwrapped && typeof unwrapped === 'object') {
    const arrayKey = Object.keys(unwrapped).find(k => Array.isArray(unwrapped[k]))
    if (arrayKey) return unwrapped[arrayKey]
  }
  return []
}

const getThirtyDayWindow = () => {
  const now = new Date()
  const from = startOfDay(new Date(now.getTime() - 29 * 86400000))
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  return { from, to }
}

export function useDataHealth() {
  const { canAccess, isApiDown, unmatchedServerMenus, unresolvedMenuCodes } = usePermissions()
  const statusStore = useStatusStore()

  const isLoadingDataHealth = ref(false)
  const radiusSummary = ref(null)
  const rawHealthData = ref({
    users: [],
    accessLevels: [],
    jobOrders: [],
    applications: [],
    radiusUsers: [],
    unmappedLocationCount: 0
  })

  let requestToken = 0

  const loadDataHealth = async () => {
    if (isApiDown.value) return
    const token = ++requestToken
    isLoadingDataHealth.value = true

    try {
      const { from, to } = getThirtyDayWindow()

      // const [
      //   usersRes,
      //   accessLevelsRes,
      //   jobOrdersRes,
      //   radiusUsersRes,
      //   applicationsRes,
      //   locationsRes
      // ] = await Promise.allSettled([
      //   apiClient.get('/Users'),
      //   apiClient.get('/AccessLevel'),
      //   apiClient.get('/JobOrders'),
      //   apiClient.get('/RadiusUser'),
      //   ApplicationService.filterApplications({
      //     fromDate: from.toISOString(),
      //     toDate: to.toISOString()
      //   }),
      //   LcpNapLocationService.getLocations(),
      //   !statusStore.isLoaded ? statusStore.loadStatuses() : Promise.resolve()
      // ])
      // Gene - Dec, 13, 2026: probe /v2/RadiusUser/summary instead of downloading all 12k RadiusUser rows
      const [
        usersRes,
        accessLevelsRes,
        jobOrdersRes,
        radiusSummaryRes,
        applicationsRes,
        locationsRes
      ] = await Promise.allSettled([
        apiClient.get('/Users'),
        apiClient.get('/AccessLevel'),
        apiClient.get('/JobOrders'),
        RadiusUserService.getRadiusUserSummary(),
        ApplicationService.filterApplications({
          fromDate: from.toISOString(),
          toDate: to.toISOString()
        }),
        LcpNapLocationService.getLocations(),
        !statusStore.isLoaded ? statusStore.loadStatuses() : Promise.resolve()
      ])

      if (token !== requestToken) return

      const next = { ...rawHealthData.value }

      if (usersRes.status === 'fulfilled') {
        next.users = extractRows(usersRes.value)
      }
      if (accessLevelsRes.status === 'fulfilled') {
        next.accessLevels = extractRows(accessLevelsRes.value)
      }
      if (jobOrdersRes.status === 'fulfilled') {
        next.jobOrders = extractRows(jobOrdersRes.value)
      }
      if (radiusSummaryRes.status === 'fulfilled') {
        radiusSummary.value = radiusSummaryRes.value || null
        next.radiusUsers = []
      }
      if (applicationsRes.status === 'fulfilled') {
        next.applications = extractRows(applicationsRes.value)
      }
      if (locationsRes.status === 'fulfilled') {
        const locations = extractRows(locationsRes.value)
        next.unmappedLocationCount = locations.reduce(
          (count, row) => count + (parseCoordinates(row?.coordinates) ? 0 : 1),
          0
        )
      }

      rawHealthData.value = next
    } finally {
      if (token === requestToken) {
        isLoadingDataHealth.value = false
      }
    }
  }

  const visibleDataHealthItems = computed(() => (
    buildDataHealthItems({
      users: rawHealthData.value.users,
      accessLevels: rawHealthData.value.accessLevels,
      jobOrders: rawHealthData.value.jobOrders,
      applications: rawHealthData.value.applications,
      kycOverrides: loadKycOverrides(),
      radiusUsers: rawHealthData.value.radiusUsers,
      unmappedLocationCount: rawHealthData.value.unmappedLocationCount,
      unmatchedServerMenus: unmatchedServerMenus.value,
      unresolvedMenuCodes: unresolvedMenuCodes.value,
      statusUsingFallback: statusStore.isLoaded && statusStore.isUsingFallback
    }).filter(item => !item.permissionCode || canAccess(item.permissionCode))
  ))

  return {
    visibleDataHealthItems,
    isLoadingDataHealth,
    radiusSummary,
    loadDataHealth
  }
}
