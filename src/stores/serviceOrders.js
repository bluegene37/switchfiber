import { defineStore } from 'pinia'
import { ref } from 'vue'
// import { ServiceOrderService } from '../services/serviceOrders'
// Gene - Nov 5, 2026: Explicit .js extension for Node ESM test runner compatibility
// import { ServiceOrderService } from '../services/serviceOrders.js'
// Gene - Dec, 13, 2026: import normalizeServiceOrderSummary alongside ServiceOrderService for /v2/ServiceOrders/summary
import { ServiceOrderService, normalizeServiceOrderSummary } from '../services/serviceOrders.js'

export const useServiceOrderStore = defineStore('serviceOrders', () => {
  const serviceOrders = ref([])
  const isLoading = ref(false)
  // Gene - Nov, 26, 2026: Track loaded cache and one-shot Service Order draft handoff from Subscribers
  const hasLoadedList = ref(false)
  // Gene - Dec, 12, 2026: track targeted v2 caches so Subscribers, Users, and ServiceOrder modals avoid downloading all rows
  const activeOrdersLoaded = ref(false)
  const activeOrdersLoading = ref(false)
  const subscriberLoadingKeys = ref({})
  // Gene - Dec, 12, 2026: remember failed subscriber lookups so the history card can offer a retry instead of saying "no history"
  const subscriberErrorKeys = ref({})
  const pendingCreateDraft = ref(null)
  // Gene - Dec, 13, 2026: store /v2/ServiceOrders/summary breakdown
  const summary = ref(null)
  const isLoadingSummary = ref(false)
  const error = ref(null)

  let pendingEnsurePromise = null
  let pendingActivePromise = null
  const loadedSubscriberKeys = new Set()
  const pendingSubscriberPromises = new Map()
  const loadedAssignedEmails = new Set()
  const pendingAssignedEmailPromises = new Map()

  const ACTIVE_VISIT_STATUS_QUERIES = ['Scheduled', 'Dispatched', 'inprogress', 'Reschedule']
  // Gene - Dec, 12, 2026: page through each active status (500 per page, capped) so big statuses like Reschedule aren't cut off at 500
  const ACTIVE_PAGE_SIZE = 500
  const ACTIVE_MAX_PAGES = 10

  const mergeServiceOrders = (rows = []) => {
    if (!Array.isArray(rows) || rows.length === 0) return serviceOrders.value
    const merged = [...serviceOrders.value]
    const indexById = new Map()
    merged.forEach((item, idx) => {
      const idKey = item?.id !== undefined && item?.id !== null ? String(item.id).trim() : ''
      if (idKey) indexById.set(idKey, idx)
    })
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue
      const idKey = row.id !== undefined && row.id !== null ? String(row.id).trim() : ''
      if (idKey && indexById.has(idKey)) {
        merged[indexById.get(idKey)] = row
      } else {
        if (idKey) indexById.set(idKey, merged.length)
        merged.push(row)
      }
    }
    serviceOrders.value = merged
    return serviceOrders.value
  }

  const subscriberLookupKeyFor = ({ accountNumber = '', username = '' } = {}) => {
    const acct = String(accountNumber || '').trim()
    if (acct) return `acct:${acct.toLowerCase()}`
    const user = String(username || '').trim()
    if (user) return `user:${user.toLowerCase()}`
    return ''
  }

  const fetchServiceOrders = async () => {
    isLoading.value = true
    error.value = null
    try {
      const response = await ServiceOrderService.getServiceOrders()
      serviceOrders.value = response || []
      hasLoadedList.value = true
    } catch (err) {
      error.value = err.message || 'Failed to fetch service orders'
    } finally {
      isLoading.value = false
    }
  }

  const ensureServiceOrdersLoaded = async ({ force = false } = {}) => {
    if (pendingEnsurePromise && !force) return pendingEnsurePromise
    if (hasLoadedList.value && !force) return serviceOrders.value

    pendingEnsurePromise = fetchServiceOrders()
      .finally(() => {
        pendingEnsurePromise = null
      })
    await pendingEnsurePromise
    return serviceOrders.value
  }

  // Gene - Dec, 12, 2026: load only open/active Service Orders via /api/v2 for Subscribers list badges
  const ensureActiveServiceOrdersLoaded = async ({ force = false } = {}) => {
    if (pendingActivePromise && !force) return pendingActivePromise
    if ((activeOrdersLoaded.value || hasLoadedList.value) && !force) return serviceOrders.value

    activeOrdersLoading.value = true
    // const run = async () => {
    //   try {
    //     const results = await Promise.allSettled(
    //       ACTIVE_VISIT_STATUS_QUERIES.map((visitStatus) =>
    //         ServiceOrderService.getServiceOrdersPaged({
    //           pageNumber: 1,
    //           pageSize: 500,
    //           sortBy: 'id',
    //           sortDir: 'desc',
    //           visitStatus
    //         })
    //       )
    //     )
    //     const combined = []
    //     let anySucceeded = false
    //     for (const result of results) {
    //       if (result.status === 'fulfilled') {
    //         anySucceeded = true
    //         if (Array.isArray(result.value?.items)) {
    //           combined.push(...result.value.items)
    //         }
    //       }
    //     }
    const fetchActivePage = (visitStatus, pageNumber) =>
      ServiceOrderService.getServiceOrdersPaged({
        pageNumber,
        pageSize: ACTIVE_PAGE_SIZE,
        sortBy: 'id',
        sortDir: 'desc',
        visitStatus
      })
    const run = async () => {
      try {
        const firstPages = await Promise.allSettled(
          ACTIVE_VISIT_STATUS_QUERIES.map((visitStatus) => fetchActivePage(visitStatus, 1))
        )
        const combined = []
        const extraPageRequests = []
        let anySucceeded = false
        firstPages.forEach((result, idx) => {
          if (result.status !== 'fulfilled') return
          anySucceeded = true
          if (Array.isArray(result.value?.items)) {
            combined.push(...result.value.items)
          }
          const totalPages = Math.min(Number(result.value?.totalPages) || 1, ACTIVE_MAX_PAGES)
          for (let page = 2; page <= totalPages; page++) {
            extraPageRequests.push(fetchActivePage(ACTIVE_VISIT_STATUS_QUERIES[idx], page))
          }
        })
        if (extraPageRequests.length > 0) {
          const extraPages = await Promise.allSettled(extraPageRequests)
          for (const result of extraPages) {
            if (result.status === 'fulfilled' && Array.isArray(result.value?.items)) {
              combined.push(...result.value.items)
            }
          }
        }
        if (combined.length > 0) {
          mergeServiceOrders(combined)
        }
        if (anySucceeded) {
          activeOrdersLoaded.value = true
        }
        return serviceOrders.value
      } catch (err) {
        error.value = err?.message || 'Failed to load active service orders'
        return serviceOrders.value
      } finally {
        activeOrdersLoading.value = false
        pendingActivePromise = null
      }
    }

    pendingActivePromise = run()
    return pendingActivePromise
  }

  // Gene - Dec, 12, 2026: fetch Service Orders for one subscriber via /api/v2 (accountNumber or username search)
  const ensureSubscriberServiceOrdersLoaded = async ({ accountNumber = '', username = '' } = {}, { force = false } = {}) => {
    if (hasLoadedList.value && !force) return serviceOrders.value
    const acct = String(accountNumber || '').trim()
    const user = String(username || '').trim()
    const key = subscriberLookupKeyFor({ accountNumber: acct, username: user })
    if (!key) return serviceOrders.value
    if (!force && loadedSubscriberKeys.has(key)) return serviceOrders.value
    if (!force && pendingSubscriberPromises.has(key)) return pendingSubscriberPromises.get(key)

    subscriberLoadingKeys.value = { ...subscriberLoadingKeys.value, [key]: true }
    if (subscriberErrorKeys.value[key]) {
      const nextErrors = { ...subscriberErrorKeys.value }
      delete nextErrors[key]
      subscriberErrorKeys.value = nextErrors
    }
    const promise = ServiceOrderService.getServiceOrdersPaged({
      pageNumber: 1,
      pageSize: 50,
      sortBy: 'id',
      sortDir: 'desc',
      ...(acct ? { accountNumber: acct } : { search: user })
    })
      .then((paged) => {
        if (Array.isArray(paged?.items)) {
          mergeServiceOrders(paged.items)
        }
        loadedSubscriberKeys.add(key)
        return serviceOrders.value
      })
      .catch((err) => {
        console.warn(`[useServiceOrderStore] Failed targeted ServiceOrders lookup (${key}):`, err)
        subscriberErrorKeys.value = { ...subscriberErrorKeys.value, [key]: true }
        return serviceOrders.value
      })
      .finally(() => {
        const next = { ...subscriberLoadingKeys.value }
        delete next[key]
        subscriberLoadingKeys.value = next
        pendingSubscriberPromises.delete(key)
      })

    pendingSubscriberPromises.set(key, promise)
    return promise
  }

  // const isSubscriberLoading = (record) => {
  //   if (!record || typeof record !== 'object') return false
  //   const acct = String(
  //     record.accountNumber ?? record.accountNo ?? record.billingDetails?.accountNo ?? ''
  //   ).trim()
  //   const user = String(
  //     record.username ?? record.name ?? record.radiusUser?.name ?? ''
  //   ).trim()
  //   const loadingMap = subscriberLoadingKeys.value || {}
  //   if (acct && loadingMap[`acct:${acct.toLowerCase()}`]) return true
  //   if (user && loadingMap[`user:${user.toLowerCase()}`]) return true
  //   return false
  // }
  // Gene - Dec, 12, 2026: share the record -> lookup key logic between loading and failed checks
  const subscriberLookupForRecord = (record) => {
    if (!record || typeof record !== 'object') return { accountNumber: '', username: '' }
    const firstFilled = (...vals) => {
      for (const v of vals) {
        const s = v === undefined || v === null ? '' : String(v).trim()
        if (s) return s
      }
      return ''
    }
    return {
      accountNumber: firstFilled(record.accountNo, record.accountNumber, record.billingDetails?.accountNo),
      username: firstFilled(record.username, record.name, record.radiusUser?.name)
    }
  }

  const isSubscriberLoading = (record) => {
    const key = subscriberLookupKeyFor(subscriberLookupForRecord(record))
    return Boolean(key && subscriberLoadingKeys.value?.[key])
  }

  const hasSubscriberLookupFailed = (record) => {
    const key = subscriberLookupKeyFor(subscriberLookupForRecord(record))
    return Boolean(key && subscriberErrorKeys.value?.[key])
  }

  const ensureSubscriberServiceOrdersForRecord = (record, options = {}) =>
    ensureSubscriberServiceOrdersLoaded(subscriberLookupForRecord(record), options)

  const retrySubscriberServiceOrders = (record) =>
    ensureSubscriberServiceOrdersForRecord(record, { force: true })

  // Gene - Dec, 12, 2026: fetch Service Orders assigned to a specific user email via /api/v2
  const ensureAssignedEmailServiceOrdersLoaded = async (email, { force = false } = {}) => {
    if (hasLoadedList.value && !force) return serviceOrders.value
    const cleanEmail = String(email || '').trim()
    const key = cleanEmail.toLowerCase()
    if (!key) return serviceOrders.value
    if (!force && loadedAssignedEmails.has(key)) return serviceOrders.value
    if (!force && pendingAssignedEmailPromises.has(key)) return pendingAssignedEmailPromises.get(key)

    const promise = ServiceOrderService.getServiceOrdersPaged({
      pageNumber: 1,
      pageSize: 100,
      sortBy: 'id',
      sortDir: 'desc',
      assignedEmail: cleanEmail
    })
      .then((paged) => {
        if (Array.isArray(paged?.items)) {
          mergeServiceOrders(paged.items)
        }
        loadedAssignedEmails.add(key)
        return serviceOrders.value
      })
      .catch((err) => {
        console.warn(`[useServiceOrderStore] Failed assignedEmail lookup (${cleanEmail}):`, err)
        return serviceOrders.value
      })
      .finally(() => {
        pendingAssignedEmailPromises.delete(key)
      })

    pendingAssignedEmailPromises.set(key, promise)
    return promise
  }

  const setPendingCreateDraft = (draft) => {
    pendingCreateDraft.value = draft && typeof draft === 'object' ? { ...draft } : null
  }

  const consumePendingCreateDraft = () => {
    const draft = pendingCreateDraft.value
    pendingCreateDraft.value = null
    return draft
  }

  // const invalidateListCache = () => {
  //   hasLoadedList.value = false
  // }
  // Gene - Dec, 12, 2026: clear targeted v2 caches alongside full list cache on mutations
  const invalidateListCache = () => {
    hasLoadedList.value = false
    activeOrdersLoaded.value = false
    loadedSubscriberKeys.clear()
    loadedAssignedEmails.clear()
    subscriberErrorKeys.value = {}
    serviceOrders.value = []
  }

  const getServiceOrderById = async (id) => {
    isLoading.value = true
    error.value = null
    try {
      return await ServiceOrderService.getServiceOrderById(id)
    } catch (err) {
      error.value = err.message || `Failed to fetch service order #${id}`
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const createServiceOrder = async (data) => {
    isLoading.value = true
    error.value = null
    try {
      const response = await ServiceOrderService.createServiceOrder(data)
      // await fetchServiceOrders()
      invalidateListCache()
      return response
    } catch (err) {
      error.value = err.message || 'Failed to create service order'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const updateServiceOrder = async (id, data) => {
    isLoading.value = true
    error.value = null
    try {
      const response = await ServiceOrderService.updateServiceOrder(id, data)
      // await fetchServiceOrders()
      invalidateListCache()
      return response
    } catch (err) {
      error.value = err.message || `Failed to update service order #${id}`
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const deleteServiceOrder = async (id) => {
    isLoading.value = true
    error.value = null
    try {
      const response = await ServiceOrderService.deleteServiceOrder(id)
      // await fetchServiceOrders()
      invalidateListCache()
      return response
    } catch (err) {
      error.value = err.message || `Failed to delete service order #${id}`
      throw err
    } finally {
      isLoading.value = false
    }
  }

  const patchServiceOrder = async (id, data) => {
    isLoading.value = true
    error.value = null
    try {
      const response = await ServiceOrderService.patchServiceOrder(id, data)
      invalidateListCache()
      return response
    } catch (err) {
      error.value = err.message || `Failed to update service order #${id}`
      throw err
    } finally {
      isLoading.value = false
    }
  }

  // Gene - Dec, 13, 2026: fetch KPI counts from /api/v2/ServiceOrders/summary
  const fetchSummary = async ({ fresh = false } = {}) => {
    isLoadingSummary.value = !summary.value
    try {
      const res = await ServiceOrderService.getServiceOrderSummary(fresh ? { fresh: true } : {})
      summary.value = normalizeServiceOrderSummary(res)
      return summary.value
    } catch (err) {
      console.warn('[useServiceOrderStore] Failed to load ServiceOrders summary:', err)
      return summary.value
    } finally {
      isLoadingSummary.value = false
    }
  }

  // Gene - Nov 5, 2026: Added fetchServiceOrderImage action to retrieve binary/base64 Service Order photos
  const fetchServiceOrderImage = async (id) => {
    try {
      return await ServiceOrderService.getServiceOrderImages(id)
    } catch (err) {
      console.warn(`[useServiceOrderStore] Failed to fetch image for Service Order #${id}:`, err)
      throw err
    }
  }

  return {
    serviceOrders,
    summary,
    isLoading,
    isLoadingSummary,
    hasLoadedList,
    activeOrdersLoaded,
    activeOrdersLoading,
    subscriberLoadingKeys,
    subscriberErrorKeys,
    pendingCreateDraft,
    error,
    fetchServiceOrders,
    fetchSummary,
    ensureServiceOrdersLoaded,
    ensureActiveServiceOrdersLoaded,
    ensureSubscriberServiceOrdersLoaded,
    ensureSubscriberServiceOrdersForRecord,
    ensureAssignedEmailServiceOrdersLoaded,
    isSubscriberLoading,
    hasSubscriberLookupFailed,
    retrySubscriberServiceOrders,
    setPendingCreateDraft,
    consumePendingCreateDraft,
    invalidateListCache,
    getServiceOrderById,
    fetchServiceOrderImage,
    createServiceOrder,
    patchServiceOrder,
    updateServiceOrder,
    deleteServiceOrder
  }
})
