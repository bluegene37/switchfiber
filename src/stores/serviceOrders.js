import { defineStore } from 'pinia'
import { ref } from 'vue'
// import { ServiceOrderService } from '../services/serviceOrders'
// Gene - Nov 5, 2026: Explicit .js extension for Node ESM test runner compatibility
import { ServiceOrderService } from '../services/serviceOrders.js'

export const useServiceOrderStore = defineStore('serviceOrders', () => {
  const serviceOrders = ref([])
  const isLoading = ref(false)
  // Gene - Nov, 26, 2026: Track loaded cache and one-shot Service Order draft handoff from Subscribers
  const hasLoadedList = ref(false)
  // Gene - Dec, 12, 2026: track targeted v2 caches so Subscribers, Users, and ServiceOrder modals avoid downloading all rows
  const activeOrdersLoaded = ref(false)
  const activeOrdersLoading = ref(false)
  const subscriberLoadingKeys = ref({})
  const pendingCreateDraft = ref(null)
  const error = ref(null)

  let pendingEnsurePromise = null
  let pendingActivePromise = null
  const loadedSubscriberKeys = new Set()
  const pendingSubscriberPromises = new Map()
  const loadedAssignedEmails = new Set()
  const pendingAssignedEmailPromises = new Map()

  const ACTIVE_VISIT_STATUS_QUERIES = ['Scheduled', 'Dispatched', 'inprogress', 'Reschedule']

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
    const run = async () => {
      try {
        const results = await Promise.allSettled(
          ACTIVE_VISIT_STATUS_QUERIES.map((visitStatus) =>
            ServiceOrderService.getServiceOrdersPaged({
              pageNumber: 1,
              pageSize: 500,
              sortBy: 'id',
              sortDir: 'desc',
              visitStatus
            })
          )
        )
        const combined = []
        let anySucceeded = false
        for (const result of results) {
          if (result.status === 'fulfilled') {
            anySucceeded = true
            if (Array.isArray(result.value?.items)) {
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

  const isSubscriberLoading = (record) => {
    if (!record || typeof record !== 'object') return false
    const acct = String(
      record.accountNumber ?? record.accountNo ?? record.billingDetails?.accountNo ?? ''
    ).trim()
    const user = String(
      record.username ?? record.name ?? record.radiusUser?.name ?? ''
    ).trim()
    const loadingMap = subscriberLoadingKeys.value || {}
    if (acct && loadingMap[`acct:${acct.toLowerCase()}`]) return true
    if (user && loadingMap[`user:${user.toLowerCase()}`]) return true
    return false
  }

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

  // Gene - Nov 5, 2026: Added fetchServiceOrderImage action to retrieve binary/base64 Service Order photos
  const fetchServiceOrderImage = async (id) => {
    try {
      return await ServiceOrderService.getServiceOrderImage(id)
    } catch (err) {
      console.warn(`[useServiceOrderStore] Failed to fetch image for Service Order #${id}:`, err)
      throw err
    }
  }

  return {
    serviceOrders,
    isLoading,
    hasLoadedList,
    activeOrdersLoaded,
    activeOrdersLoading,
    subscriberLoadingKeys,
    pendingCreateDraft,
    error,
    fetchServiceOrders,
    ensureServiceOrdersLoaded,
    ensureActiveServiceOrdersLoaded,
    ensureSubscriberServiceOrdersLoaded,
    ensureAssignedEmailServiceOrdersLoaded,
    isSubscriberLoading,
    setPendingCreateDraft,
    consumePendingCreateDraft,
    invalidateListCache,
    getServiceOrderById,
    fetchServiceOrderImage,
    createServiceOrder,
    updateServiceOrder,
    deleteServiceOrder
  }
})
