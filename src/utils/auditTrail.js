// Gene - Dec, 13, 2026: pure helpers for v2 AuditLogs entity mapping, Asia/Manila timestamps, and field diffs
import { getStatusSwatchColor } from './statusColor.js'

export const AUDIT_ENTITIES = Object.freeze([
  'Application',
  'JobOrder',
  'ServiceOrders',
  'BillingDetails',
  'Payments',
  'Invoices',
  'Discounts',
  'Status',
  'LCPNapLocation',
  // Gene - Dec, 13, 2026: v2 Teams changes are audited under Teams
  'Teams'
])

export const AUDIT_ACTIONS = Object.freeze(['CREATE', 'UPDATE', 'DELETE'])

export const AUDIT_SOURCES = Object.freeze([
  'PUBLIC_WEB',
  'ADMIN_PORTAL',
  'MOBILE_TECH_APP',
  'API_V2',
  'SYSTEM_JOB',
  'DATABASE_CDC'
])

const ENTITY_META = {
  Application: { label: 'Application', singular: 'Application' },
  JobOrder: { label: 'Job Order', singular: 'Job Order' },
  ServiceOrders: { label: 'Service Order', singular: 'Service Order' },
  BillingDetails: { label: 'Billing Details', singular: 'Billing Account' },
  Payments: { label: 'Payments', singular: 'Payment' },
  Invoices: { label: 'Invoices', singular: 'Invoice' },
  Discounts: { label: 'Discounts', singular: 'Discount' },
  Status: { label: 'Status', singular: 'Status' },
  LCPNapLocation: { label: 'LCP NAP Location', singular: 'LCP NAP Location' },
  Teams: { label: 'Teams', singular: 'Team' }
}

const ENDPOINT_ENTITY_MAP = {
  application: 'Application',
  applications: 'Application',
  app: 'Application',
  applicationlist: 'Application',
  joborder: 'JobOrder',
  joborders: 'JobOrder',
  jo: 'JobOrder',
  serviceorder: 'ServiceOrders',
  serviceorders: 'ServiceOrders',
  so: 'ServiceOrders',
  billingdetail: 'BillingDetails',
  billingdetails: 'BillingDetails',
  billing: 'BillingDetails',
  payment: 'Payments',
  payments: 'Payments',
  invoice: 'Invoices',
  invoices: 'Invoices',
  discount: 'Discounts',
  discounts: 'Discounts',
  status: 'Status',
  statuses: 'Status',
  lcpnaplocation: 'LCPNapLocation',
  lcpnaplocations: 'LCPNapLocation',
  team: 'Teams',
  teams: 'Teams'
}

const QUICK_FIELDS_BY_ENTITY = {
  Application: ['Status', 'Plan', 'AssignedEmail', 'Barangay'],
  // JobOrder: ['Status', 'OnsiteStatus', 'AssignedEmail', 'Lcp'],
  // ServiceOrders: ['VisitStatus', 'SupportStatus', 'AssignedEmail', 'Concern'],
  // Gene - Dec, 13, 2026: include AssignedTeamId on JO/SO and Teams quick diff fields
  JobOrder: ['Status', 'OnsiteStatus', 'AssignedEmail', 'AssignedTeamId', 'Lcp'],
  ServiceOrders: ['VisitStatus', 'SupportStatus', 'AssignedEmail', 'AssignedTeamId', 'Concern'],
  BillingDetails: ['BillingStatus', 'Status', 'Plan', 'BillingDay'],
  Payments: ['Status', 'PaymentMethod', 'ReceivedPayment', 'ApprovedBy'],
  Invoices: ['InvoiceStatus', 'Status', 'TotalAmount', 'InvoiceBalance'],
  Discounts: ['DiscountStatus', 'DiscountAmount', 'Status'],
  Status: ['IsEnabled', 'Color', 'Name', 'Description'],
  LCPNapLocation: ['Lcpnap', 'PortTotal', 'Coordinates', 'Barangay'],
  Teams: ['Name', 'TeamType', 'IsActive', 'Color', 'LeaderUserId']
}

const SOURCE_META = {
  PUBLIC_WEB: {
    label: 'Public Web',
    badgeClass: 'bg-info bg-opacity-10 text-info border-info border-opacity-25',
    icon: 'pi-globe'
  },
  ADMIN_PORTAL: {
    label: 'Admin Portal',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25',
    icon: 'pi-desktop'
  },
  MOBILE_TECH_APP: {
    label: 'Mobile Tech App',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25',
    icon: 'pi-mobile'
  },
  API_V2: {
    label: 'API v2',
    badgeClass: 'bg-secondary bg-opacity-10 text-body border-secondary border-opacity-25',
    icon: 'pi-code'
  },
  SYSTEM_JOB: {
    label: 'System Job',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
    icon: 'pi-cog'
  },
  DATABASE_CDC: {
    label: 'Database CDC',
    badgeClass: 'bg-dark bg-opacity-10 text-body-secondary border-secondary border-opacity-25',
    icon: 'pi-database'
  }
}

const ACTION_META = {
  CREATE: {
    label: 'CREATE',
    badgeClass: 'bg-success bg-opacity-10 text-success border-success border-opacity-25',
    icon: 'pi-plus-circle'
  },
  UPDATE: {
    label: 'UPDATE',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border-primary border-opacity-25',
    icon: 'pi-pencil'
  },
  DELETE: {
    label: 'DELETE',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25',
    icon: 'pi-trash'
  }
}

const FIELD_LABEL_OVERRIDES = {
  id: 'ID',
  lcp: 'LCP',
  nap: 'NAP',
  lcpnap: 'LCP NAP',
  porttotal: 'Total Ports',
  isenabled: 'Enabled',
  isactive: 'Active',
  applicationid: 'Application ID',
  applicationidvalue: 'Application ID',
  accountno: 'Account No.',
  accountnumber: 'Account No.',
  transactionid: 'Transaction ID',
  invoiceno: 'Invoice No.',
  discountid: 'Discount ID',
  onsitestatus: 'Onsite Status',
  visitstatus: 'Visit Status',
  supportstatus: 'Support Status',
  billingstatus: 'Billing Status',
  invoicestatus: 'Invoice Status',
  discountstatus: 'Discount Status',
  assignedemail: 'Assigned Email',
  assignedteamid: 'Assigned Team',
  teamtype: 'Team Type',
  leaderuserid: 'Team Leader',
  assigneddate: 'Assigned Date',
  createdby: 'Created By',
  createddate: 'Created Date',
  modifiedby: 'Modified By',
  modifieddate: 'Modified Date',
  useremail: 'User Email',
  firstname: 'First Name',
  lastname: 'Last Name',
  fullname: 'Full Name'
}

const normalizeEndpointKey = (endpoint) =>
  String(endpoint ?? '')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/^api\/v2\//i, '')
    .replace(/^v2\//i, '')
    .replace(/^api\//i, '')
    .replace(/[-_\s]/g, '')
    .toLowerCase()

/** Map a table endpoint or entity alias to its canonical /api/v2/AuditLogs entity name. */
export function resolveAuditEntityFromEndpoint(endpoint) {
  const key = normalizeEndpointKey(endpoint)
  return ENDPOINT_ENTITY_MAP[key] || null
}

export function isEndpointAudited(endpoint) {
  return Boolean(resolveAuditEntityFromEndpoint(endpoint))
}

export function formatAuditEntityLabel(entityName) {
  const canonical = resolveAuditEntityFromEndpoint(entityName) || String(entityName || '').trim()
  return ENTITY_META[canonical]?.label || canonical || 'Record'
}

export function getQuickFieldChipsForEntity(entityName) {
  const canonical = resolveAuditEntityFromEndpoint(entityName) || String(entityName || '').trim()
  return QUICK_FIELDS_BY_ENTITY[canonical] || ['Status', 'AssignedEmail', 'VisitStatus', 'OnsiteStatus']
}

const pickFirstNonEmpty = (obj, keys = []) => {
  if (!obj || typeof obj !== 'object') return ''
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && String(obj[key]).trim() !== '') {
      return String(obj[key]).trim()
    }
  }
  return ''
}

/** Build { entity, recordId, recordKey, title } for a table row, or null when unsupported. */
export function resolveAuditTargetForRow(endpoint, row) {
  const entity = resolveAuditEntityFromEndpoint(endpoint)
  if (!entity || !row || typeof row !== 'object') return null

  const idVal = pickFirstNonEmpty(row, ['id', 'Id', 'ID'])
  let recordId = idVal
  let recordKey = ''

  if (entity === 'Application') {
    recordKey = pickFirstNonEmpty(row, ['applicationid', 'applicationId', 'ApplicationId'])
    if (!recordId) recordId = recordKey
  } else if (entity === 'JobOrder') {
    recordKey = pickFirstNonEmpty(row, ['applicationId', 'applicationid', 'ApplicationId', 'accountNo', 'accountNumber'])
  } else if (entity === 'ServiceOrders') {
    recordKey = pickFirstNonEmpty(row, ['accountNumber', 'accountNo', 'AccountNumber', 'AccountNo'])
  } else if (entity === 'BillingDetails') {
    recordKey = pickFirstNonEmpty(row, ['accountNo', 'accountNumber', 'AccountNo'])
  } else if (entity === 'Payments') {
    recordKey = pickFirstNonEmpty(row, ['accountNo', 'transactionID', 'transactionId', 'TransactionID'])
  } else if (entity === 'Invoices') {
    recordKey = pickFirstNonEmpty(row, ['accountNo', 'invoiceNo', 'InvoiceNo'])
  } else if (entity === 'Discounts') {
    recordKey = pickFirstNonEmpty(row, ['accountNo', 'discountID', 'discountId', 'DiscountID'])
  } else if (entity === 'Status') {
    recordKey = pickFirstNonEmpty(row, ['code', 'Code'])
    if (!recordId) recordId = recordKey
  } else if (entity === 'LCPNapLocation') {
    recordKey = pickFirstNonEmpty(row, ['lcpnap', 'lcpNap', 'Lcpnap'])
  } else if (entity === 'Teams') {
    recordKey = pickFirstNonEmpty(row, ['code', 'Code'])
    if (!recordId) recordId = recordKey
  }

  if (!recordId) return null

  const label = ENTITY_META[entity]?.singular || entity
  const descriptor =
    entity === 'Status'
      ? pickFirstNonEmpty(row, ['description', 'name', 'code'])
      : (entity === 'Teams' ? pickFirstNonEmpty(row, ['name', 'code']) : '')
  const title = descriptor
    ? `${label}: ${descriptor}`
    : `${label} #${recordId}`

  return {
    entity,
    recordId: String(recordId),
    recordKey: recordKey ? String(recordKey) : '',
    title
  }
}

/**
 * Parse API timestamps safely:
 * - explicit offsets (Z, +08:00) are kept as-is
 * - bare ISO strings default to UTC when assumeUtc=true (for *Utc columns),
 *   or Asia/Manila +08:00 when assumeUtc=false (legacy SQL datetime columns)
 */
export function parseAuditTimestamp(value, { assumeUtc = true } = {}) {
  if (!value) return null
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? null : value
  }
  let raw = String(value).trim()
  if (!raw || raw.startsWith('0001-01-01')) return null

  // Clamp sub-millisecond digits (e.g. .NET 7-digit fractions) to 3 digits
  raw = raw.replace(/\.(\d{3})\d+/, '.$1')

  let normalized = raw
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    normalized = `${normalized}T00:00:00${assumeUtc ? 'Z' : '+08:00'}`
  } else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(normalized)) {
    normalized = `${normalized.replace(' ', 'T')}${assumeUtc ? 'Z' : '+08:00'}`
  } else if (/\s/.test(normalized) && !normalized.includes('T')) {
    normalized = normalized.replace(' ', 'T')
  }

  const parsed = new Date(normalized)
  return isNaN(parsed.getTime()) ? null : parsed
}

/** Format an audit timestamp in Asia/Manila (PHT). */
export function formatManilaDateTime(value, { assumeUtc = true, includeSeconds = false } = {}) {
  const d = parseAuditTimestamp(value, { assumeUtc })
  if (!d) return value ? String(value) : '—'
  const fmt = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true
  })
  return `${fmt.format(d)} PHT`
}

/** Short relative time ("Just now", "5m ago", "2h ago", "3d ago", or Manila date). */
export function formatRelativeTime(value, { assumeUtc = true, now = Date.now() } = {}) {
  const d = parseAuditTimestamp(value, { assumeUtc })
  if (!d) return ''
  const diffSec = Math.floor((now - d.getTime()) / 1000)
  if (diffSec < 0) return formatManilaDateTime(d, { assumeUtc })
  if (diffSec < 60) return 'Just now'
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days <= 14) return `${days}d ago`
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  }).format(d)
}

export function formatAuditAction(action) {
  const code = String(action || '').trim().toUpperCase()
  return ACTION_META[code] || {
    label: code || 'EVENT',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
    icon: 'pi-history'
  }
}

export function formatAuditSource(source) {
  const code = String(source || '').trim().toUpperCase()
  if (!code) {
    return {
      code: '',
      label: 'Unknown',
      badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
      icon: 'pi-question-circle'
    }
  }
  if (SOURCE_META[code]) return { code, ...SOURCE_META[code] }
  const label = code
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
  return {
    code,
    label,
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25',
    icon: 'pi-tag'
  }
}

export function formatAuditFieldName(field) {
  const raw = String(field || '').trim()
  if (!raw) return 'Field'
  const compact = raw.replace(/[\s_-]+/g, '').toLowerCase()
  if (FIELD_LABEL_OVERRIDES[compact]) return FIELD_LABEL_OVERRIDES[compact]

  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[a-z]/, ch => ch.toUpperCase())
}

const isEnableFieldName = (fieldName = '') => {
  const k = String(fieldName || '').replace(/[\s_-]+/g, '').toLowerCase()
  return k === 'isenabled' || k === 'isenable' || k === 'enabled'
}

const isBooleanFieldName = (fieldName = '') => {
  const k = String(fieldName || '').replace(/[\s_-]+/g, '').toLowerCase()
  return isEnableFieldName(k) || k === 'isactive' || k === 'active' || k === 'isdeleted' || k === 'checkpointinitialized'
}

/** Format a raw diff value into clean human text. */
export function formatAuditFieldValue(value, fieldName = '') {
  if (value === null || value === undefined || value === '') return '—'

  if (typeof value === 'boolean') {
    if (isEnableFieldName(fieldName)) return value ? 'Enabled' : 'Disabled'
    return value ? 'Yes' : 'No'
  }

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return '—'
    if (isBooleanFieldName(fieldName)) {
      const lower = trimmed.toLowerCase()
      if (lower === 'true' || lower === '1') return isEnableFieldName(fieldName) ? 'Enabled' : 'Yes'
      if (lower === 'false' || lower === '0') return isEnableFieldName(fieldName) ? 'Disabled' : 'No'
    }
    return trimmed
  }

  if (typeof value === 'number') return String(value)

  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function truncateDisplay(text, maxLen = 120) {
  const str = String(text ?? '')
  if (str.length <= maxLen) return str
  return `${str.slice(0, maxLen - 1)}…`
}

/** Build ordered diff entries for an AuditLogDto item. */
export function extractAuditDiffEntries(logItem = {}) {
  const changes = logItem?.changes && typeof logItem.changes === 'object' ? logItem.changes : null
  const changedFields = Array.isArray(logItem?.changedFields) ? logItem.changedFields : []

  const keys = []
  const seen = new Set()
  const addKey = (k) => {
    const s = String(k || '').trim()
    if (!s || seen.has(s)) return
    seen.add(s)
    keys.push(s)
  }

  changedFields.forEach(addKey)
  if (changes) Object.keys(changes).forEach(addKey)

  return keys.map((field) => {
    const pair = changes && changes[field] && typeof changes[field] === 'object' ? changes[field] : {}
    const oldRaw = pair.old
    const newRaw = pair.new
    const oldFull = formatAuditFieldValue(oldRaw, field)
    const newFull = formatAuditFieldValue(newRaw, field)
    const isColor = field.toLowerCase() === 'color'
    return {
      field,
      label: formatAuditFieldName(field),
      oldRaw,
      newRaw,
      oldFull,
      newFull,
      oldText: truncateDisplay(oldFull, 120),
      newText: truncateDisplay(newFull, 120),
      oldSwatch: isColor ? getStatusSwatchColor(oldRaw) : '',
      newSwatch: isColor ? getStatusSwatchColor(newRaw) : ''
    }
  })
}

export function shouldCollapseAuditDiff(entries, limit = 6) {
  return Array.isArray(entries) && entries.length > limit
}

/** Pick display name and optional secondary email for RecordOriginDto. */
export function formatOriginActor(origin) {
  if (!origin || typeof origin !== 'object') {
    return { primary: 'Public Applicant', secondary: '' }
  }
  const name = String(origin.createdByName ?? '').trim()
  const email = String(origin.createdBy ?? '').trim()
  if (name && email && name.toLowerCase() !== email.toLowerCase()) {
    return { primary: name, secondary: email }
  }
  return { primary: name || email || 'Public Applicant', secondary: '' }
}

/** Pick display name and optional secondary email for an AuditLogDto actor. */
export function formatLogActor(item) {
  if (!item || typeof item !== 'object') {
    return { primary: 'System', secondary: '' }
  }
  const name = String(item.actorName ?? '').trim()
  const email = String(item.actorEmail ?? '').trim()
  const id = String(item.actorId ?? '').trim()
  if (name && email && name.toLowerCase() !== email.toLowerCase()) {
    return { primary: name, secondary: email }
  }
  if (name || email) {
    return { primary: name || email, secondary: '' }
  }
  if (id) return { primary: `User #${id}`, secondary: '' }
  const src = String(item.source || '').trim().toUpperCase()
  if (src === 'PUBLIC_WEB') return { primary: 'Public Applicant', secondary: '' }
  return { primary: formatAuditSource(item.source).label, secondary: '' }
}
