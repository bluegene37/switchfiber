// Gene - Dec, 13, 2026: bounded window scan for v2 endpoints without server-side city/barangay filtering
import {
  clampV2PageSize,
  isV2SupportedClientFilterField,
  parseV2PagedResponse
} from './v2ReadApi.js'

export const V2_RESIDUAL_SCAN_MAX_PAGES = 6
export const V2_RESIDUAL_SCAN_PAGE_SIZE = 500
const DEFAULT_BATCH_SIZE = 3

/**
 * Return active `[field, value]` pairs from `clientFilters` that are not sent
 * upstream by `buildV2ListParams`.
 */
export const getResidualV2ClientFilters = (endpoint, clientFilters = {}) => {
  if (!clientFilters || typeof clientFilters !== 'object') return []
  return Object.entries(clientFilters).filter(([field, value]) => {
    if (value === undefined || value === null || String(value).trim() === '') return false
    return !isV2SupportedClientFilterField(endpoint, field)
  })
}

const isAbortError = (err, signal) =>
  Boolean(signal?.aborted || err?.isCanceled || err?.name === 'CanceledError' || err?.name === 'AbortError')

/**
 * Fetch up to `maxPages` x `pageSize` rows from a `/v2` endpoint so residual
 * client filters (like City/Town -> Barangay on JO/SO/Payments/Invoice/Discounts)
 * operate across the active date window rather than a single 50-row page.
 */
export const fetchV2WindowForResidualFilters = async ({
  path,
  baseParams = {},
  listFn,
  signal,
  maxPages = V2_RESIDUAL_SCAN_MAX_PAGES,
  pageSize = V2_RESIDUAL_SCAN_PAGE_SIZE,
  batchSize = DEFAULT_BATCH_SIZE
} = {}) => {
  if (!path || typeof listFn !== 'function') {
    return { items: [], serverTotalCount: 0, scannedCount: 0, isTruncated: false }
  }

  const safeSize = clampV2PageSize(pageSize, V2_RESIDUAL_SCAN_PAGE_SIZE)
  const safeMaxPages = Math.max(1, Math.floor(Number(maxPages) || V2_RESIDUAL_SCAN_MAX_PAGES))
  const safeBatchSize = Math.max(1, Math.floor(Number(batchSize) || DEFAULT_BATCH_SIZE))
  const reqConfig = signal ? { signal } : {}

  const firstRaw = await listFn(
    path,
    { ...baseParams, pageNumber: 1, pageSize: safeSize },
    reqConfig
  )
  if (signal?.aborted) {
    return { items: [], serverTotalCount: 0, scannedCount: 0, isTruncated: false }
  }

  const first = parseV2PagedResponse(firstRaw)
  const allItems = [...first.items]

  const pagesToFetch = Math.min(first.totalPages || 1, safeMaxPages)
  if (first.totalPages > 1 && first.totalCount > first.items.length && pagesToFetch > 1) {
    const remainingPages = []
    for (let p = 2; p <= pagesToFetch; p++) {
      remainingPages.push(p)
    }

    for (let i = 0; i < remainingPages.length; i += safeBatchSize) {
      if (signal?.aborted) break
      const batch = remainingPages.slice(i, i + safeBatchSize)
      const results = await Promise.all(
        batch.map(pageNumber =>
          listFn(path, { ...baseParams, pageNumber, pageSize: safeSize }, reqConfig)
        )
      )
      if (signal?.aborted) break
      for (const pageRes of results) {
        const parsed = parseV2PagedResponse(pageRes)
        if (parsed.items.length) {
          allItems.push(...parsed.items)
        }
      }
    }
  }

  if (signal?.aborted) {
    return { items: [], serverTotalCount: 0, scannedCount: 0, isTruncated: false }
  }

  const deduped = []
  const seenIds = new Set()
  for (const item of allItems) {
    if (!item || typeof item !== 'object') continue
    const rawId = item.id ?? item.Id
    const hasId = rawId !== null && rawId !== undefined && String(rawId).trim() !== ''
    if (hasId) {
      const idKey = String(rawId).trim()
      if (seenIds.has(idKey)) continue
      seenIds.add(idKey)
    }
    deduped.push(item)
  }

  const serverTotalCount = Number(first.totalCount) || deduped.length
  return {
    items: deduped,
    serverTotalCount,
    scannedCount: deduped.length,
    isTruncated: serverTotalCount > deduped.length && first.totalPages > safeMaxPages
  }
}

export { isAbortError }
