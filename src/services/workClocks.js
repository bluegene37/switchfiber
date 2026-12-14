import apiClient from './api.js'
import { normalizeWorkClockEntityType } from '../utils/workClocks.js'

function orderSegment(entityType) {
  const norm = normalizeWorkClockEntityType(entityType)
  if (norm === 'JOB_ORDER') return 'JobOrders'
  if (norm === 'SERVICE_ORDER') return 'ServiceOrders'
  throw new Error(`Unsupported WorkClock entityType: ${entityType}`)
}

export const WorkClockService = {
  getActive({ entityType, userId, entityId } = {}, config = {}) {
    const params = {}
    if (entityType) params.entityType = normalizeWorkClockEntityType(entityType)
    if (userId !== undefined && userId !== null && userId !== '') params.userId = userId
    if (entityId !== undefined && entityId !== null && entityId !== '') params.entityId = entityId
    return apiClient.get('/v2/WorkClocks/active', { params, ...config })
  },

  getHistory(
    {
      entityType,
      entityId,
      userId,
      status,
      fromUtc,
      toUtc,
      search,
      pageNumber = 1,
      pageSize = 200,
      fresh = true
    } = {},
    config = {}
  ) {
    const params = { pageNumber, pageSize }
    if (entityType) params.entityType = normalizeWorkClockEntityType(entityType)
    if (entityId !== undefined && entityId !== null && entityId !== '') params.entityId = entityId
    if (userId !== undefined && userId !== null && userId !== '') params.userId = userId
    if (status && status !== 'ALL') params.status = status
    if (fromUtc) params.fromUtc = fromUtc
    if (toUtc) params.toUtc = toUtc
    if (search) params.search = search
    if (fresh) params.fresh = true
    return apiClient.get('/v2/WorkClocks/history', { params, ...config })
  },

  getOrderClocks(entityType, entityId, { userId, includeCancelled = false } = {}, config = {}) {
    const seg = orderSegment(entityType)
    const params = {}
    if (userId !== undefined && userId !== null && userId !== '') params.userId = userId
    if (includeCancelled) params.includeCancelled = true
    return apiClient.get(`/v2/${seg}/${encodeURIComponent(String(entityId))}/clocks`, { params, ...config })
  },

  startOrderClock(entityType, entityId, payload = {}, config = {}) {
    const seg = orderSegment(entityType)
    return apiClient.post(`/v2/${seg}/${encodeURIComponent(String(entityId))}/clocks/start`, payload, config)
  },

  stopOrderClock(entityType, entityId, payload = {}, config = {}) {
    const seg = orderSegment(entityType)
    return apiClient.post(`/v2/${seg}/${encodeURIComponent(String(entityId))}/clocks/stop`, payload, config)
  },

  stopClockById(sessionId, payload = {}, config = {}) {
    return apiClient.post(`/v2/WorkClocks/${encodeURIComponent(String(sessionId))}/stop`, payload, config)
  },

  cancelClockById(sessionId, payload = {}, config = {}) {
    return apiClient.post(`/v2/WorkClocks/${encodeURIComponent(String(sessionId))}/cancel`, payload, config)
  }
}
