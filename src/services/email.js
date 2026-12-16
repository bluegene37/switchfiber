import apiClient, { buildV2AuditHeaders } from './api.js'

export const EMAIL_V2_PATH = '/v2/email'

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

const buildEmailHeaders = () => ({
  ...buildV2AuditHeaders(),
  ...readStoredActorFallbackHeaders()
})

export const EmailService = {
  getStatus() {
    return apiClient.get(`${EMAIL_V2_PATH}/status`, {
      cancelOnNavigate: false
    })
  },

  getLogs(params = {}) {
    return apiClient.get(`${EMAIL_V2_PATH}/logs`, {
      params,
      cancelOnNavigate: false
    })
  },

  sendEmail(payload) {
    return apiClient.post(`${EMAIL_V2_PATH}/send`, payload, {
      headers: buildEmailHeaders(),
      cancelOnNavigate: false
    })
  },

  sendContract(payload) {
    return apiClient.post(`${EMAIL_V2_PATH}/contract/send`, payload, {
      headers: buildEmailHeaders(),
      cancelOnNavigate: false
    })
  }
}

export default EmailService
