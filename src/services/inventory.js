import apiClient, { buildV2AuditHeaders } from './api.js'

const BASE = '/v2/Inventory'

const v2WriteConfig = () => ({ headers: buildV2AuditHeaders({ source: 'ADMIN_PORTAL' }) })

export const TRACKING_MODE_OPTIONS = Object.freeze([
  { value: 'CONSUMABLE', label: 'Consumable', severity: 'info' },
  { value: 'SERIALIZED_CPE', label: 'Serialized ONT / Modem', severity: 'success' },
  { value: 'BORROWABLE_TOOL', label: 'Borrowable Tool / Asset', severity: 'warn' },
  { value: 'ADMIN_INFRA', label: 'Server / Headend Infra', severity: 'secondary' }
])

export const FIELD_SCOPE_OPTIONS = Object.freeze([
  { value: 'FTTH', label: 'FTTH Field' },
  { value: 'OSP', label: 'OSP Plant' },
  { value: 'BOTH', label: 'Both FTTH & OSP' },
  { value: 'ADMIN_ONLY', label: 'Admin / Warehouse Only' }
])

export const UNIT_OPTIONS = Object.freeze(['PCS', 'METER', 'DRUM', 'PACK', 'ROLL', 'BOX', 'SET'])

export const TRANSFER_TYPE_OPTIONS = Object.freeze([
  { value: 'ISSUE_TO_TEAM', label: 'Issue to Team Van', severity: 'info' },
  { value: 'SITE_OUT', label: 'Site / Project Out', severity: 'warn' },
  { value: 'RETURN_TO_WAREHOUSE', label: 'Return from Team Van', severity: 'success' }
])

export const TRANSFER_STATUS_META = Object.freeze({
  PENDING_RECEIPT: { label: 'Pending Tech Sign-Off', severity: 'warn' },
  RECEIVED: { label: 'Received', severity: 'success' },
  CANCELLED: { label: 'Cancelled', severity: 'danger' }
})

export function formatBaseAndStockQty(item) {
  if (!item) return '0'
  const base = Number(item.totalAvailableBase ?? item.qtyOnHandBase ?? 0)
  const consumeUnit = item.consumeUnit || 'PCS'
  const stockUnit = item.stockUnit || consumeUnit
  const factor = Number(item.conversionFactor || 1)
  if (factor > 1 && stockUnit !== consumeUnit) {
    const stockUnits = Number((base / factor).toFixed(2))
    return `${base.toLocaleString()} ${consumeUnit} (${stockUnits} ${stockUnit})`
  }
  return `${base.toLocaleString()} ${consumeUnit}`
}

export const InventoryV2Service = {
  getDashboard(fresh = false) {
    return apiClient.get(`${BASE}/dashboard`, { params: fresh ? { fresh: true } : {} })
  },

  // Categories
  getCategories(includeInactive = false) {
    return apiClient.get(`${BASE}/categories`, { params: { includeInactive, fresh: true } })
  },
  createCategory(payload) {
    return apiClient.post(`${BASE}/categories`, payload, v2WriteConfig())
  },
  updateCategory(id, payload) {
    return apiClient.put(`${BASE}/categories/${id}`, payload, v2WriteConfig())
  },

  // Suppliers
  getSuppliers(includeInactive = false) {
    return apiClient.get(`${BASE}/suppliers`, { params: { includeInactive, fresh: true } })
  },
  createSupplier(payload) {
    return apiClient.post(`${BASE}/suppliers`, payload, v2WriteConfig())
  },
  updateSupplier(id, payload) {
    return apiClient.put(`${BASE}/suppliers/${id}`, payload, v2WriteConfig())
  },

  // Locations & Kits
  getLocations() {
    return apiClient.get(`${BASE}/locations`, { params: { fresh: true } })
  },
  getKits(includeInactive = false) {
    return apiClient.get(`${BASE}/kits`, { params: { includeInactive, fresh: true } })
  },
  createKit(payload) {
    return apiClient.post(`${BASE}/kits`, payload, v2WriteConfig())
  },
  updateKit(id, payload) {
    return apiClient.put(`${BASE}/kits/${id}`, payload, v2WriteConfig())
  },

  // Items
  getItems(params = {}) {
    return apiClient.get(`${BASE}/items`, { params: { fresh: true, ...params } })
  },
  getItemDetail(id) {
    return apiClient.get(`${BASE}/items/${id}`, { params: { fresh: true } })
  },
  createItem(payload) {
    return apiClient.post(`${BASE}/items`, payload, v2WriteConfig())
  },
  updateItem(id, payload) {
    return apiClient.put(`${BASE}/items/${id}`, payload, v2WriteConfig())
  },

  // Warehouse Stock Operations
  stockIn(payload) {
    return apiClient.post(`${BASE}/stock-in`, payload, v2WriteConfig())
  },
  issueToTeam(payload) {
    return apiClient.post(`${BASE}/issue-to-team`, payload, v2WriteConfig())
  },
  returnToWarehouse(payload) {
    return apiClient.post(`${BASE}/return-to-warehouse`, payload, v2WriteConfig())
  },
  adjustStock(payload) {
    return apiClient.post(`${BASE}/adjust`, payload, v2WriteConfig())
  },
  submitCycleCount(payload) {
    return apiClient.post(`${BASE}/cycle-count`, payload, v2WriteConfig())
  },

  // Materials Transfer Forms (MTF)
  getTransfers(params = {}) {
    return apiClient.get(`${BASE}/transfers`, { params: { fresh: true, ...params } })
  },
  getTransferById(idOrUid) {
    return apiClient.get(`${BASE}/transfers/${encodeURIComponent(idOrUid)}`, { params: { fresh: true } })
  },
  createTransfer(payload) {
    return apiClient.post(`${BASE}/transfers`, payload, v2WriteConfig())
  },
  acknowledgeTransfer(idOrUid, payload) {
    return apiClient.post(`${BASE}/transfers/${encodeURIComponent(idOrUid)}/acknowledge`, payload, v2WriteConfig())
  },
  cancelTransfer(id, reason) {
    return apiClient.post(`${BASE}/transfers/${id}/cancel`, { reason }, v2WriteConfig())
  },

  // Serialized Units
  getSerializedUnits(params = {}) {
    return apiClient.get(`${BASE}/serialized`, { params: { fresh: true, ...params } })
  },
  lookupSerial(sn) {
    return apiClient.get(`${BASE}/serialized/lookup`, { params: { sn } })
  },
  registerSerials(payload) {
    return apiClient.post(`${BASE}/serialized/register`, payload, v2WriteConfig())
  },
  inspectPullout(unitId, payload) {
    return apiClient.post(`${BASE}/serialized/${unitId}/inspect-pullout`, payload, v2WriteConfig())
  },

  // Borrowed Tools
  getBorrowedLogs(params = {}) {
    return apiClient.get(`${BASE}/borrowed`, { params: { fresh: true, ...params } })
  },
  checkoutTool(payload) {
    return apiClient.post(`${BASE}/borrowed/checkout`, payload, v2WriteConfig())
  },
  returnTool(id, payload) {
    return apiClient.post(`${BASE}/borrowed/${id}/return`, payload, v2WriteConfig())
  },

  // Defective / RMA
  getDefectiveLogs(params = {}) {
    return apiClient.get(`${BASE}/defective`, { params: { fresh: true, ...params } })
  },
  createDefectiveLog(payload) {
    return apiClient.post(`${BASE}/defective`, payload, v2WriteConfig())
  },
  updateDefectiveDisposition(id, payload) {
    return apiClient.patch(`${BASE}/defective/${id}/disposition`, payload, v2WriteConfig())
  },

  // Order Materials
  getOrderMaterials(entityType, entityId) {
    return apiClient.get(`${BASE}/orders/${entityType}/${entityId}`, { params: { fresh: true } })
  },
  replaceOrderMaterials(entityType, entityId, payload) {
    return apiClient.put(`${BASE}/orders/${entityType}/${entityId}`, payload, v2WriteConfig())
  },
  lockOrderMaterials(entityType, entityId) {
    return apiClient.post(`${BASE}/orders/${entityType}/${entityId}/lock`, {}, v2WriteConfig())
  },
  unlockOrderMaterials(entityType, entityId) {
    return apiClient.post(`${BASE}/orders/${entityType}/${entityId}/unlock`, {}, v2WriteConfig())
  },
  reverseOrderMaterials(entityType, entityId, reason) {
    return apiClient.post(`${BASE}/orders/${entityType}/${entityId}/reverse`, { reason }, v2WriteConfig())
  },

  // Monitoring & Reports
  getStockSummary(params = {}) {
    return apiClient.get(`${BASE}/reports/stock-summary`, { params: { fresh: true, ...params } })
  },
  getMovements(params = {}) {
    return apiClient.get(`${BASE}/movements`, { params: { fresh: true, ...params } })
  },
  getTeamVarianceReport(params = {}) {
    return apiClient.get(`${BASE}/reports/team-variance`, { params: { fresh: true, ...params } })
  },
  getAnomalies() {
    return apiClient.get(`${BASE}/reports/anomalies`, { params: { fresh: true } })
  }
}

export default InventoryV2Service
