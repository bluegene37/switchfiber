// import apiClient from './api'
// Gene - Dec, 13, 2026: use explicit .js import for Node ESM compatibility and add v2 paged, summary, and single-record helpers
import apiClient from './api.js'

export const RadiusUserService = {
  getRadiusUsers() {
    return apiClient.get('/RadiusUser')
  },
  getRadiusUserByKey(key) {
    return apiClient.get(`/RadiusUser/${key}`)
  },
  /** Read server-paged joined RadiusUser rows from /v2 with secrets omitted by default. */
  getRadiusUsersPaged(params = {}, config = {}) {
    return apiClient.get('/v2/RadiusUser', {
      ...config,
      params: { includeSecrets: false, ...(params || {}) }
    })
  },
  /** Read aggregate counts and breakdowns from /v2/RadiusUser/summary. */
  getRadiusUserSummary(params = {}, config = {}) {
    return apiClient.get('/v2/RadiusUser/summary', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
  },
  /** Look up a single RadiusUser record on demand from /v2/RadiusUser/{key} (includes credentials unless includeSecrets is false). */
  getRadiusUserByKeyV2(key, options = {}, config = {}) {
    const cleanKey = encodeURIComponent(String(key ?? '').trim())
    const params = {}
    if (options?.includeSecrets === false) {
      params.includeSecrets = false
    }
    if (options?.fresh === true) {
      params.fresh = true
    }
    return apiClient.get(`/v2/RadiusUser/${cleanKey}`, {
      ...config,
      params: Object.keys(params).length ? params : undefined
    })
  },
  updateRadiusUser(key, data) {
    return apiClient.patch(`/RadiusUser/${key}`, data)
  },
  deleteRadiusUser(key) {
    return apiClient.delete(`/RadiusUser/${key}`)
  },
  connectRadiusUser(key) {
    return apiClient.post(`/RadiusUser/${key}/connect`)
  },
  disconnectRadiusUser(key) {
    return apiClient.post(`/RadiusUser/${key}/disconnect`)
  }
}
