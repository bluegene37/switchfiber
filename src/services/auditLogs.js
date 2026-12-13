// Gene - Dec, 13, 2026: REST API client for /api/v2/AuditLogs (record history, timelines, global explorer, summary, health)
import apiClient from './api.js'
import { formatLocalYmd } from '../utils/formatters.js'

export const AUDIT_LOGS_V2_PATH = '/v2/AuditLogs'

/** Clean and normalize query parameters for /api/v2/AuditLogs endpoints. */
export function buildAuditQueryParams(params = {}) {
  const out = {}
  if (!params || typeof params !== 'object') return out

  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return

    if (key === 'entities') {
      const list = (Array.isArray(value) ? value : String(value).split(','))
        .map(v => String(v ?? '').trim())
        .filter(Boolean)
      if (list.length > 0) {
        out.entities = [...new Set(list)].slice(0, 20).join(',')
      }
      return
    }

    if (key === 'fromDate' || key === 'toDate') {
      if (value instanceof Date) {
        if (!isNaN(value.getTime())) out[key] = formatLocalYmd(value)
      } else {
        const str = String(value).trim()
        if (str) out[key] = str
      }
      return
    }

    if (key === 'pageSize') {
      const n = Number(value)
      if (Number.isFinite(n) && n > 0) {
        out.pageSize = Math.max(1, Math.min(500, Math.round(n)))
      }
      return
    }

    if (key === 'fresh') {
      if (value === true || value === 'true') out.fresh = 'true'
      return
    }

    if (typeof value === 'boolean') {
      out[key] = value ? 'true' : 'false'
      return
    }

    const strVal = typeof value === 'string' ? value.trim() : value
    if (strVal !== '') out[key] = strVal
  })

  return out
}

/** GET /api/v2/AuditLogs/{entity}/{recordId} */
export function getRecordAuditHistory(entity, recordId, params = {}, config = {}) {
  const safeEntity = encodeURIComponent(String(entity ?? '').trim())
  const safeId = encodeURIComponent(String(recordId ?? '').trim())
  return apiClient.get(`${AUDIT_LOGS_V2_PATH}/${safeEntity}/${safeId}`, {
    ...config,
    params: buildAuditQueryParams(params)
  })
}

/** GET /api/v2/AuditLogs/timeline/{recordKey} */
export function getAuditTimeline(recordKey, params = {}, config = {}) {
  const safeKey = encodeURIComponent(String(recordKey ?? '').trim())
  return apiClient.get(`${AUDIT_LOGS_V2_PATH}/timeline/${safeKey}`, {
    ...config,
    params: buildAuditQueryParams(params)
  })
}

/** GET /api/v2/AuditLogs */
export function getAuditLogs(params = {}, config = {}) {
  return apiClient.get(AUDIT_LOGS_V2_PATH, {
    ...config,
    params: buildAuditQueryParams(params)
  })
}

/** GET /api/v2/AuditLogs/summary */
export function getAuditSummary(params = {}, config = {}) {
  return apiClient.get(`${AUDIT_LOGS_V2_PATH}/summary`, {
    ...config,
    params: buildAuditQueryParams(params)
  })
}

/** GET /api/v2/AuditLogs/entities */
export function getAuditEntities(config = {}) {
  return apiClient.get(`${AUDIT_LOGS_V2_PATH}/entities`, config)
}

/** GET /api/v2/AuditLogs/health */
export function getAuditHealth(config = {}) {
  return apiClient.get(`${AUDIT_LOGS_V2_PATH}/health`, config)
}

export const AuditLogService = {
  getRecordAuditHistory,
  getAuditTimeline,
  getAuditLogs,
  getAuditSummary,
  getAuditEntities,
  getAuditHealth
}

export default AuditLogService
