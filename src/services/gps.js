import apiClient, { buildV2AuditHeaders } from './api.js'
import { getSettingsToken } from './settings.js'

export const GPS_V2_PATH = '/v2/gps'

const buildGpsSettingsHeaders = () => {
  const headers = { ...buildV2AuditHeaders() }
  const token = getSettingsToken()
  if (token) {
    headers['X-Settings-Token'] = token
  }
  return headers
}

export const GpsService = {
  getLive(params = {}) {
    return apiClient.get(`${GPS_V2_PATH}/live`, {
      params,
      cancelOnNavigate: false
    })
  },

  getRoute(userId, params = {}) {
    return apiClient.get(`${GPS_V2_PATH}/routes/${encodeURIComponent(userId)}`, {
      params,
      cancelOnNavigate: false
    })
  },

  getSummary(params = {}) {
    return apiClient.get(`${GPS_V2_PATH}/summary`, {
      params,
      cancelOnNavigate: false
    })
  },

  getConfig() {
    return apiClient.get(`${GPS_V2_PATH}/config`, {
      cancelOnNavigate: false
    })
  },

  updateConfig(payload) {
    return apiClient.put(`${GPS_V2_PATH}/config`, payload, {
      headers: buildGpsSettingsHeaders(),
      skipAuthRedirect: true,
      cancelOnNavigate: false
    })
  }
}

export default GpsService
