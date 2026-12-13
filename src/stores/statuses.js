/*
// Gene - Nov, 26, 2026: Pinia store for centralized /api/Status options, token-aware overlays, and label lookup
import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  StatusService,
  groupStatusesByType,
  normalizeStatusToken,
  normalizeStatusType,
  resolveStatusLabel
} from '../services/status.js'
*/
// Gene - Nov, 27, 2026: Add computed, DEFAULT_STATUSES, and getFallbackStatusOptions for JSON fallback + live /api/Status mode
import { defineStore } from 'pinia'
// import { computed, ref } from 'vue'
// Gene - Dec, 13, 2026: v2 Status helpers (grouped load, lookup index, writes) and badge colors
import { computed, ref, shallowRef } from 'vue'
import {
  DEFAULT_STATUSES,
  StatusService,
  StatusV2Service,
  buildStatusColorPatch,
  buildStatusCreatePayload,
  buildStatusLookupIndex,
  buildStatusUpdatePayload,
  flattenStatusResponse,
  getFallbackStatusOptions,
  groupStatusesByType,
  lookupStatusInIndex,
  normalizeStatusDto,
  normalizeStatusToken,
  normalizeStatusType,
  resolveStatusLabel,
  summarizeStatusTypes
} from '../services/status.js'
// import { buildStatusBadgeStyle } from '../utils/statusColor.js'
// Gene - Dec, 13, 2026: also import getStatusSwatchColor for historical option swatches
import { buildStatusBadgeStyle, getStatusSwatchColor } from '../utils/statusColor.js'

const extractArray = (response) => {
  if (Array.isArray(response)) return response
  if (response && typeof response === 'object') {
    const arrayKey = Object.keys(response).find(k => Array.isArray(response[k]))
    if (arrayKey) return response[arrayKey]
  }
  return []
}

export const useStatusStore = defineStore('statuses', () => {
  const statuses = ref([])
  const groupedByType = ref({})
  const isLoading = ref(false)
  const isLoaded = ref(false)
  const isSeeding = ref(false)
  const error = ref(null)
  // Gene - Nov, 27, 2026: Cached JSON fallback map and fallback indicator when live /api/Status is unavailable or empty
  const fallbackGroupedByType = groupStatusesByType(DEFAULT_STATUSES)
  const isUsingFallback = computed(() => !isLoaded.value || statuses.value.length === 0 || Boolean(error.value))

  let pendingLoadPromise = null

  // Gene - Dec, 13, 2026: labels map keeps disabled rows so old records still show a nice label,
  // lookup index gives O(1) type+name/code -> status for color and isEnabled checks
  const allGroupedByType = ref({})
  const statusIndex = shallowRef(new Map())
  const typeGroups = computed(() => summarizeStatusTypes(statuses.value))

  const rebuildDerived = () => {
    const rows = statuses.value
    groupedByType.value = groupStatusesByType(rows)
    allGroupedByType.value = groupStatusesByType(rows.map(r => ({ ...r, isEnabled: true })))
    statusIndex.value = buildStatusLookupIndex(rows)
  }

  // const loadStatuses = async ({ force = false } = {}) => {
  //   if (pendingLoadPromise && !force) return pendingLoadPromise
  //   if (isLoaded.value && !force) return groupedByType.value
  //
  //   isLoading.value = true
  //   error.value = null
  //
  //   const run = async () => {
  //     try {
  //       const response = await StatusService.getAll()
  //       const rows = extractArray(response)
  //       statuses.value = [...rows]
  //       groupedByType.value = groupStatusesByType(rows)
  //       isLoaded.value = true
  //       return groupedByType.value
  //     } catch (err) {
  //       error.value = err?.message || 'Unable to load statuses.'
  //       return groupedByType.value
  //     } finally {
  //       isLoading.value = false
  //       pendingLoadPromise = null
  //     }
  //   }
  //
  //   pendingLoadPromise = run()
  //   return pendingLoadPromise
  // }
  // Gene - Dec, 13, 2026: one GET /api/v2/Status?groupBy=type for every status (enabled + disabled).
  // Dropdowns filter disabled ones out locally, badges and labels still need them.
  const loadStatuses = async ({ force = false } = {}) => {
    if (pendingLoadPromise && !force) return pendingLoadPromise
    if (isLoaded.value && !force) return groupedByType.value

    isLoading.value = true
    error.value = null

    const run = async () => {
      try {
        const response = await StatusV2Service.getStatusesGrouped({ groupBy: 'type' })
        statuses.value = flattenStatusResponse(response)
        rebuildDerived()
        isLoaded.value = true
        return groupedByType.value
      } catch (err) {
        error.value = err?.message || 'Unable to load statuses.'
        return groupedByType.value
      } finally {
        isLoading.value = false
        pendingLoadPromise = null
      }
    }

    pendingLoadPromise = run()
    return pendingLoadPromise
  }

  const lookupStatus = (typeCode, value) => lookupStatusInIndex(statusIndex.value, typeCode, value)
  // true when the server has at least one row (enabled or not) for this type
  const hasLiveType = (typeCode) => {
    const t = normalizeStatusType(typeCode)
    return Boolean(t) && typeGroups.value.some(g => g.key === t)
  }
  const getStatusColor = (typeCode, value) => lookupStatus(typeCode, value)?.color || null
  // unknown statuses count as enabled so we never hide something we can't match
  const isStatusEnabled = (typeCode, value) => lookupStatus(typeCode, value)?.isEnabled !== false
  // Gene - Dec, 13, 2026: explicit disabled check and token set for filtering out inactive rows
  const isStatusDisabled = (typeCode, value) => lookupStatus(typeCode, value)?.isEnabled === false
  const getDisabledTokens = (typeCode = '') => {
    const normType = normalizeStatusType(typeCode)
    const tokens = new Set()
    for (const row of statuses.value) {
      if (!row || row.isEnabled !== false) continue
      if (normType && normalizeStatusType(row.type) !== normType) continue
      const nameTok = normalizeStatusToken(row.name)
      const descTok = normalizeStatusToken(row.description)
      const codeTok = normalizeStatusToken(row.code)
      if (nameTok) tokens.add(nameTok)
      if (descTok) tokens.add(descTok)
      if (codeTok) tokens.add(codeTok)
    }
    return tokens
  }
  /** Inline badge style from the configured color, or null to keep the default badge class. */
  const getBadgeStyle = (typeCode, value) => buildStatusBadgeStyle(getStatusColor(typeCode, value))

  /**
   * Keep a record's current value selectable even when it's disabled or missing
   * from the enabled-only option list, labelled so users know it's retired.
   */
  const withCurrentOption = (options, currentVal, typeCode = '') => {
    const list = Array.isArray(options) ? [...options] : []
    if (currentVal === null || currentVal === undefined) return list
    const str = String(currentVal).trim()
    if (!str) return list
    const token = normalizeStatusToken(str)
    const exists = list.some(opt =>
      String(opt?.value ?? '').trim() === str ||
      normalizeStatusToken(opt?.value) === token ||
      normalizeStatusToken(opt?.label) === token
    )
    if (exists) return list
    const match = lookupStatus(typeCode, str)
    const baseLabel = match?.description || match?.name || str
    const label = match && match.isEnabled === false ? `${baseLabel} (disabled)` : baseLabel
    // list.unshift({ label, value: currentVal })
    // Gene - Dec, 13, 2026: carry configured color and disabled marker onto historical option
    const color = String(match?.color || '').trim()
    const hex = getStatusSwatchColor(color)
    list.unshift({
      label,
      value: currentVal,
      ...(color ? { color } : {}),
      ...(hex ? { hex } : {}),
      ...(match?.isEnabled === false ? { isDisabled: true } : {})
    })
    return list
  }

  const findLocalIndex = (status) => statuses.value.findIndex(s =>
    (status?.id !== null && status?.id !== undefined && s.id === status.id) ||
    (status?.code && s.code === status.code)
  )

  const replaceLocal = (status, patch) => {
    const idx = findLocalIndex(status)
    if (idx === -1) return null
    const prev = statuses.value[idx]
    const next = [...statuses.value]
    next[idx] = { ...prev, ...patch }
    statuses.value = next
    rebuildDerived()
    return prev
  }

  const idOrCodeOf = (status) => (status?.id !== null && status?.id !== undefined ? status.id : status?.code)

  /** Optimistic PATCH { isEnabled }, rolls back and rethrows on failure. */
  const toggleEnabled = async (status, nextEnabled = !status?.isEnabled) => {
    const prev = replaceLocal(status, { isEnabled: Boolean(nextEnabled) })
    try {
      const res = await StatusV2Service.patchStatus(idOrCodeOf(status), { isEnabled: Boolean(nextEnabled) })
      if (res && typeof res === 'object' && !Array.isArray(res) && res.id !== undefined) {
        replaceLocal(status, normalizeStatusDto(res))
      }
      return res
    } catch (err) {
      if (prev) replaceLocal(status, { isEnabled: prev.isEnabled })
      throw err
    }
  }

  /** Optimistic PATCH { color } (blank clears), rolls back and rethrows on failure. */
  const setStatusColor = async (status, color) => {
    const patch = buildStatusColorPatch(color)
    const prev = replaceLocal(status, { color: patch.color || null })
    try {
      const res = await StatusV2Service.patchStatus(idOrCodeOf(status), patch)
      if (res && typeof res === 'object' && !Array.isArray(res) && res.id !== undefined) {
        replaceLocal(status, normalizeStatusDto(res))
      }
      return res
    } catch (err) {
      if (prev) replaceLocal(status, { color: prev.color })
      throw err
    }
  }

  /** POST then refetch (server cache is invalidated on writes). */
  const createStatus = async (input, createdBy) => {
    const res = await StatusV2Service.createStatus(buildStatusCreatePayload(input, createdBy))
    await loadStatuses({ force: true })
    return res
  }

  /** PUT then refetch. */
  const updateStatus = async (status, input) => {
    const res = await StatusV2Service.updateStatus(idOrCodeOf(status), buildStatusUpdatePayload(input))
    await loadStatuses({ force: true })
    return res
  }

  /*
  const getOptions = (typeCode, fallbackOptions = [], { preserveFallbackOnly = false } = {}) => {
    const normType = normalizeStatusType(typeCode)
    const apiList = Array.isArray(groupedByType.value?.[normType]) ? groupedByType.value[normType] : []
    const fallbackList = Array.isArray(fallbackOptions) ? fallbackOptions : []
    if (apiList.length === 0) return fallbackList

    const apiByLower = new Map()
    const apiByToken = new Map()
    for (const item of apiList) {
      const val = String(item?.value ?? '').trim()
      if (!val) continue
      const lower = val.toLowerCase()
      const token = normalizeStatusToken(val)
      if (!apiByLower.has(lower)) apiByLower.set(lower, item)
      if (token && !apiByToken.has(token)) apiByToken.set(token, item)
    }

    if (preserveFallbackOnly) {
      return fallbackList.map((opt) => {
        const val = String(opt?.value ?? '').trim()
        const lower = val.toLowerCase()
        const token = normalizeStatusToken(val)
        return apiByLower.get(lower) || (token ? apiByToken.get(token) : null) || opt
      })
    }

    const merged = []
    const seenTokens = new Set()
    const seenLower = new Set()
    for (const item of [...apiList, ...fallbackList]) {
      const val = String(item?.value ?? '').trim()
      if (!val) continue
      const lower = val.toLowerCase()
      const token = normalizeStatusToken(val)
      if (seenLower.has(lower) || (token && seenTokens.has(token))) continue
      seenLower.add(lower)
      if (token) seenTokens.add(token)
      merged.push({
        ...(typeof item === 'object' ? item : {}),
        label: String(item?.label || val).trim(),
        value: val
      })
    }
    return merged
  }
  */
  // Gene - Nov, 27, 2026: Use live /api/Status authoritatively when available and fall back to saved JSON catalog when unavailable/empty
  const getOptions = (typeCode, fallbackOptions = null, { preserveFallbackOnly = false } = {}) => {
    const normType = normalizeStatusType(typeCode)
    const jsonFallback = getFallbackStatusOptions(normType)
    const fallbackList = (Array.isArray(fallbackOptions) && fallbackOptions.length > 0)
      ? fallbackOptions
      : jsonFallback
    const apiList = Array.isArray(groupedByType.value?.[normType]) ? groupedByType.value[normType] : []
    // if (apiList.length === 0) return fallbackList
    // Gene - Dec, 13, 2026: type exists on the server but every status is disabled, so offer nothing
    if (apiList.length === 0) return hasLiveType(normType) ? [] : fallbackList

    const hexByLower = new Map()
    const hexByToken = new Map()
    for (const fb of [...fallbackList, ...jsonFallback]) {
      if (typeof fb?.hex === 'string' && fb.hex.trim()) {
        const val = String(fb.value ?? '').trim()
        const lower = val.toLowerCase()
        const token = normalizeStatusToken(val)
        if (lower && !hexByLower.has(lower)) hexByLower.set(lower, fb.hex.trim())
        if (token && !hexByToken.has(token)) hexByToken.set(token, fb.hex.trim())
      }
    }

    const attachFallbackHex = (item, opt = null) => {
      const val = String(item?.value ?? '').trim()
      const lower = val.toLowerCase()
      const token = normalizeStatusToken(val)
      // const hex = item?.hex || opt?.hex || hexByLower.get(lower) || (token ? hexByToken.get(token) : '')
      // return {
      //   label: String(item?.label || val).trim(),
      //   value: val,
      //   ...(hex ? { hex } : {})
      // }
      // Gene - Dec, 13, 2026: preserve raw v2 Status.color alongside swatch hex
      const color = String(item?.color || opt?.color || '').trim()
      const hex = item?.hex || opt?.hex || hexByLower.get(lower) || (token ? hexByToken.get(token) : '')
      return {
        label: String(item?.label || val).trim(),
        value: val,
        ...(color ? { color } : {}),
        ...(hex ? { hex } : {})
      }
    }

    const apiByLower = new Map()
    const apiByToken = new Map()
    for (const item of apiList) {
      const val = String(item?.value ?? '').trim()
      if (!val) continue
      const lower = val.toLowerCase()
      const token = normalizeStatusToken(val)
      if (!apiByLower.has(lower)) apiByLower.set(lower, item)
      if (token && !apiByToken.has(token)) apiByToken.set(token, item)
    }

    if (preserveFallbackOnly) {
      const matched = []
      const seenLower = new Set()
      const seenTokens = new Set()
      for (const opt of fallbackList) {
        const val = String(opt?.value ?? '').trim()
        const lower = val.toLowerCase()
        const token = normalizeStatusToken(val)
        const apiMatch = apiByLower.get(lower) || (token ? apiByToken.get(token) : null)
        if (!apiMatch) continue
        const matchVal = String(apiMatch.value ?? '').trim()
        const matchLower = matchVal.toLowerCase()
        const matchToken = normalizeStatusToken(matchVal)
        if (!matchVal || seenLower.has(matchLower) || (matchToken && seenTokens.has(matchToken))) continue
        seenLower.add(matchLower)
        if (matchToken) seenTokens.add(matchToken)
        matched.push(attachFallbackHex(apiMatch, opt))
      }
      // return matched.length > 0 ? matched : fallbackList
      // Gene - Dec, 13, 2026: return empty when server type is live and every item is disabled
      return matched.length > 0 ? matched : (hasLiveType(normType) ? [] : fallbackList)
    }

    return apiList.map(item => attachFallbackHex(item))
  }

  // const getLabel = (typeCode, rawValue) => {
  //   return resolveStatusLabel(groupedByType.value, typeCode, rawValue)
  // }
  // Gene - Dec, 13, 2026: resolve labels from all statuses so disabled ones still read nicely
  const getLabel = (typeCode, rawValue) => {
    return resolveStatusLabel(allGroupedByType.value, typeCode, rawValue)
  }

  const seedDefaults = async (createdBy = '1') => {
    isSeeding.value = true
    error.value = null
    try {
      const result = await StatusService.seedDefaultStatuses(createdBy)
      await loadStatuses({ force: true })
      return result
    } catch (err) {
      error.value = err?.message || 'Failed to seed default statuses.'
      throw err
    } finally {
      isSeeding.value = false
    }
  }

  return {
    statuses,
    groupedByType,
    fallbackGroupedByType,
    isUsingFallback,
    isLoading,
    isLoaded,
    isSeeding,
    error,
    loadStatuses,
    getOptions,
    getLabel,
    seedDefaults,
    // Gene - Dec, 13, 2026: v2 lookups and writes
    allGroupedByType,
    typeGroups,
    lookupStatus,
    hasLiveType,
    getStatusColor,
    isStatusEnabled,
    isStatusDisabled,
    getDisabledTokens,
    getBadgeStyle,
    withCurrentOption,
    toggleEnabled,
    setStatusColor,
    createStatus,
    updateStatus
  }
})
