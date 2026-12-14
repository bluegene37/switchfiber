// Gene - Dec, 12, 2026: central config, query builder, and response parser for read-only /api/v2 endpoints
import { formatLocalYmd } from './formatters.js'

const MAX_V2_PAGE_SIZE = 500
const DEFAULT_V2_PAGE_SIZE = 50

const normalizeEndpointToken = (endpoint) =>
  String(endpoint || '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^api\/v2\//i, '')
    .replace(/^v2\//i, '')
    .replace(/^api\//i, '')
    .replace(/[-_]/g, '')
    .toLowerCase()

const normalizeStatusKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')

const normalizePascalInprogress = (value) => {
  const trimmed = String(value || '').trim()
  if (!trimmed) return ''
  return normalizeStatusKey(trimmed) === 'inprogress' ? 'Inprogress' : trimmed
}

const normalizeLowerInprogress = (value) => {
  const trimmed = String(value || '').trim()
  if (!trimmed) return ''
  return normalizeStatusKey(trimmed) === 'inprogress' ? 'inprogress' : trimmed
}

export const V2_READ_ENDPOINTS = Object.freeze({
  serviceorders: Object.freeze({
    key: 'ServiceOrders',
    path: '/v2/ServiceOrders',
    supportsDateRange: true,
    statusParam: 'visitStatus',
    alternateStatusParams: Object.freeze({
      supportstatus: 'supportStatus',
      visitstatus: 'visitStatus'
    }),
    normalizeStatus: normalizeLowerInprogress,
    // supportedFilters: Object.freeze(['accountNumber', 'supportStatus', 'visitStatus', 'assignedEmail']),
    // Gene - Dec, 13, 2026: support assignedTeamId and assignedUserId on /api/v2/ServiceOrders
    supportedFilters: Object.freeze(['accountNumber', 'supportStatus', 'visitStatus', 'assignedEmail', 'assignedTeamId', 'assignedUserId', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'createdDate', 'accountNumber', 'fullName', 'supportStatus', 'visitStatus', 'modifiedDate']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  payments: Object.freeze({
    key: 'Payments',
    path: '/v2/Payments',
    supportsDateRange: true,
    statusParam: 'status',
    supportedFilters: Object.freeze(['accountNo', 'status', 'paymentMethod', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'transactionID', 'accountNo', 'fullName', 'receivedPayment', 'dateProcessed', 'paymentDate', 'status', 'paymentMethod']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  invoice: Object.freeze({
    key: 'Invoice',
    path: '/v2/Invoice',
    supportsDateRange: true,
    statusParam: 'invoiceStatus',
    alternateStatusParams: Object.freeze({
      invoicestatus: 'invoiceStatus'
    }),
    supportedFilters: Object.freeze(['accountNo', 'invoiceNo', 'invoiceStatus', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'accountNo', 'invoiceNo', 'invoiceDate', 'dueDate', 'totalAmount', 'invoiceBalance', 'invoiceStatus', 'fullName']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  // billingdetails: Object.freeze({
  //   key: 'BillingDetails',
  //   path: '/v2/BillingDetails',
  //   supportsDateRange: false,
  //   statusParam: 'billingStatus',
  //   alternateStatusParams: Object.freeze({
  //     billingstatus: 'billingStatus',
  //     status: 'status'
  //   }),
  //   // resolveStatusParam: (statusValue, explicitField) => {
  //   //   const compactField = normalizeStatusKey(explicitField)
  //   //   if (compactField === 'status') return 'status'
  //   //   if (compactField === 'billingstatus') return 'billingStatus'
  //   //   const compactVal = normalizeStatusKey(statusValue)
  //   //   if (compactVal === 'online' || compactVal === 'offline') return 'status'
  //   //   return 'billingStatus'
  //   // },
  //   // Gene - Dec, 12, 2026: route Online/Offline to status and billing lifecycle values to billingStatus
  //   resolveStatusParam: (statusValue) => {
  //     const compactVal = normalizeStatusKey(statusValue)
  //     if (compactVal === 'online' || compactVal === 'offline') return 'status'
  //     return 'billingStatus'
  //   },
  //   supportedFilters: Object.freeze(['accountNo', 'status', 'billingStatus', 'username', 'barangay', 'plan']),
  //   sortFields: Object.freeze(['id', 'accountNo', 'fullName', 'username', 'status', 'billingStatus', 'billingDay', 'accountBalance', 'dateInstalled']),
  //   defaultSortBy: 'id',
  //   defaultSortDir: 'desc'
  // }),
  // Gene - Dec, 13, 2026: enable date range, extra filters, and sort fields on /v2/BillingDetails plus online status tokens
  billingdetails: Object.freeze({
    key: 'BillingDetails',
    path: '/v2/BillingDetails',
    supportsDateRange: true,
    statusParam: 'billingStatus',
    alternateStatusParams: Object.freeze({
      billingstatus: 'billingStatus',
      status: 'status'
    }),
    resolveStatusParam: (statusValue) => {
      const compactVal = normalizeStatusKey(statusValue)
      if (compactVal === 'online' || compactVal === 'offline' || compactVal === 'blocked' || compactVal === 'notfound') {
        return 'status'
      }
      return 'billingStatus'
    },
    supportedFilters: Object.freeze(['accountNo', 'status', 'billingStatus', 'username', 'barangay', 'plan', 'city', 'lcpNap', 'connectionType', 'billingDay']),
    sortFields: Object.freeze(['id', 'accountNo', 'fullName', 'username', 'status', 'billingStatus', 'billingDay', 'accountBalance', 'dateInstalled', 'plan', 'barangay', 'city', 'lcpNap', 'modifiedDate']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  // Gene - Dec, 13, 2026: register /v2/RadiusUser for server-side paging, filters, sorting, and default includeSecrets=false
  radiususer: Object.freeze({
    key: 'RadiusUser',
    path: '/v2/RadiusUser',
    supportsDateRange: false,
    defaultParams: Object.freeze({ includeSecrets: false }),
    statusParam: 'billingStatus',
    alternateStatusParams: Object.freeze({
      billingstatus: 'billingStatus',
      status: 'status'
    }),
    resolveStatusParam: (statusValue) => {
      const compactVal = normalizeStatusKey(statusValue)
      if (compactVal === 'online' || compactVal === 'offline' || compactVal === 'blocked' || compactVal === 'notfound') {
        return 'status'
      }
      return 'billingStatus'
    },
    supportedFilters: Object.freeze([
      'name', 'username', 'accountNo', 'group', 'disabled', 'status',
      'billingStatus', 'barangay', 'city', 'plan', 'lcpNap'
    ]),
    sortFields: Object.freeze([
      'id', 'radiusId', 'name', 'username', 'group', 'disabled',
      'dateCreated', 'dateModified', 'accountNo', 'fullName', 'status',
      'billingStatus', 'plan', 'barangay', 'city', 'lcpNap',
      'accountBalance', 'billingDay', 'dateInstalled'
    ]),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  joborders: Object.freeze({
    key: 'JobOrders',
    path: '/v2/JobOrders',
    supportsDateRange: true,
    statusParam: 'status',
    alternateStatusParams: Object.freeze({
      onsitestatus: 'onsiteStatus',
      status: 'status'
    }),
    normalizeStatus: normalizePascalInprogress,
    // supportedFilters: Object.freeze(['accountNo', 'applicationId', 'status', 'onsiteStatus', 'assignedEmail']),
    // Gene - Dec, 13, 2026: support assignedTeamId and assignedUserId on /api/v2/JobOrders
    supportedFilters: Object.freeze(['accountNo', 'applicationId', 'status', 'onsiteStatus', 'assignedEmail', 'assignedTeamId', 'assignedUserId', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'accountNo', 'applicationId', 'status', 'onsiteStatus', 'createdDate', 'modifiedDate', 'firstName', 'lastName']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  discounts: Object.freeze({
    key: 'Discounts',
    path: '/v2/Discounts',
    supportsDateRange: true,
    statusParam: 'discountStatus',
    alternateStatusParams: Object.freeze({
      discountstatus: 'discountStatus'
    }),
    supportedFilters: Object.freeze(['accountNo', 'discountStatus', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'accountNo', 'discountId', 'discountStatus', 'fullName', 'createdDate', 'usedDate']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  }),
  applications: Object.freeze({
    key: 'Applications',
    path: '/v2/Applications',
    supportsDateRange: true,
    statusParam: 'status',
    normalizeStatus: normalizePascalInprogress,
    supportedFilters: Object.freeze(['status', 'barangay', 'city']),
    sortFields: Object.freeze(['id', 'applicationid', 'status', 'firstName', 'lastName', 'barangay', 'city', 'dateTime']),
    defaultSortBy: 'id',
    defaultSortDir: 'desc'
  })
})

const ENDPOINT_ALIASES = Object.freeze({
  serviceorders: 'serviceorders',
  serviceorder: 'serviceorders',
  payments: 'payments',
  payment: 'payments',
  invoice: 'invoice',
  invoices: 'invoice',
  billingdetails: 'billingdetails',
  billingdetail: 'billingdetails',
  billing: 'billingdetails',
  joborders: 'joborders',
  joborder: 'joborders',
  discounts: 'discounts',
  discount: 'discounts',
  applications: 'applications',
  // application: 'applications'
  // Gene - Dec, 13, 2026: add RadiusUser endpoint aliases
  application: 'applications',
  radiususer: 'radiususer',
  radiususers: 'radiususer'
})

/**
 * Look up v2 read configuration for an endpoint name or path.
 * Returns null for endpoints that still read from v1.
 */
export const getV2ReadEndpointConfig = (endpoint) => {
  const token = normalizeEndpointToken(endpoint)
  const canonical = ENDPOINT_ALIASES[token]
  return canonical ? V2_READ_ENDPOINTS[canonical] : null
}

/** Whether `endpoint` should issue table reads through `/api/v2`. */
export const isV2ReadEndpoint = (endpoint) => Boolean(getV2ReadEndpointConfig(endpoint))

/**
 * Clamp requested pageSize into the v2 server limit (1..500).
 */
export const clampV2PageSize = (pageSize, fallback = DEFAULT_V2_PAGE_SIZE) => {
  const raw = Number(pageSize)
  if (!Number.isFinite(raw) || raw <= 0) return fallback
  return Math.min(MAX_V2_PAGE_SIZE, Math.max(1, Math.floor(raw)))
}

/**
 * Convert a Date, YYYY-MM-DD string, or ISO timestamp to local YYYY-MM-DD.
 * Uses local date parts so UTC+8 midnight timestamps don't shift back one day.
 */
export const toV2DateString = (value) => {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return ''
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed
    const parsed = new Date(trimmed)
    return Number.isNaN(parsed.getTime()) ? '' : formatLocalYmd(parsed)
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : formatLocalYmd(value)
  }
  return ''
}

/**
 * Match a UI column name against the endpoint's whitelisted v2 `sortBy` fields.
 */
export const resolveV2SortField = (config, sortField) => {
  if (!config) return 'id'
  const raw = String(sortField || '').trim()
  if (!raw) return config.defaultSortBy || 'id'
  const compact = normalizeStatusKey(raw)
  const match = config.sortFields.find(f => normalizeStatusKey(f) === compact)
  return match || config.defaultSortBy || 'id'
}

const pickDateParam = (filterParams, keys, fallbackDate) => {
  if (filterParams && typeof filterParams === 'object') {
    for (const k of keys) {
      if (filterParams[k] !== undefined && filterParams[k] !== null && String(filterParams[k]).trim() !== '') {
        const ymd = toV2DateString(filterParams[k])
        if (ymd) return ymd
      }
    }
  }
  return toV2DateString(fallbackDate)
}

/**
 * Build `/v2/<Endpoint>` path and query parameters from DynamicApiTable state.
 * Returns null if the endpoint is not migrated to v2 reads.
 */
export const buildV2ListParams = (endpoint, options = {}) => {
  const config = getV2ReadEndpointConfig(endpoint)
  if (!config) return null

  const {
    pageNumber = 1,
    pageSize = DEFAULT_V2_PAGE_SIZE,
    search = '',
    sortField = '',
    sortOrder = -1,
    filterParams = {},
    clientFilters = {},
    selectedStatusFilter = '',
    statusField = '',
    internalFromDate = null,
    internalToDate = null,
    // fresh = false
    // Gene - Dec, 13, 2026: allow optional includeSecrets override for endpoints with defaultParams
    fresh = false,
    includeSecrets
  } = options || {}

  const parsedPage = Number(pageNumber)
  const safePage = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1
  const safeSize = clampV2PageSize(pageSize, DEFAULT_V2_PAGE_SIZE)

  // const params = {
  //   pageNumber: safePage,
  //   pageSize: safeSize,
  //   sortBy: resolveV2SortField(config, sortField),
  //   sortDir: Number(sortOrder) < 0 ? 'desc' : 'asc'
  // }
  // Gene - Dec, 13, 2026: seed defaultParams (such as includeSecrets=false on RadiusUser) onto list queries
  const params = {
    ...(config.defaultParams || {}),
    pageNumber: safePage,
    pageSize: safeSize,
    sortBy: resolveV2SortField(config, sortField),
    sortDir: Number(sortOrder) < 0 ? 'desc' : 'asc'
  }
  if (includeSecrets !== undefined && config.defaultParams && 'includeSecrets' in config.defaultParams) {
    params.includeSecrets = Boolean(includeSecrets)
  }

  const cleanSearch = String(search || '').trim()
  if (cleanSearch) {
    params.search = cleanSearch
  }

  if (config.supportsDateRange) {
    const fromYmd = pickDateParam(filterParams, ['fromDate', 'dateFrom', 'DateFrom'], internalFromDate)
    const toYmd = pickDateParam(filterParams, ['toDate', 'dateTo', 'DateTo'], internalToDate)
    if (fromYmd) params.fromDate = fromYmd
    if (toYmd) params.toDate = toYmd
  }

  // Pass any explicitly supported filter params (e.g. assignedEmail, accountNo, barangay)
  const supportedByLower = new Map(
    (config.supportedFilters || []).map(name => [name.toLowerCase(), name])
  )
  // const mergeSupportedSource = (source) => {
  //   if (!source || typeof source !== 'object') return
  //   Object.entries(source).forEach(([k, v]) => {
  //     if (v === undefined || v === null) return
  //     const trimmed = String(v).trim()
  //     if (!trimmed) return
  //     const canonicalKey = supportedByLower.get(String(k).toLowerCase())
  //     if (canonicalKey && canonicalKey !== 'status') {
  //       params[canonicalKey] = trimmed
  //     }
  //   })
  // }
  // Gene - Dec, 13, 2026: preserve boolean filter values like disabled=true/false without stringifying away types
  const mergeSupportedSource = (source) => {
    if (!source || typeof source !== 'object') return
    Object.entries(source).forEach(([k, v]) => {
      if (v === undefined || v === null) return
      const canonicalKey = supportedByLower.get(String(k).toLowerCase())
      if (!canonicalKey || canonicalKey === 'status') return
      if (typeof v === 'boolean') {
        params[canonicalKey] = v
        return
      }
      const trimmed = String(v).trim()
      if (!trimmed) return
      params[canonicalKey] = trimmed
    })
  }
  mergeSupportedSource(filterParams)
  mergeSupportedSource(clientFilters)

  // Resolve status filter onto the endpoint's expected query param
  const rawStatus =
    (filterParams && filterParams.status !== undefined && String(filterParams.status).trim() !== ''
      ? String(filterParams.status).trim()
      : '') ||
    String(selectedStatusFilter || '').trim()

  if (rawStatus) {
    const normalizedStatus = config.normalizeStatus ? config.normalizeStatus(rawStatus) : rawStatus
    let targetStatusParam = config.statusParam || 'status'
    if (typeof config.resolveStatusParam === 'function') {
      targetStatusParam = config.resolveStatusParam(normalizedStatus, statusField)
    } else if (statusField && config.alternateStatusParams) {
      const alt = config.alternateStatusParams[normalizeStatusKey(statusField)]
      if (alt) targetStatusParam = alt
    }
    if (!params[targetStatusParam]) {
      params[targetStatusParam] = normalizedStatus
    }
  }

  if (fresh === true) {
    params.fresh = true
  }

  return {
    path: config.path,
    params
  }
}

/**
 * Check whether a client filter field is already sent upstream by buildV2ListParams.
 */
export const isV2SupportedClientFilterField = (endpoint, field) => {
  const config = getV2ReadEndpointConfig(endpoint)
  if (!config || !field) return false
  const target = String(field).trim().toLowerCase()
  return (config.supportedFilters || []).some(f => f.toLowerCase() === target)
}

// Gene - Dec, 12, 2026: check v2 sort whitelist and build minimal pageSize=1 status count requests
export const isV2SortableColumn = (endpoint, col) => {
  const config = getV2ReadEndpointConfig(endpoint)
  if (!config) return true
  const compact = normalizeStatusKey(col)
  if (!compact) return false
  return (config.sortFields || []).some(f => normalizeStatusKey(f) === compact)
}

export const buildV2StatusCountRequests = (endpoint, tabValues = [], options = {}) => {
  const config = getV2ReadEndpointConfig(endpoint)
  if (!config) return []

  const {
    search = '',
    filterParams = {},
    clientFilters = {},
    statusField = '',
    internalFromDate = null,
    internalToDate = null,
    fresh = false
  } = options || {}

  const baseFilterParams = filterParams && typeof filterParams === 'object'
    ? { ...filterParams }
    : {}
  delete baseFilterParams.status

  const allowedKeys = new Set([
    ...(config.supportedFilters || []),
    config.statusParam || 'status',
    ...Object.values(config.alternateStatusParams || {})
  ])

  const list = Array.isArray(tabValues) ? tabValues : []
  const seenTokens = new Set()
  const requests = []

  for (const rawTab of list) {
    const tabValue = rawTab === null || rawTab === undefined ? '' : String(rawTab).trim()
    const token = normalizeStatusKey(tabValue)
    if (seenTokens.has(token)) continue
    seenTokens.add(token)

    const built = buildV2ListParams(endpoint, {
      pageNumber: 1,
      pageSize: 1,
      search,
      filterParams: baseFilterParams,
      clientFilters,
      selectedStatusFilter: tabValue,
      statusField,
      internalFromDate,
      internalToDate,
      fresh
    })
    if (!built) continue

    // const countParams = {
    //   pageNumber: 1,
    //   pageSize: 1
    // }
    // Gene - Dec, 13, 2026: carry endpoint defaultParams (like includeSecrets=false) into status count probes
    const countParams = {
      ...(config.defaultParams || {}),
      pageNumber: 1,
      pageSize: 1
    }
    if (built.params.search) countParams.search = built.params.search
    if (built.params.fromDate) countParams.fromDate = built.params.fromDate
    if (built.params.toDate) countParams.toDate = built.params.toDate
    for (const key of allowedKeys) {
      if (built.params[key] !== undefined) {
        countParams[key] = built.params[key]
      }
    }
    if (built.params.fresh === true) {
      countParams.fresh = true
    }

    requests.push({
      tabValue,
      token,
      path: built.path,
      params: countParams
    })
  }

  return requests
}

/**
 * Normalize a `/api/v2` paged response envelope.
 */
export const parseV2PagedResponse = (response) => {
  if (Array.isArray(response)) {
    return {
      items: response,
      pageNumber: 1,
      pageSize: response.length || DEFAULT_V2_PAGE_SIZE,
      totalCount: response.length,
      totalPages: response.length > 0 ? 1 : 0,
      hasPreviousPage: false,
      hasNextPage: false
    }
  }
  if (!response || typeof response !== 'object') {
    return {
      items: [],
      pageNumber: 1,
      pageSize: DEFAULT_V2_PAGE_SIZE,
      totalCount: 0,
      totalPages: 0,
      hasPreviousPage: false,
      hasNextPage: false
    }
  }
  const items = Array.isArray(response.items)
    ? response.items
    : (Array.isArray(response.data) ? response.data : [])
  const pageNumber = Number(response.pageNumber) || 1
  const pageSize = Number(response.pageSize) || DEFAULT_V2_PAGE_SIZE
  const rawTotal = Number(response.totalCount)
  const totalCount = Number.isFinite(rawTotal) ? rawTotal : items.length
  const rawPages = Number(response.totalPages)
  const totalPages = Number.isFinite(rawPages)
    ? rawPages
    : (totalCount > 0 && pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0)

  return {
    items,
    pageNumber,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage: Boolean(response.hasPreviousPage ?? pageNumber > 1),
    hasNextPage: Boolean(response.hasNextPage ?? pageNumber < totalPages)
  }
}
