import apiClient, { buildV2AuditHeaders } from './api.js'
import { getSettingsToken } from './settings.js'

export const SERVICES_V2_PATH = '/v2/services'

const buildServiceControlHeaders = () => {
  const headers = { ...buildV2AuditHeaders() }
  const token = getSettingsToken()
  if (token) {
    headers['X-Settings-Token'] = token
  }
  return headers
}

export const ManagedServicesService = {
  getOverview(params = {}) {
    return apiClient.get(`${SERVICES_V2_PATH}`, {
      params,
      cancelOnNavigate: false
    })
  },

  toggleService(serviceKey, isEnabled) {
    return apiClient.put(
      `${SERVICES_V2_PATH}/${encodeURIComponent(serviceKey)}/toggle`,
      { isEnabled: Boolean(isEnabled) },
      {
        headers: buildServiceControlHeaders(),
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  },

  runAction(serviceKey, action) {
    return apiClient.post(
      `${SERVICES_V2_PATH}/${encodeURIComponent(serviceKey)}/action`,
      { action },
      {
        headers: buildServiceControlHeaders(),
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  },

  updateConfig(serviceKey, payload) {
    return apiClient.put(
      `${SERVICES_V2_PATH}/${encodeURIComponent(serviceKey)}/config`,
      payload,
      {
        headers: buildServiceControlHeaders(),
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  }
}

export default ManagedServicesService
