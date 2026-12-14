// Gene - Dec, 14, 2026: REST API client for /api/v2/WorkClocks and per-order clock summaries
import apiClient from './api.js'
import { formatDateParam } from '../utils/formatters.js'
import {
  normalizeWorkClockEntityType,
  normalizeWorkClockHistoryResponse,
  normalizeWorkClockOrderSummary,
  normalizeWorkClockSession
} from '../utils/workClocks.js'

export const WORK_CLOCKS_V2_PATH = '/v2/WorkClocks'

const toPositiveInt = (value) => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.trunc(num)
}

export function buildWorkClockActiveParams(params = {}) {
  const out = {}
  if (!params || typeof params !== 'object') return out

  const entityType = normalizeWorkClockEntityType(params.entityType)
  if (entityType) out.entityType = entityType

  const entityId = toPositiveInt(params.entityId)
  if (entityId !== null) out.entityId = entityId

  const userId = toPositiveInt(params.userId)
  if (userId !== null) out.userId = userId

  return out
}

export function buildWorkClockHistoryParams(params = {}) {
  const out = {}
  if (!params || typeof params !== 'object') return out

  const entityType = normalizeWorkClockEntityType(params.entityType)
  if (entityType) out.entityType = entityType

  const entityId = toPositiveInt(params.entityId)
  if (entityId !== null) out.entityId = entityId

  const userId = toPositiveInt(params.userId)
  if (userId !== null) out.userId = userId

  if (params.status !== null && params.status !== undefined) {
    const status = String(params.status).trim().toUpperCase()
    if (status) out.status = status === 'CANCELED' ? 'CANCELLED' : status
  }

  const fromUtc = params.fromUtc ? String(params.fromUtc).trim() : formatDateParam(params.fromDate, false)
  if (fromUtc) out.fromUtc = fromUtc

  const toUtc = params.toUtc ? String(params.toUtc).trim() : formatDateParam(params.toDate, true)
  if (toUtc) out.toUtc = toUtc

  if (params.search !== null && params.search !== undefined) {
    const search = String(params.search).trim()
    if (search) out.search = search
  }

  const pageNumber = toPositiveInt(params.pageNumber ?? params.page)
  if (pageNumber !== null) out.pageNumber = pageNumber

  const rawSize = toPositiveInt(params.pageSize)
  if (rawSize !== null) {
    out.pageSize = Math.max(1, Math.min(500, rawSize))
  }

  return out
}

/** GET /api/v2/WorkClocks/active */
export async function getActiveWorkClocks(params = {}, config = {}) {
  const res = await apiClient.get(`${WORK_CLOCKS_V2_PATH}/active`, {
    ...config,
    params: buildWorkClockActiveParams(params)
  })
  const payload = res && typeof res === 'object' ? res : {}
  const rawItems = Array.isArray(payload.items) ? payload.items : (Array.isArray(res) ? res : [])
  const items = rawItems.map(normalizeWorkClockSession)
  const activeCount = Number.isFinite(Number(payload.activeCount)) ? Number(payload.activeCount) : items.length
  return { activeCount, items }
}

/** GET /api/v2/WorkClocks/history */
export async function getWorkClockHistory(params = {}, config = {}) {
  const res = await apiClient.get(`${WORK_CLOCKS_V2_PATH}/history`, {
    ...config,
    params: buildWorkClockHistoryParams(params)
  })
  return normalizeWorkClockHistoryResponse(res)
}

/** GET /api/v2/WorkClocks/{id} */
export async function getWorkClockById(id, config = {}) {
  const cleanId = encodeURIComponent(String(id ?? '').trim())
  if (!cleanId) throw new Error('Work clock ID is required.')
  const res = await apiClient.get(`${WORK_CLOCKS_V2_PATH}/${cleanId}`, config)
  return normalizeWorkClockSession(res)
}

/** GET /api/v2/JobOrders/{id}/clocks or /api/v2/ServiceOrders/{id}/clocks */
export async function getOrderWorkClocks(entityType, entityId, params = {}, config = {}) {
  const resolvedType = normalizeWorkClockEntityType(entityType)
  if (!resolvedType) {
    throw new Error(`Unsupported work clock entity type: ${entityType}`)
  }
  const cleanId = String(entityId ?? '').trim()
  if (!cleanId) {
    throw new Error('Order ID is required to fetch work clocks.')
  }

  const basePath = resolvedType === 'JOB_ORDER'
    ? `/v2/JobOrders/${encodeURIComponent(cleanId)}/clocks`
    : `/v2/ServiceOrders/${encodeURIComponent(cleanId)}/clocks`

  const query = {
    includeCancelled: params.includeCancelled !== false
  }
  const userId = toPositiveInt(params.userId)
  if (userId !== null) query.userId = userId

  const res = await apiClient.get(basePath, {
    ...config,
    params: query
  })
  return normalizeWorkClockOrderSummary(res)
}

export const WorkClockService = {
  getActiveWorkClocks,
  getWorkClockHistory,
  getWorkClockById,
  getOrderWorkClocks
}

export default WorkClockService
