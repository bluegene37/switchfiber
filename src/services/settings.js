import apiClient, { buildV2AuditHeaders } from './api.js'

export const SETTINGS_V2_PATH = '/v2/settings'

let settingsToken = ''

export const getSettingsToken = () => settingsToken

export const setSettingsToken = (token) => {
  settingsToken = typeof token === 'string' ? token.trim() : ''
}

export const clearSettingsToken = () => {
  settingsToken = ''
}

const buildSettingsHeaders = () => {
  const headers = { ...buildV2AuditHeaders() }
  if (settingsToken) {
    headers['X-Settings-Token'] = settingsToken
  }
  return headers
}

export const SettingsService = {
  unlock(identifier, password) {
    return apiClient.post(
      `${SETTINGS_V2_PATH}/auth/unlock`,
      { identifier, password },
      {
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  },

  lock() {
    return apiClient.post(
      `${SETTINGS_V2_PATH}/auth/lock`,
      {},
      {
        headers: buildSettingsHeaders(),
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  },

  getCommunications() {
    return apiClient.get(`${SETTINGS_V2_PATH}/communications`, {
      headers: buildSettingsHeaders(),
      skipAuthRedirect: true,
      cancelOnNavigate: false
    })
  },

  updateCommunications(payload) {
    return apiClient.put(`${SETTINGS_V2_PATH}/communications`, payload, {
      headers: buildSettingsHeaders(),
      skipAuthRedirect: true,
      cancelOnNavigate: false
    })
  },

  testProvider(payload) {
    return apiClient.post(`${SETTINGS_V2_PATH}/communications/test`, payload, {
      headers: buildSettingsHeaders(),
      skipAuthRedirect: true,
      cancelOnNavigate: false,
      timeout: 60000
    })
  },

  sendTest(payload) {
    return apiClient.post(`${SETTINGS_V2_PATH}/communications/send-test`, payload, {
      headers: buildSettingsHeaders(),
      skipAuthRedirect: true,
      cancelOnNavigate: false,
      timeout: 60000
    })
  },

  importFromServer(overwriteExisting = false) {
    return apiClient.post(
      `${SETTINGS_V2_PATH}/communications/import-from-server`,
      { overwriteExisting: Boolean(overwriteExisting) },
      {
        headers: buildSettingsHeaders(),
        skipAuthRedirect: true,
        cancelOnNavigate: false
      }
    )
  }
}

export default SettingsService
