// Gene - Dec, 13, 2026: use explicit .js import for Node ESM tests and enable /Barangays lookup
import apiClient from './api.js'

/**
 * BarangayService
 * Provides /api/Barangays lookup for City/Town -> Barangay location filtering.
 */
export const BarangayService = {
  getBarangays(config = {}) {
    // return apiClient.get('/Barangays')
    return apiClient.get('/Barangays', config)
  },
  getBarangayById(id) {
    // return apiClient.get(`/Barangays/${id}`)
  },
  /**
   * @param {import('../models/types').CreateBarangayRequest} data
   */
  createBarangay(data) {
    // return apiClient.post('/Barangays', data)
  },
  /**
   * @param {string|number} id
   * @param {import('../models/types').UpdateBarangayRequest} data
   */
  updateBarangay(id, data) {
    // return apiClient.put(`/Barangays/${id}`, data)
  },
  deleteBarangay(id) {
    // return apiClient.delete(`/Barangays/${id}`)
  }
}

