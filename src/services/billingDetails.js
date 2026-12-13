// import apiClient from './api'
// Gene - Dec, 13, 2026: use explicit .js import for Node ESM compatibility and add v2 paged, summary, and detail helpers
import apiClient from './api.js'

export const BillingDetailService = {
  getBillingDetails() {
    return apiClient.get('/BillingDetails')
  },
  getBillingDetailById(id) {
    return apiClient.get(`/BillingDetails/${id}`)
  },
  /** Read server-paged subscribers from /v2/BillingDetails. */
  getBillingDetailsPaged(params = {}, config = {}) {
    return apiClient.get('/v2/BillingDetails', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
  },
  /** Read aggregate subscriber counts, total balance, and breakdowns from /v2/BillingDetails/summary. */
  getBillingDetailsSummary(params = {}, config = {}) {
    return apiClient.get('/v2/BillingDetails/summary', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
  },
  /** Fetch a single subscriber by id from /v2/BillingDetails/{id}. */
  getBillingDetailByIdV2(id, params = {}, config = {}) {
    const cleanId = encodeURIComponent(String(id ?? '').trim())
    return apiClient.get(`/v2/BillingDetails/${cleanId}`, {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
  },
  /**
   * @param {import('../models/types').CreateBillingDetailsRequest} data 
   */
  createBillingDetail(data) {
    return apiClient.post('/BillingDetails', data)
  },
  /**
   * @param {string|number} id 
   * @param {import('../models/types').UpdateBillingDetailsRequest} data 
   */
  updateBillingDetail(id, data) {
    return apiClient.put(`/BillingDetails/${id}`, data)
  },
  deleteBillingDetail(id) {
    return apiClient.delete(`/BillingDetails/${id}`)
  },
  generateBilling(payload = {}, config = {}) {
    return apiClient.post('/BillingDetails/generate-billing', payload, config)
  }
}
