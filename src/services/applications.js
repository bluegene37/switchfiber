// import apiClient from './api'
// Gene - Oct 23, 2026: Use explicit .js extension for Node ESM test runner compatibility
import apiClient from './api.js'
// Gene - Dec, 13, 2026: parse /v2/Applications paged responses
import { parseV2PagedResponse } from '../utils/v2ReadApi.js'

/*
export const ApplicationService = {
  getApplications() {
    return apiClient.get('/Applications')
  },
  getApplicationById(id) {
    return apiClient.get(`/Applications/${id}`)
  },
  filterApplications(params) {
    return apiClient.get('/Applications/filter', { params })
  },
  createApplication(data) {
    return apiClient.post('/Applications', data)
  },
  updateApplication(id, data) {
    return apiClient.put(`/Applications/${id}`, data)
  },
  deleteApplication(id) {
    return apiClient.delete(`/Applications/${id}`)
  }
}
*/
// Gene - Oct 23, 2026: Added getApplicationImages(id) to fetch image files via GET /api/Applications/{id}/GetApplicationImages
export const ApplicationService = {
  getApplications() {
    return apiClient.get('/Applications')
  },
  getApplicationById(id) {
    return apiClient.get(`/Applications/${id}`)
  },
  // Gene - Dec, 13, 2026: add v2 single-record and paged Application helpers for Job Order -> Application lookup
  getApplicationByIdV2(id, config = {}) {
    const cleanId = encodeURIComponent(String(id ?? '').trim())
    return apiClient.get(`/v2/Applications/${cleanId}`, config)
  },
  async getApplicationsPaged(params = {}, config = {}) {
    const res = await apiClient.get('/v2/Applications', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
    return parseV2PagedResponse(res)
  },
  getApplicationImages(id) {
    return apiClient.get(`/Applications/${id}/GetApplicationImages`)
  },
  filterApplications(params) {
    return apiClient.get('/Applications/filter', { params })
  },
  /**
   * @param {import('../models/types').CreateApplicationRequest} data 
   */
  createApplication(data) {
    return apiClient.post('/Applications', data)
  },
  /**
   * @param {string|number} id 
   * @param {import('../models/types').UpdateApplicationRequest} data 
   */
  updateApplication(id, data) {
    return apiClient.put(`/Applications/${id}`, data)
  },
  deleteApplication(id) {
    return apiClient.delete(`/Applications/${id}`)
  }
}
