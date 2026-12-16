import apiClient, { buildV2AuditHeaders } from './api.js'

export const SMS_V2_PATH = '/v2/sms'

const readStoredActorFallbackHeaders = () => {
  try {
    const raw =
      (typeof localStorage !== 'undefined' ? localStorage.getItem('user') : null) ||
      (typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null)
    if (!raw || raw === 'null' || raw === 'undefined') return {}
    const user = JSON.parse(raw)
    if (!user || typeof user !== 'object') return {}
    const actorId = String(user.username || user.id || '').trim()
    return actorId ? { 'X-Actor-Id': actorId } : {}
  } catch {
    return {}
  }
}

const buildSmsHeaders = () => ({
  ...buildV2AuditHeaders(),
  ...readStoredActorFallbackHeaders()
})

export const SmsService = {
  getStatus() {
    return apiClient.get(`${SMS_V2_PATH}/status`, {
      cancelOnNavigate: false
    })
  },

  getBalance() {
    return apiClient.get(`${SMS_V2_PATH}/balance`, {
      cancelOnNavigate: false
    })
  },

  getTemplates(params = {}) {
    return apiClient.get(`${SMS_V2_PATH}/templates`, {
      params,
      cancelOnNavigate: false
    })
  },

  createTemplate(payload) {
    return apiClient.post(`${SMS_V2_PATH}/templates`, payload, {
      headers: buildSmsHeaders()
    })
  },

  updateTemplate(id, payload) {
    return apiClient.put(`${SMS_V2_PATH}/templates/${encodeURIComponent(id)}`, payload, {
      headers: buildSmsHeaders()
    })
  },

  deleteTemplate(id) {
    return apiClient.delete(`${SMS_V2_PATH}/templates/${encodeURIComponent(id)}`, {
      headers: buildSmsHeaders()
    })
  },

  getLogs(params = {}) {
    return apiClient.get(`${SMS_V2_PATH}/logs`, {
      params,
      cancelOnNavigate: false
    })
  },

  sendSms(payload) {
    return apiClient.post(`${SMS_V2_PATH}/send`, payload, {
      headers: buildSmsHeaders()
    })
  }
}

export default SmsService
