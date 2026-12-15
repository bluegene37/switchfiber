import apiClient, { buildV2AuditHeaders } from './api.js'
// Gene - Dec, 13, 2026: parse /v2/JobOrders paged responses
import { parseV2PagedResponse } from '../utils/v2ReadApi.js'

// export const JobOrderService = {
//   getJobOrders() {
//     return apiClient.get('/JobOrders')
//   },
//   /**
//    * Query job orders filtered by status and/or date window
//    * @param {{ status?: string, dateFrom?: string, dateTo?: string, fromDate?: string, toDate?: string }} [params]
//    */
//   getJobOrdersByStatusDate(params) {
//     return apiClient.get('/JobOrders/status-date', { params })
//   },
//   getJobOrderById(id) {
//     return apiClient.get(`/JobOrders/${id}`)
//   },
//   /**
//    * @param {import('../models/types').CreateJobOrderRequest} data 
//    */
//   createJobOrder(data) {
//     return apiClient.post('/JobOrders', data)
//   },
//   /**
//    * @param {string|number} id 
//    * @param {import('../models/types').UpdateJobOrderRequest} data 
//    */
//   updateJobOrder(id, data) {
//     return apiClient.put(`/JobOrders/${id}`, data)
//   },
//   deleteJobOrder(id) {
//     return apiClient.delete(`/JobOrders/${id}`)
//   }
// }
// Gene - Nov 5, 2026: Added getJobOrderImage(id) to fetch Job Order photos from GET /api/JobOrders/{id}/GetJobOrderImage
export const JobOrderService = {
  getJobOrders() {
    return apiClient.get('/JobOrders')
  },
  /**
   * Query job orders filtered by status and/or date window
   * @param {{ status?: string, dateFrom?: string, dateTo?: string, fromDate?: string, toDate?: string }} [params]
   */
  getJobOrdersByStatusDate(params) {
    return apiClient.get('/JobOrders/status-date', { params })
  },
  // Gene - Dec, 13, 2026: query paged Job Orders from /v2/JobOrders (used for Subscriber -> JO lookup)
  async getJobOrdersPaged(params = {}, config = {}) {
    const res = await apiClient.get('/v2/JobOrders', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
    return parseV2PagedResponse(res)
  },
  getJobOrderSummary(params = {}, config = {}) {
    return apiClient.get('/v2/JobOrders/summary', {
      ...config,
      params: params && Object.keys(params).length ? params : undefined
    })
  },
  getJobOrderById(id) {
    return apiClient.get(`/JobOrders/${id}`)
  },
  // Gene - Nov, 16, 2026: Added getJobOrderByApplicationId to resolve linked Job Order via GET /api/JobOrders/applicationid/{applicationId}
  getJobOrderByApplicationId(applicationId, config = {}) {
    return apiClient.get(`/JobOrders/applicationid/${encodeURIComponent(String(applicationId).trim())}`, config)
  },
  /**
   * Fetch binary / base64 image files for a Job Order
   * @param {string|number} id
   */
  getJobOrderImage(id) {
    return apiClient.get(`/JobOrders/${id}/GetJobOrderImage`)
  },
  /**
   * @param {import('../models/types').CreateJobOrderRequest} data 
   */
  createJobOrder(data) {
    return apiClient.post('/JobOrders', data)
  },
  /**
   * @param {string|number} id 
   * @param {import('../models/types').UpdateJobOrderRequest|FormData} data 
   */
  /*
  updateJobOrder(id, data) {
    return apiClient.put(`/JobOrders/${id}`, data)
  },
  */
  /*
  // Gene - Nov 5, 2026: Pass multipart/form-data header when updating Job Order with FormData payload to prevent 415 error
  updateJobOrder(id, data, config = {}) {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      return apiClient.put(`/JobOrders/${id}`, data, {
        ...config,
        headers: {
          'Content-Type': 'multipart/form-data',
          ...(config && config.headers)
        }
      })
    }
    return apiClient.put(`/JobOrders/${id}`, data, config)
  },
  */
  // Gene - Nov 6, 2026: Strip manual Content-Type header on FormData updateJobOrder payload so browser XHR sets the dynamic boundary delimiter (preventing 400 Missing content-type boundary error)
  updateJobOrder(id, data, config = {}) {
    if (typeof FormData !== 'undefined' && data instanceof FormData) {
      const cleanHeaders = { ...(config && config.headers) }
      delete cleanHeaders['Content-Type']
      delete cleanHeaders['content-type']
      return apiClient.put(`/JobOrders/${id}`, data, {
        ...config,
        headers: cleanHeaders
      })
    }
    return apiClient.put(`/JobOrders/${id}`, data, config)
  },
  deleteJobOrder(id) {
    return apiClient.delete(`/JobOrders/${id}`)
  },
  // Gene - Dec, 15, 2026: SwitchReadApi v2 subscriber sync and Subscription Agreement contract PDF / email helpers
  syncJobOrderSubscriber(id, config = {}) {
    const cleanHeaders = {
      ...buildV2AuditHeaders(),
      ...(config && config.headers)
    }
    return apiClient.post(
      `/v2/JobOrders/${encodeURIComponent(String(id).trim())}/sync-subscriber`,
      {},
      { ...config, headers: cleanHeaders }
    )
  },
  sendJobOrderContract(id, { force = false } = {}, config = {}) {
    const cleanHeaders = {
      ...buildV2AuditHeaders(),
      ...(config && config.headers)
    }
    return apiClient.post(
      `/v2/JobOrders/${encodeURIComponent(String(id).trim())}/contract/send`,
      {},
      {
        ...config,
        params: {
          ...(config && config.params),
          force: Boolean(force)
        },
        headers: cleanHeaders
      }
    )
  },
  getJobOrderContractPdfBlob(id, { download = false } = {}, config = {}) {
    return apiClient.get(
      `/v2/JobOrders/${encodeURIComponent(String(id).trim())}/contract/pdf`,
      {
        ...config,
        responseType: 'blob',
        params: {
          ...(config && config.params),
          download: Boolean(download)
        }
      }
    )
  }
}
