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
// import { computed, ref, shallowRef } from 'vue'
// Gene - Dec, 13, 2026: import watch and appConfigStore to persist status font color and bold style overrides
import { computed, ref, shallowRef, watch } from 'vue'
import { useAppConfigStore } from './appConfig.js'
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
// import { buildStatusBadgeStyle, getStatusSwatchColor } from '../utils/statusColor.js'
// Gene - Dec, 13, 2026: import text style packing, normalization, and custom background helpers
import {
  STATUS_TEXT_STYLE_CONFIG_PREFIX,
  STATUS_TEXT_STYLE_STORAGE_KEY,
  buildStatusBadgeStyle,
  getStatusSwatchColor,
  hasCustomStatusBackground,
  hasCustomStatusTextStyle,
  normalizeIsBold,
  normalizeStatusTextStyle,
  packStatusTextStyleChunks,
  parseStatusTextStyles
} from '../utils/statusColor.js'

const readCachedTextStyles = () => {
  if (typeof localStorage === 'undefined') return {}
  try {
    return parseStatusTextStyles(localStorage.getItem(STATUS_TEXT_STYLE_STORAGE_KEY))
  } catch {
    return {}
  }
}

const writeCachedTextStyles = (map) => {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(STATUS_TEXT_STYLE_STORAGE_KEY, JSON.stringify(map || {}))
  } catch {
    // ignore storage errors in private mode
  }
}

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

  // Gene - Dec, 13, 2026: store per-status fontColor and isBold overrides in ApplicationConfiguration + localStorage
  const appConfigStore = useAppConfigStore()
  const cachedTextStyles = ref(readCachedTextStyles())
  const optimisticTextStyles = ref(null)
  const serverTextStyles = computed(() => parseStatusTextStyles(appConfigStore.configs))

  watch(serverTextStyles, (val) => {
    if (appConfigStore.isLoaded) {
      cachedTextStyles.value = val
      writeCachedTextStyles(val)
    }
  }, { immediate: true })

  const textStylesByKey = computed(() => {
    if (optimisticTextStyles.value) return optimisticTextStyles.value
    if (appConfigStore.isLoaded || Object.keys(serverTextStyles.value).length > 0) return serverTextStyles.value
    return cachedTextStyles.value
  })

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
  // Gene - Dec, 13, 2026: text style lookup, custom bg check, and shared badge style with fontColor/isBold
  const statusStyleKeyOf = (status) => {
    if (!status || typeof status !== 'object') return ''
    const code = String(status.code ?? '').trim()
    if (code) return code
    const t = normalizeStatusType(status.type)
    const tok = normalizeStatusToken(status.name || status.description)
    if (t && tok) return `${t}|${tok}`
    if (status.id !== null && status.id !== undefined) return `#${status.id}`
    return ''
  }

  const getStatusTextStyle = (typeCode, value) => {
    const row = lookupStatus(typeCode, value)
    const styles = textStylesByKey.value || {}
    const normType = normalizeStatusType(row?.type || typeCode)
    const candidates = []
    if (row?.code) candidates.push(String(row.code).trim())
    if (normType) {
      const nameTok = normalizeStatusToken(row?.name)
      const descTok = normalizeStatusToken(row?.description)
      const valTok = normalizeStatusToken(value)
      if (nameTok) candidates.push(`${normType}|${nameTok}`)
      if (descTok) candidates.push(`${normType}|${descTok}`)
      if (valTok) candidates.push(`${normType}|${valTok}`)
    }
    if (row?.id !== null && row?.id !== undefined) candidates.push(`#${row.id}`)

    let found = null
    for (const k of candidates) {
      if (k && Object.prototype.hasOwnProperty.call(styles, k)) {
        found = styles[k]
        break
      }
    }

    const fontColor = found?.fontColor || row?.fontColor || null
    const rowBold = normalizeIsBold(row?.isBold)
    const isBold = found && typeof found.isBold === 'boolean'
      ? found.isBold
      : (typeof rowBold === 'boolean' ? rowBold : null)
    return { fontColor, isBold }
  }

  const getStatusFontColor = (typeCode, value) => getStatusTextStyle(typeCode, value).fontColor
  const isStatusBold = (typeCode, value) => getStatusTextStyle(typeCode, value).isBold
  const hasCustomBackgroundColor = (typeCode, value) => hasCustomStatusBackground(getStatusColor(typeCode, value))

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
  // const getBadgeStyle = (typeCode, value) => buildStatusBadgeStyle(getStatusColor(typeCode, value))
  // Gene - Dec, 13, 2026: include configured fontColor and isBold overrides
  const getBadgeStyle = (typeCode, value) =>
    buildStatusBadgeStyle(getStatusColor(typeCode, value), getStatusTextStyle(typeCode, value))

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
    // const textStyle = getStatusTextStyle(typeCode, str)
    const textStyle = getStatusTextStyle(typeCode, str)
    list.unshift({
      label,
      value: currentVal,
      ...(color ? { color } : {}),
      ...(hex ? { hex } : {}),
      ...(textStyle.fontColor ? { fontColor: textStyle.fontColor } : {}),
      ...(typeof textStyle.isBold === 'boolean' ? { isBold: textStyle.isBold } : {}),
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

  // /** POST then refetch (server cache is invalidated on writes). */
  // const createStatus = async (input, createdBy) => {
  //   const res = await StatusV2Service.createStatus(buildStatusCreatePayload(input, createdBy))
  //   await loadStatuses({ force: true })
  //   return res
  // }
  //
  // /** PUT then refetch. */
  // const updateStatus = async (status, input) => {
  //   const res = await StatusV2Service.updateStatus(idOrCodeOf(status), buildStatusUpdatePayload(input))
  //   await loadStatuses({ force: true })
  //   return res
  // }
  // Gene - Dec, 13, 2026: persist per-status fontColor and isBold via ApplicationConfiguration chunks
  const setStatusTextStyle = async (status, { fontColor, isBold } = {}, { previousKey = '' } = {}) => {
    if (!appConfigStore.isLoaded && !appConfigStore.isLoading) {
      await appConfigStore.loadConfigs()
    }
    const baseMap = (appConfigStore.isLoaded || Object.keys(serverTextStyles.value).length > 0)
      ? serverTextStyles.value
      : cachedTextStyles.value
    const nextMap = { ...baseMap }
    const key = statusStyleKeyOf(status)
    if (!key) return null
    if (previousKey && previousKey !== key) delete nextMap[previousKey]

    const normalized = normalizeStatusTextStyle({ fontColor, isBold })
    if (hasCustomStatusTextStyle(normalized)) {
      nextMap[key] = normalized
    } else {
      delete nextMap[key]
    }

    const prevCache = { ...cachedTextStyles.value }
    optimisticTextStyles.value = nextMap
    cachedTextStyles.value = nextMap
    writeCachedTextStyles(nextMap)

    try {
      const chunks = packStatusTextStyleChunks(nextMap)
      for (const chunk of chunks) {
        await appConfigStore.upsertSetting(chunk.name, {
          value: chunk.value,
          description: 'Status badge font color and bold style overrides',
          isEnable: true
        })
      }
      const prefixUpper = STATUS_TEXT_STYLE_CONFIG_PREFIX.toUpperCase()
      const usedNames = new Set(chunks.map(c => c.name.toUpperCase()))
      const extraRows = (appConfigStore.configs || []).filter(c => {
        const n = String(c?.name || '').trim().toUpperCase()
        return n.startsWith(prefixUpper) && /^STATUS_STYLE\d+$/.test(n) && !usedNames.has(n) && c?.isEnable !== false
      })
      for (const row of extraRows) {
        await appConfigStore.upsertSetting(row.name, {
          value: '{}',
          description: row.description || 'Status badge font color and bold style overrides',
          isEnable: false
        })
      }
      optimisticTextStyles.value = null
      cachedTextStyles.value = nextMap
      writeCachedTextStyles(nextMap)
      return nextMap
    } catch (err) {
      optimisticTextStyles.value = null
      cachedTextStyles.value = prevCache
      writeCachedTextStyles(prevCache)
      throw err
    }
  }

  /** POST then refetch (server cache is invalidated on writes), plus optional fontColor/isBold save. */
  const createStatus = async (input, createdBy) => {
    const res = await StatusV2Service.createStatus(buildStatusCreatePayload(input, createdBy))
    await loadStatuses({ force: true })
    const desired = normalizeStatusTextStyle(input)
    if (hasCustomStatusTextStyle(desired)) {
      const createdRow = (res && typeof res === 'object' && res.id !== undefined ? normalizeStatusDto(res) : null) ||
        lookupStatus(input?.type, input?.code || input?.name) ||
        { ...input, type: normalizeStatusType(input?.type) }
      await setStatusTextStyle(createdRow, desired)
    }
    return res
  }

  /** PUT then refetch, plus optional fontColor/isBold update. */
  const updateStatus = async (status, input) => {
    const prevKey = statusStyleKeyOf(status)
    const existingStyle = getStatusTextStyle(status?.type, status?.code || status?.name)
    const res = await StatusV2Service.updateStatus(idOrCodeOf(status), buildStatusUpdatePayload(input))
    await loadStatuses({ force: true })
    const hasStyleInput = input && (
      Object.prototype.hasOwnProperty.call(input, 'fontColor') ||
      Object.prototype.hasOwnProperty.call(input, 'isBold')
    )
    const updatedRow = lookupStatus(input?.type, input?.code || input?.name) ||
      (res && typeof res === 'object' && res.id !== undefined ? normalizeStatusDto(res) : null) ||
      { ...status, ...input }
    const nextKey = statusStyleKeyOf(updatedRow)
    const nextStyle = hasStyleInput
      ? normalizeStatusTextStyle({ fontColor: input.fontColor, isBold: input.isBold })
      : existingStyle
    const styleChanged = hasStyleInput && (
      (nextStyle.fontColor || null) !== (existingStyle.fontColor || null) ||
      nextStyle.isBold !== existingStyle.isBold
    )
    const keyMoved = Boolean(prevKey && nextKey && prevKey !== nextKey && hasCustomStatusTextStyle(existingStyle))
    if (styleChanged || keyMoved) {
      await setStatusTextStyle(updatedRow, nextStyle, { previousKey: prevKey })
    }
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
      // const color = String(item?.color || opt?.color || '').trim()
      // const hex = item?.hex || opt?.hex || hexByLower.get(lower) || (token ? hexByToken.get(token) : '')
      // return {
      //   label: String(item?.label || val).trim(),
      //   value: val,
      //   ...(color ? { color } : {}),
      //   ...(hex ? { hex } : {})
      // }
      // Gene - Dec, 13, 2026: also preserve fontColor and isBold overrides on dropdown options
      const color = String(item?.color || opt?.color || '').trim()
      const hex = item?.hex || opt?.hex || hexByLower.get(lower) || (token ? hexByToken.get(token) : '')
      const textStyle = getStatusTextStyle(normType, val)
      const fontColor = textStyle.fontColor || item?.fontColor || opt?.fontColor || ''
      const isBold = typeof textStyle.isBold === 'boolean'
        ? textStyle.isBold
        : (typeof item?.isBold === 'boolean' ? item.isBold : null)
      return {
        label: String(item?.label || val).trim(),
        value: val,
        ...(color ? { color } : {}),
        ...(hex ? { hex } : {}),
        ...(fontColor ? { fontColor } : {}),
        ...(typeof isBold === 'boolean' ? { isBold } : {})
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
    getStatusTextStyle,
    getStatusFontColor,
    isStatusBold,
    hasCustomBackgroundColor,
    isStatusEnabled,
    isStatusDisabled,
    getDisabledTokens,
    getBadgeStyle,
    withCurrentOption,
    toggleEnabled,
    setStatusColor,
    setStatusTextStyle,
    createStatus,
    updateStatus
  }
})
