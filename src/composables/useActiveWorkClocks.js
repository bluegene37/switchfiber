// Gene - Dec, 18, 2026: reactive active work clock tracking, polling, and stop-clock actions for JO and SO tables
import { ref, computed, watch, onUnmounted } from 'vue'
import { getActiveWorkClocks, getOrderWorkClocks, WorkClockService } from '../services/workClocks.js'
import { normalizeWorkClockEntityType } from '../utils/workClocks.js'
import {
  DEFAULT_FORCE_STOP_CLOCK_NOTE,
  extractRunningSessionsForOrder,
  formatActiveClockSummary,
  indexActiveWorkClocksByOrder,
  resolveWorkClockOrderId,
  shouldTreatClockFetchAsUnavailable
} from '../utils/workClockStatusGuard.js'

const isAbortedRequestError = (err) => (
  err?.name === 'AbortError' ||
  err?.name === 'CanceledError' ||
  err?.code === 'ERR_CANCELED'
)

/**
 * Track RUNNING work clock sessions for Job Orders or Service Orders and expose order lock helpers.
 */
export function useActiveWorkClocks({
  entityType,
  pollIntervalMs = 30000,
  minThrottleMs = 5000
} = {}) {
  const activeByOrderId = ref({})
  const activeItems = ref([])
  const activeOrderCount = computed(() => Object.keys(activeByOrderId.value).length)
  const isLoading = ref(false)
  const isUnavailable = ref(false)
  const liveNowMs = ref(Date.now())

  let requestSeq = 0
  let lastFetchedAtMs = 0
  let activeAbortController = null
  let pollTimer = null
  let liveTimer = null
  let listenersAttached = false
  let suppressSelfClockEvent = false
  const orderRequestSeqById = new Map()

  const resolvedEntityType = computed(() => (
    normalizeWorkClockEntityType(typeof entityType === 'function' ? entityType() : entityType?.value)
  ))

  const abortActiveFetch = () => {
    if (activeAbortController) {
      activeAbortController.abort()
      activeAbortController = null
    }
  }

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  const setLiveTickerActive = (active) => {
    if (active) {
      if (!liveTimer && typeof window !== 'undefined') {
        liveNowMs.value = Date.now()
        liveTimer = setInterval(() => {
          liveNowMs.value = Date.now()
        }, 1000)
      }
      return
    }
    if (liveTimer) {
      clearInterval(liveTimer)
      liveTimer = null
    }
  }

  const refreshActiveClocks = async ({ force = false } = {}) => {
    const type = resolvedEntityType.value
    if (!type) {
      activeByOrderId.value = {}
      activeItems.value = []
      return
    }
    if (isUnavailable.value && !force) return
    // Gene - Dec, 18, 2026: avoid cancelling an in-flight clock load on non-forced refreshes
    if (!force && isLoading.value) return
    if (!force && lastFetchedAtMs > 0 && Date.now() - lastFetchedAtMs < minThrottleMs) {
      return
    }

    abortActiveFetch()
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    activeAbortController = controller
    const seq = ++requestSeq
    isLoading.value = true

    try {
      const config = controller ? { signal: controller.signal } : {}
      const res = await getActiveWorkClocks({ entityType: type }, config)
      if (seq !== requestSeq || controller?.signal?.aborted) return

      isUnavailable.value = false
      lastFetchedAtMs = Date.now()
      const items = Array.isArray(res?.items) ? res.items : []
      activeItems.value = items
      activeByOrderId.value = indexActiveWorkClocksByOrder(items, type)
    } catch (err) {
      if (seq !== requestSeq || isAbortedRequestError(err) || controller?.signal?.aborted) return
      if (shouldTreatClockFetchAsUnavailable(err)) {
        isUnavailable.value = true
        activeItems.value = []
        activeByOrderId.value = {}
        stopPolling()
      } else {
        console.warn('[useActiveWorkClocks] Failed to load active clocks:', err)
      }
    } finally {
      if (seq === requestSeq) {
        if (activeAbortController === controller) {
          activeAbortController = null
        }
        isLoading.value = false
      }
    }
  }

  const syncOrderClockSummary = (recordOrId, rawSummaryOrSessions) => {
    const type = resolvedEntityType.value
    const orderKey = resolveWorkClockOrderId(recordOrId)
    if (!type || !orderKey) return

    const running = extractRunningSessionsForOrder(rawSummaryOrSessions, {
      entityType: type,
      entityId: orderKey
    })
    const isObj = rawSummaryOrSessions && !Array.isArray(rawSummaryOrSessions) && typeof rawSummaryOrSessions === 'object'
    const flaggedActive = Boolean(
      isObj && (rawSummaryOrSessions.hasActiveClock === true || Number(rawSummaryOrSessions.runningCount) > 0)
    )

    const nextMap = { ...activeByOrderId.value }
    if (running.length > 0) {
      const withId = running.map((sess) => (
        resolveWorkClockOrderId(sess.entityId) ? sess : { ...sess, entityId: orderKey }
      ))
      const indexed = indexActiveWorkClocksByOrder(withId, type)
      if (indexed[orderKey]) {
        nextMap[orderKey] = indexed[orderKey]
      }
    } else if (flaggedActive) {
      nextMap[orderKey] = {
        runningCount: Number(rawSummaryOrSessions.runningCount) || 1,
        completedCount: 0,
        totalSeconds: 0,
        activeUsers: Array.isArray(rawSummaryOrSessions.activeUsers) ? [...rawSummaryOrSessions.activeUsers] : [],
        latestStoppedAtUtc: null,
        sessions: []
      }
    } else {
      delete nextMap[orderKey]
    }

    activeByOrderId.value = nextMap
  }

  const fetchOrderClockSummary = async (recordOrId) => {
    const type = resolvedEntityType.value
    const orderKey = resolveWorkClockOrderId(recordOrId)
    if (!type || !orderKey || isUnavailable.value) return null

    const seq = (orderRequestSeqById.get(orderKey) || 0) + 1
    orderRequestSeqById.set(orderKey, seq)

    try {
      const summary = await getOrderWorkClocks(
        type,
        orderKey,
        { includeCancelled: false },
        { cancelOnNavigate: false }
      )
      if (orderRequestSeqById.get(orderKey) !== seq) return summary
      isUnavailable.value = false
      syncOrderClockSummary(orderKey, summary)
      return summary
    } catch (err) {
      if (shouldTreatClockFetchAsUnavailable(err)) {
        isUnavailable.value = true
        stopPolling()
      } else {
        console.warn(`[useActiveWorkClocks] Failed to check clocks for ${type} #${orderKey}:`, err)
      }
      return null
    }
  }

  const getRowClockEntry = (recordOrId) => {
    const orderKey = resolveWorkClockOrderId(recordOrId)
    if (!orderKey) return null
    return activeByOrderId.value[orderKey] || null
  }

  const isRowClockedIn = (recordOrId) => {
    const entry = getRowClockEntry(recordOrId)
    return Boolean(entry && Number(entry.runningCount) > 0)
  }

  const getRowClockSummary = (recordOrId, opts = {}) => (
    formatActiveClockSummary(getRowClockEntry(recordOrId), {
      entityType: resolvedEntityType.value,
      nowMs: opts.live ? liveNowMs.value : Date.now(),
      ...opts
    })
  )

  const stopOrderRunningClocks = async (
    recordOrId,
    sessions = [],
    { stopNotes = '', userId = undefined } = {}
  ) => {
    const type = resolvedEntityType.value
    const orderId = resolveWorkClockOrderId(recordOrId)
    if (!type || !orderId) {
      return { stoppedCount: 0, failedCount: 0, totalAttempted: 0, errors: ['Missing order ID'] }
    }

    const cleanNote = String(stopNotes ?? '').trim().slice(0, 500) || DEFAULT_FORCE_STOP_CLOCK_NOTE
    const running = extractRunningSessionsForOrder(sessions, {
      entityType: type,
      entityId: orderId
    })

    let stoppedCount = 0
    let failedCount = 0
    const errors = []

    if (running.length === 0) {
      try {
        await WorkClockService.stopOrderClock(type, orderId, {
          ...(userId !== undefined && userId !== null ? { userId } : {}),
          stopNotes: cleanNote
        })
        stoppedCount += 1
      } catch (err) {
        failedCount += 1
        errors.push(err?.message || 'Unable to stop active clock.')
      }
    } else {
      for (const sess of running) {
        try {
          if (sess?.id) {
            await WorkClockService.stopClockById(sess.id, { stopNotes: cleanNote })
          } else {
            const targetUserId = sess?.userId ?? userId
            await WorkClockService.stopOrderClock(type, orderId, {
              ...(targetUserId !== undefined && targetUserId !== null ? { userId: targetUserId } : {}),
              stopNotes: cleanNote
            })
          }
          stoppedCount += 1
        } catch (err) {
          failedCount += 1
          errors.push(err?.message || `Unable to stop clock session #${sess?.id || '?'}.`)
        }
      }
    }

    await fetchOrderClockSummary(orderId).catch(() => null)
    refreshActiveClocks({ force: true }).catch(() => {})

    if (stoppedCount > 0 && typeof window !== 'undefined') {
      suppressSelfClockEvent = true
      try {
        window.dispatchEvent(new CustomEvent('work-clock-updated', {
          detail: { entityType: type, entityId: orderId }
        }))
      } finally {
        suppressSelfClockEvent = false
      }
    }

    return {
      stoppedCount,
      failedCount,
      totalAttempted: Math.max(1, running.length),
      errors
    }
  }

  const onExternalClockUpdated = (event) => {
    if (suppressSelfClockEvent || !resolvedEntityType.value) return
    const eventType = normalizeWorkClockEntityType(event?.detail?.entityType)
    if (eventType && eventType !== resolvedEntityType.value) return
    refreshActiveClocks({ force: true }).catch(() => {})
  }

  const onVisibilityChange = () => {
    if (typeof document === 'undefined' || document.hidden) return
    if (!resolvedEntityType.value || isUnavailable.value) return
    refreshActiveClocks().catch(() => {})
  }

  const attachListeners = () => {
    if (listenersAttached || typeof window === 'undefined') return
    window.addEventListener('work-clock-updated', onExternalClockUpdated)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    listenersAttached = true
  }

  const detachListeners = () => {
    if (!listenersAttached || typeof window === 'undefined') return
    window.removeEventListener('work-clock-updated', onExternalClockUpdated)
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
    listenersAttached = false
  }

  const startPolling = () => {
    if (pollTimer || typeof window === 'undefined') return
    if (!resolvedEntityType.value || isUnavailable.value) return
    pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (!resolvedEntityType.value || isUnavailable.value) return
      refreshActiveClocks().catch(() => {})
    }, pollIntervalMs)
  }

  watch(
    resolvedEntityType,
    (next) => {
      abortActiveFetch()
      requestSeq += 1
      orderRequestSeqById.clear()
      activeByOrderId.value = {}
      activeItems.value = []
      isUnavailable.value = false
      lastFetchedAtMs = 0
      stopPolling()

      if (!next) {
        detachListeners()
        setLiveTickerActive(false)
        return
      }

      if (typeof window !== 'undefined') {
        attachListeners()
        startPolling()
        refreshActiveClocks({ force: true }).catch(() => {})
      }
    },
    { immediate: true }
  )

  onUnmounted(() => {
    abortActiveFetch()
    stopPolling()
    setLiveTickerActive(false)
    detachListeners()
  })

  return {
    activeByOrderId,
    activeItems,
    activeOrderCount,
    isLoading,
    isUnavailable,
    liveNowMs,
    refreshActiveClocks,
    fetchOrderClockSummary,
    syncOrderClockSummary,
    getRowClockEntry,
    isRowClockedIn,
    getRowClockSummary,
    stopOrderRunningClocks,
    setLiveTickerActive
  }
}
