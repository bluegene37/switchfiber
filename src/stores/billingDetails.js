// import { defineStore } from 'pinia'
// import { ref } from 'vue'
// import { BillingDetailService } from '../services/billingDetails'
//
// export const useBillingDetailStore = defineStore('billingDetails', () => {
//   const billingDetails = ref([])
//   const isLoading = ref(false)
//   const error = ref(null)
//
//   const fetchBillingDetails = async () => {
//     isLoading.value = true
//     error.value = null
//     try {
//       const response = await BillingDetailService.getBillingDetails()
//       billingDetails.value = response || []
//     } catch (err) {
//       error.value = err.message || 'Failed to fetch billing details'
//     } finally {
//       isLoading.value = false
//     }
//   }
//
//   return { billingDetails, isLoading, error, fetchBillingDetails }
// })
// Gene - Dec, 13, 2026: add paged and summary v2 loaders to billingDetails store while preserving fetchBillingDetails
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { BillingDetailService } from '../services/billingDetails.js'
import { parseV2PagedResponse } from '../utils/v2ReadApi.js'

export const useBillingDetailStore = defineStore('billingDetails', () => {
  const billingDetails = ref([])
  const summary = ref(null)
  const totalCount = ref(0)
  const isLoading = ref(false)
  const isLoadingSummary = ref(false)
  const error = ref(null)

  const fetchBillingSummary = async ({ fresh = false } = {}) => {
    isLoadingSummary.value = true
    try {
      const res = await BillingDetailService.getBillingDetailsSummary(fresh ? { fresh: true } : {})
      summary.value = res || null
      if (Number.isFinite(Number(res?.totalSubscribers))) {
        totalCount.value = Number(res.totalSubscribers)
      }
      return summary.value
    } catch (err) {
      error.value = err.message || 'Failed to fetch billing summary'
      return null
    } finally {
      isLoadingSummary.value = false
    }
  }

  const fetchBillingDetailsPaged = async (params = {}, config = {}) => {
    isLoading.value = true
    error.value = null
    try {
      const response = await BillingDetailService.getBillingDetailsPaged(params, config)
      const parsed = parseV2PagedResponse(response)
      billingDetails.value = parsed.items
      totalCount.value = parsed.totalCount
      return parsed
    } catch (err) {
      error.value = err.message || 'Failed to fetch billing details'
      return parseV2PagedResponse(null)
    } finally {
      isLoading.value = false
    }
  }

  const fetchBillingDetails = async (params = {}, config = {}) => {
    if (params && (params.pageNumber || params.pageSize || params.search || params.status || params.billingStatus)) {
      const parsed = await fetchBillingDetailsPaged(params, config)
      return parsed.items
    }
    isLoading.value = true
    error.value = null
    try {
      const response = await BillingDetailService.getBillingDetails()
      billingDetails.value = response || []
      totalCount.value = Array.isArray(billingDetails.value) ? billingDetails.value.length : 0
      return billingDetails.value
    } catch (err) {
      error.value = err.message || 'Failed to fetch billing details'
      return []
    } finally {
      isLoading.value = false
    }
  }

  return {
    billingDetails,
    summary,
    totalCount,
    isLoading,
    isLoadingSummary,
    error,
    fetchBillingDetails,
    fetchBillingDetailsPaged,
    fetchBillingSummary
  }
})
