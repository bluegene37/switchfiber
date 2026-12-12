// Gene - Dec, 12, 2026: fetch v2 status tab counts in parallel with pageSize=1 and AbortController
import { computed, onUnmounted, ref, unref, watch } from 'vue'
import { CrudService } from '../services/crud.js'
import { normalizeStatusToken } from '../services/status.js'
import { buildV2StatusCountRequests, parseV2PagedResponse } from '../utils/v2ReadApi.js'

/**
 * Parallel `pageSize=1` status tab counts for `/api/v2` list screens.
 * Uses the main table's `totalCount` for the active tab and requests only the
 * remaining tabs when the date/assignee/search scope changes.
 */
export function useV2StatusCounts({
  endpoint = 'ServiceOrders',
  tabValues,
  scopeParams,
  activeStatus,
  activeTotalCount,
  isMainFetching,
  enabled = true
} = {}) {
  const countsByToken = ref({})
  const isLoadingCounts = ref(false)

  let activeController = null
  let fetchEpoch = 0
  let lastScopeKey = ''
  const fetchedTokensForScope = new Set()

  const normalizedTabs = computed(() => {
    const raw = unref(tabValues)
    const list = Array.isArray(raw) ? raw : []
    const out = []
    const seen = new Set()
    for (const item of list) {
      const val = item === null || item === undefined ? '' : String(item).trim()
      const token = normalizeStatusToken(val)
      if (seen.has(token)) continue
      seen.add(token)
      out.push({ value: val, token })
    }
    return out
  })

  const scopeSignature = computed(() => {
    if (!unref(enabled)) return ''
    const ep = String(unref(endpoint) || '').trim()
    if (!ep) return ''
    const scope = unref(scopeParams) || {}
    const preview = buildV2StatusCountRequests(ep, [''], {
      search: scope.search || '',
      filterParams: scope.filterParams || {},
      clientFilters: scope.clientFilters || {},
      statusField: scope.statusField || '',
      internalFromDate: scope.internalFromDate ?? null,
      internalToDate: scope.internalToDate ?? null
    })
    const baseParams = preview[0]?.params || {}
    const serialized = Object.keys(baseParams)
      .filter(k => k !== 'pageNumber' && k !== 'pageSize' && k !== 'fresh')
      .sort()
      .map(k => `${k}=${baseParams[k]}`)
      .join('&')
    return `${ep}|${scope.statusField || ''}|${serialized}`
  })

  const activeStatusToken = computed(() => normalizeStatusToken(unref(activeStatus) || ''))
  const hasMainFetchingSignal = isMainFetching !== undefined
  let syncScopeKey = ''
  let syncActiveTok = ''
  let sawFetchForCurrentSelection = false
  let prevObservedTotal = undefined

  // Keep the active tab count synced with the main list response without an extra count call,
  // ignoring the previous scope's stale total before the new main request starts.
  watch(
    [() => unref(activeTotalCount), () => unref(isMainFetching), activeStatusToken, scopeSignature],
    ([total, mainFetching, activeTok, scopeKey]) => {
      if (!unref(enabled) || !scopeKey) return
      if (scopeKey !== syncScopeKey || activeTok !== syncActiveTok) {
        syncScopeKey = scopeKey
        syncActiveTok = activeTok
        sawFetchForCurrentSelection = Boolean(mainFetching)
      }
      if (mainFetching) {
        sawFetchForCurrentSelection = true
        prevObservedTotal = total
        return
      }
      const totalChanged = prevObservedTotal !== undefined && total !== prevObservedTotal
      prevObservedTotal = total
      if (hasMainFetchingSignal && !sawFetchForCurrentSelection && !totalChanged) {
        return
      }
      if (total === null || total === undefined) return
      const numeric = Number(total)
      if (!Number.isFinite(numeric)) return
      sawFetchForCurrentSelection = true
      if (countsByToken.value[activeTok] !== numeric) {
        countsByToken.value = {
          ...countsByToken.value,
          [activeTok]: numeric
        }
      }
      if (lastScopeKey === scopeKey) {
        fetchedTokensForScope.add(activeTok)
      }
    },
    { immediate: true }
  )

  const runCountFetch = async ({ fresh = false, onlyMissing = false } = {}) => {
    const scopeKey = scopeSignature.value
    if (!unref(enabled) || !scopeKey) {
      if (activeController) {
        activeController.abort()
        activeController = null
      }
      isLoadingCounts.value = false
      return
    }

    const ep = String(unref(endpoint) || '').trim()
    const scope = unref(scopeParams) || {}
    const tabs = normalizedTabs.value
    if (!tabs.length) return

    const activeTok = activeStatusToken.value
    const targetTabs = tabs.filter((t) => {
      if (t.token === activeTok) return false
      if (onlyMissing && !fresh && fetchedTokensForScope.has(t.token)) return false
      return true
    })

    if (!targetTabs.length) {
      return
    }

    const requests = buildV2StatusCountRequests(
      ep,
      targetTabs.map(t => t.value),
      {
        search: scope.search || '',
        filterParams: scope.filterParams || {},
        clientFilters: scope.clientFilters || {},
        statusField: scope.statusField || '',
        internalFromDate: scope.internalFromDate ?? null,
        internalToDate: scope.internalToDate ?? null,
        fresh
      }
    )
    if (!requests.length) return

    if (activeController) {
      activeController.abort()
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    activeController = controller
    const epoch = ++fetchEpoch
    isLoadingCounts.value = true

    try {
      const results = await Promise.allSettled(
        requests.map((req) =>
          CrudService.listV2(
            req.path,
            req.params,
            controller ? { signal: controller.signal } : {}
          ).then((res) => ({
            token: req.token,
            totalCount: parseV2PagedResponse(res).totalCount
          }))
        )
      )

      if (epoch !== fetchEpoch || (controller && controller.signal.aborted)) {
        return
      }

      const nextCounts = { ...countsByToken.value }
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          nextCounts[result.value.token] = result.value.totalCount
          fetchedTokensForScope.add(result.value.token)
        }
      }
      countsByToken.value = nextCounts
    } finally {
      if (epoch === fetchEpoch) {
        isLoadingCounts.value = false
        if (activeController === controller) {
          activeController = null
        }
      }
    }
  }

  const tabSignature = computed(() => normalizedTabs.value.map(t => t.token).join(','))

  watch(
    [scopeSignature, tabSignature, () => unref(enabled)],
    ([nextScope, , isEnabled]) => {
      if (!isEnabled || !nextScope) {
        lastScopeKey = ''
        fetchedTokensForScope.clear()
        if (activeController) {
          activeController.abort()
          activeController = null
        }
        isLoadingCounts.value = false
        return
      }
      if (nextScope !== lastScopeKey) {
        lastScopeKey = nextScope
        fetchedTokensForScope.clear()
        runCountFetch({ fresh: false, onlyMissing: false })
        return
      }
      runCountFetch({ fresh: false, onlyMissing: true })
    },
    { immediate: true }
  )

  const refreshCounts = ({ fresh = true } = {}) => {
    fetchedTokensForScope.clear()
    lastScopeKey = scopeSignature.value
    return runCountFetch({ fresh, onlyMissing: false })
  }

  const countFor = (status) => {
    const token = normalizeStatusToken(status || '')
    if (token in countsByToken.value) {
      return countsByToken.value[token]
    }
    return null
  }

  const totalCount = computed(() => {
    if ('' in countsByToken.value) return countsByToken.value['']
    const activeTok = activeStatusToken.value
    if (activeTok in countsByToken.value) return countsByToken.value[activeTok]
    return null
  })

  onUnmounted(() => {
    if (activeController) {
      activeController.abort()
      activeController = null
    }
  })

  return {
    countsByToken,
    countFor,
    totalCount,
    isLoadingCounts,
    refreshCounts
  }
}

export default useV2StatusCounts
