// import apiClient from './api.js'
// Gene - Dec, 13, 2026: import v2 audit header helper for ServiceOrders v2 writes
import apiClient, { buildV2AuditHeaders } from './api.js'
// Gene - Nov, 24, 2026: Import dataUriToBlob for shared Service Order FormData image preservation and Create/Edit helpers
// import { dataUriToBlob } from '../utils/imageActions.js'
import { dataUriToBlob, fileResultToDataUrl, unwrapApiPayload } from '../utils/imageActions.js'
// Gene - Dec, 2, 2026: Import formatLocalDateIso so calendar dates do not shift backward in UTC+8
import { formatLocalDateIso } from '../utils/formatters.js'
// Gene - Dec, 12, 2026: parse /api/v2 paged envelopes for ServiceOrders reads
import { parseV2PagedResponse } from '../utils/v2ReadApi.js'

const SERVICE_ORDER_AUDIT_TIMESTAMP_KEYS = new Set(['createddate', 'modifieddate'])

/**
 * Normalizes legacy ServiceOrder records from the API where CSV columns were imported
 * in shifted database fields (e.g. date in accountNumber, phone in fullName, email in contactNumber,
 * address in emailAddress, or plan in provider).
 *
 * @param {Object} r - Raw ServiceOrder record
 * @returns {Object} Normalized ServiceOrder record with accurate semantic fields
 */
export function normalizeServiceOrder(r) {
  if (!r || typeof r !== 'object') return r
  const copy = { ...r }

  const isEmail = (s) => typeof s === 'string' && s.includes('@') && s.includes('.')
  const isDateStr = (s) => typeof s === 'string' && (s.includes('/') || (s.length >= 10 && s[4] === '-' && s[7] === '-'))
  const isPhoneDigits = (s) => typeof s === 'string' && /^[0-9+() -]{7,15}$/.test(s.trim()) && !s.includes('/')

  // Detection 1: Shifted CSV records (867 rows)
  // where date is in accountNumber, phone in fullName, email in contactNumber, street address in emailAddress
  if (isDateStr(copy.accountNumber) && (isPhoneDigits(copy.fullName) || isEmail(copy.contactNumber))) {
    const rawDate = copy.accountNumber
    const rawContact = isPhoneDigits(copy.fullName) ? copy.fullName : ''
    const rawEmail = isEmail(copy.contactNumber) ? copy.contactNumber : ''
    const rawAddress = copy.emailAddress

    copy.dateInstalled = rawDate || copy.dateInstalled
    copy.accountNumber = ''
    copy.fullName = ''
    copy.contactNumber = rawContact || copy.contactNumber
    copy.emailAddress = rawEmail || copy.emailAddress
    copy.address = rawAddress || copy.address
  }

  // Detection 2: Shifted Plan/Network records (Records 0-2)
  // where provider has plan name, routerModemSN has connection type, etc.
  if (typeof copy.provider === 'string' && copy.provider.includes('Switch') && copy.routerModemSN === 'Fiber') {
    const rawPlan = copy.provider
    const rawProvider = copy.username || 'SWITCH'
    const rawUsername = copy.connectionType || copy.username
    const rawConnectionType = copy.routerModemSN || 'Fiber'
    const rawModemSN = copy.lcp || ''
    const rawLcp = copy.nap || ''
    const rawNap = copy.port || ''
    const rawPort = copy.vlan || ''
    const rawVlan = copy.supportStatus || ''
    const rawSupportStatus = copy.concern || ''
    const rawConcern = copy.connectionRemarks || ''
    const rawConnectionRemarks = copy.priorityLevel || ''
    const rawVisitStatus = (copy.visitBy === 'In Progress' || copy.visitBy === 'Pending' || copy.visitBy === 'Completed')
      ? copy.visitBy
      : copy.visitStatus

    copy.plan = rawPlan
    copy.provider = rawProvider
    copy.username = rawUsername
    copy.connectionType = rawConnectionType
    copy.routerModemSN = rawModemSN
    copy.lcp = rawLcp
    copy.nap = rawNap
    copy.port = rawPort
    copy.vlan = rawVlan
    copy.supportStatus = rawSupportStatus
    copy.concern = rawConcern
    copy.connectionRemarks = rawConnectionRemarks
    copy.priorityLevel = 'Normal'
    copy.visitStatus = rawVisitStatus
    if (copy.visitBy === rawVisitStatus) copy.visitBy = ''
  }

  // Clean non-image values ("0", "1", "2") from photo fields so they don't break previews
  ['image1', 'image2', 'image3', 'houseFrontPicture', 'clientSignature'].forEach(imgKey => {
    if (copy[imgKey] === '0' || copy[imgKey] === '1' || copy[imgKey] === '2' || copy[imgKey] === null) {
      copy[imgKey] = ''
    }
  })

  return copy
}

// Gene - Nov, 24, 2026: Shared Service Order image upload constants, Create payload sanitizer, and Edit/Create FormData builder matching OpenAPI multipart PUT schema
export const SERVICE_ORDER_PHOTO_FIELDS = [
  ['clientSignature', 'ClientSignature', 'clientSignature.jpg'],
  ['image1', 'Image1', 'image1.jpg'],
  ['image2', 'Image2', 'image2.jpg'],
  ['image3', 'Image3', 'image3.jpg'],
  ['houseFrontPicture', 'HouseFrontPicture', 'houseFrontPicture.jpg']
]

export const SERVICE_ORDER_PHOTO_KEYS = new Set([
  'clientsignature',
  'image1',
  'image2',
  'image3',
  'housefrontpicture',
  'housefront'
])

export const SERVICE_ORDER_IMAGE_SLOTS = [
  { key: 'clientSignature', formKey: 'ClientSignature', legacyFileKey: 'clientSignatureFile', deleteKey: 'deleteClientSignature', fallbackFileName: 'clientSignature.jpg' },
  { key: 'image1', formKey: 'Image1', legacyFileKey: 'image1File', deleteKey: 'deleteImage1', fallbackFileName: 'image1.jpg' },
  { key: 'image2', formKey: 'Image2', legacyFileKey: 'image2File', deleteKey: 'deleteImage2', fallbackFileName: 'image2.jpg' },
  { key: 'image3', formKey: 'Image3', legacyFileKey: 'image3File', deleteKey: 'deleteImage3', fallbackFileName: 'image3.jpg' },
  { key: 'houseFrontPicture', formKey: 'HouseFrontPicture', legacyFileKey: 'houseFrontPictureFile', deleteKey: 'deleteHouseFrontPicture', fallbackFileName: 'houseFrontPicture.jpg' }
]

export const SERVICE_ORDER_NUMERIC_OR_DATE_KEYS = new Set([
  'id',
  'assignedteamid',
  'itemquantity',
  'itemquantity1',
  'itemquantity2',
  'itemquantity3',
  'itemquantity4',
  'itemquantity5',
  'itemquantity6',
  'itemquantity7',
  'itemquantity8',
  'itemquantity9',
  'itemquantity10',
  'servicecharge',
  'createddate',
  'dateinstalled',
  'modifieddate',
  'starttimestamp',
  'stoptimestamp',
  'duration',
  'techmodifieddate',
  'assigneddate'
])

const normalizeSoKey = (key) => String(key || '').toLowerCase().replace(/_/g, '')

const isFileOrBlob = (val) => Boolean(
  val && (
    (typeof Blob !== 'undefined' && val instanceof Blob) ||
    (typeof File !== 'undefined' && val instanceof File)
  )
)

const lookupSoMapValue = (mapObj, colKey, formField) => {
  if (!mapObj || typeof mapObj !== 'object') return undefined
  const normCol = normalizeSoKey(colKey)
  const normForm = normalizeSoKey(formField)
  const camelForm = formField ? formField.charAt(0).toLowerCase() + formField.slice(1) : ''
  const direct =
    mapObj[colKey] ??
    mapObj[normCol] ??
    mapObj[formField] ??
    mapObj[camelForm] ??
    mapObj[normForm]
  if (direct !== undefined) return direct
  const matchedKey = Object.keys(mapObj).find(k => {
    const nk = normalizeSoKey(k)
    return nk === normCol || nk === normForm
  })
  return matchedKey !== undefined ? mapObj[matchedKey] : undefined
}

/**
 * Determine whether any Service Order photo slot has a newly selected File/Blob
 * or an uploaded data:image/ URL that requires a follow-up multipart PUT.
 */
export function hasServiceOrderUploadableImages(files = {}, formValues = {}, removed = {}) {
  return SERVICE_ORDER_PHOTO_FIELDS.some(([colKey, formField]) => {
    if (Boolean(lookupSoMapValue(removed, colKey, formField))) return false
    const selected = lookupSoMapValue(files, colKey, formField)
    if (isFileOrBlob(selected)) return true
    const previewVal = lookupSoMapValue(formValues, colKey, formField)
    return typeof previewVal === 'string' && previewVal.startsWith('data:image/')
  })
}

// /**
//  * Sanitize JSON POST /api/ServiceOrders create payload so raw base64/blob image
//  * strings are never sent in JSON (preventing SQL VARCHAR truncation) and empty
//  * numeric/date strings are omitted cleanly.
//  */
// export function sanitizeServiceOrderCreatePayload(payload = {}) {
//   if (!payload || typeof payload !== 'object') return payload
//   const sanitized = { ...payload }
//   Object.keys(sanitized).forEach((key) => {
//     const lowerKey = normalizeSoKey(key)
//     const val = sanitized[key]
//
//     if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) {
//       if (
//         isFileOrBlob(val) ||
//         (typeof val === 'string' && (val.startsWith('data:image/') || val.startsWith('blob:')))
//       ) {
//         delete sanitized[key]
//       }
//       return
//     }
//
//     if (SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)) {
//       if (
//         val === undefined ||
//         val === null ||
//         (typeof val === 'string' && (val.trim() === '' || val.trim().toLowerCase() === 'null'))
//       ) {
//         delete sanitized[key]
//       }
//     }
//   })
//   return sanitized
// }
// Gene - Dec, 2, 2026: Strip id, createdBy, .NET sentinel dates, and normalize Date instances in sanitizeServiceOrderCreatePayload for JSON POST /api/ServiceOrders
/**
 * Sanitize JSON POST /api/ServiceOrders create payload so raw base64/blob image
 * strings are never sent in JSON, non-create keys (`id`, `createdBy`) are omitted,
 * Date objects serialize to ISO strings, and empty/sentinel numeric/date strings are dropped.
 */
export function sanitizeServiceOrderCreatePayload(payload = {}) {
  if (!payload || typeof payload !== 'object') return payload
  const sanitized = { ...payload }
  Object.keys(sanitized).forEach((key) => {
    const lowerKey = normalizeSoKey(key)
    const val = sanitized[key]

    if (lowerKey === 'id' || lowerKey === 'createdby') {
      delete sanitized[key]
      return
    }

    if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) {
      if (
        isFileOrBlob(val) ||
        (typeof val === 'string' && (val.startsWith('data:image/') || val.startsWith('blob:')))
      ) {
        delete sanitized[key]
      }
      return
    }

    if (SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)) {
      if (val instanceof Date) {
        if (Number.isNaN(val.getTime())) {
          delete sanitized[key]
        } else {
          // sanitized[key] = val.toISOString()
          // Gene - Dec, 2, 2026: Keep local calendar date without UTC shift while preserving ISO timestamps on audit fields
          sanitized[key] = SERVICE_ORDER_AUDIT_TIMESTAMP_KEYS.has(lowerKey)
            ? val.toISOString()
            : formatLocalDateIso(val)
        }
        return
      }
      if (val === undefined || val === null) {
        delete sanitized[key]
        return
      }
      if (typeof val === 'string') {
        const trimmed = val.trim()
        if (trimmed === '' || trimmed.toLowerCase() === 'null' || trimmed.startsWith('0001-01-01')) {
          delete sanitized[key]
        }
      }
    }
  })
  return sanitized
}

/**
 * Build a multipart/form-data payload for PUT /api/ServiceOrders/{id} matching
 * the OpenAPI query/scalar fields and 5 IFormFile image fields.
 */
export function buildServiceOrderMultipartFormData({
  payload = {},
  files = {},
  removed = {},
  existingImages = {},
  serializeTime = null,
  getFieldType = null,
  isAuditField = null
} = {}) {
  const form = new FormData()

  Object.entries(payload || {}).forEach(([key, val]) => {
    const lowerKey = normalizeSoKey(key)
    if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) return
    if (
      typeof isAuditField === 'function' &&
      isAuditField(key) &&
      lowerKey !== 'id' &&
      lowerKey !== 'createddate' &&
      lowerKey !== 'modifiedby' &&
      lowerKey !== 'modifieddate'
    ) {
      return
    }

    const fieldType = typeof getFieldType === 'function' ? getFieldType(key) : ''
    if (fieldType === 'time' || lowerKey === 'starttimestamp' || lowerKey === 'stoptimestamp') {
      if (typeof serializeTime === 'function') {
        const serializedTime = serializeTime(val, payload.assignedDate || payload.dateInstalled || null)
        if (serializedTime) {
          form.append(key, serializedTime)
        }
      } else if (val !== undefined && val !== null) {
        const strVal = val instanceof Date ? val.toISOString() : String(val).trim()
        if (strVal !== '' && strVal.toLowerCase() !== 'null') {
          form.append(key, strVal)
        }
      }
      return
    }

    if (fieldType === 'date' || SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)) {
      if (val !== undefined && val !== null) {
        // const strVal = val instanceof Date ? val.toISOString() : String(val).trim()
        // Gene - Dec, 2, 2026: Serialize Date fields as local midnight ISO so calendar dates don't shift in UTC+8
        const strVal = val instanceof Date
          ? (SERVICE_ORDER_AUDIT_TIMESTAMP_KEYS.has(lowerKey) ? val.toISOString() : formatLocalDateIso(val))
          : String(val).trim()
        if (strVal && strVal.toLowerCase() !== 'null') {
          form.append(key, strVal)
        }
      }
      return
    }

    if (val !== undefined && val !== null) {
      const strVal = val instanceof Date ? val.toISOString() : String(val)
      if (strVal.trim().toLowerCase() !== 'null') {
        form.append(key, strVal)
      }
    }
  })

  SERVICE_ORDER_PHOTO_FIELDS.forEach(([colKey, formField, fallbackFileName]) => {
    const newlySelected = lookupSoMapValue(files, colKey, formField)
    if (isFileOrBlob(newlySelected)) {
      form.append(formField, newlySelected, newlySelected.name || fallbackFileName)
      return
    }

    if (Boolean(lookupSoMapValue(removed, colKey, formField))) {
      return
    }

    const existingDataUrl = lookupSoMapValue(existingImages, colKey, formField)
    if (typeof existingDataUrl === 'string' && existingDataUrl.startsWith('data:image/')) {
      const blob = dataUriToBlob(existingDataUrl)
      if (blob) {
        form.append(formField, blob, fallbackFileName)
      }
    }
  })

  return form
}

// Gene - Dec, 13, 2026: v2 Service Orders helpers (Create JSON/FormData, safe PATCH, delete flags, image slot resolver, summary, and assignees)
export function resolveServiceOrderImageSlot(slot) {
  if (!slot) return null
  return fileResultToDataUrl(slot) || null
}

export function normalizeServiceOrderImagesResponse(raw) {
  const unwrapped = unwrapApiPayload(raw)
  const empty = {
    id: null,
    clientSignature: null,
    image1: null,
    image2: null,
    image3: null,
    houseFrontPicture: null,
    rawSlots: {}
  }
  if (!unwrapped || typeof unwrapped !== 'object') return empty

  const result = {
    id: unwrapped.id ?? unwrapped.Id ?? null,
    clientSignature: null,
    image1: null,
    image2: null,
    image3: null,
    houseFrontPicture: null,
    rawSlots: {}
  }

  for (const slot of SERVICE_ORDER_IMAGE_SLOTS) {
    const rawSlot =
      unwrapped[slot.key] !== undefined ? unwrapped[slot.key]
        : (unwrapped[slot.formKey] !== undefined ? unwrapped[slot.formKey] : unwrapped[slot.legacyFileKey])
    result.rawSlots[slot.key] = rawSlot ?? null
    result[slot.key] = resolveServiceOrderImageSlot(rawSlot)
  }

  return result
}

export function extractServiceOrderImageUrl(imgData, colKey) {
  if (!imgData || typeof imgData !== 'object') return null
  const norm = normalizeSoKey(colKey)
  const matched = SERVICE_ORDER_IMAGE_SLOTS.find(s =>
    normalizeSoKey(s.key) === norm || (norm === 'housefront' && s.key === 'houseFrontPicture')
  )
  if (!matched) return null

  const direct = imgData[matched.key]
  if (typeof direct === 'string' && direct.trim()) return direct
  const normalized = normalizeServiceOrderImagesResponse(imgData)
  return normalized[matched.key] || null
}

function serializeSoScalarValue(key, val, {
  payload = {},
  serializeTime = null,
  getFieldType = null,
  numericAsNumber = false
} = {}) {
  if (val === undefined || val === null) return undefined
  const lowerKey = normalizeSoKey(key)
  const fieldType = typeof getFieldType === 'function' ? getFieldType(key) : ''

  if (fieldType === 'time' || lowerKey === 'starttimestamp' || lowerKey === 'stoptimestamp') {
    if (typeof serializeTime === 'function') {
      const serialized = serializeTime(val, payload.assignedDate || payload.dateInstalled || null)
      return serialized || undefined
    }
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? undefined : val.toISOString()
    }
    const strVal = String(val).trim()
    return (strVal === '' || strVal.toLowerCase() === 'null') ? undefined : strVal
  }

  if (fieldType === 'date' || lowerKey === 'createddate' || lowerKey === 'modifieddate' || lowerKey === 'dateinstalled' || lowerKey === 'techmodifieddate' || lowerKey === 'assigneddate') {
    if (val instanceof Date) {
      if (Number.isNaN(val.getTime())) return undefined
      return SERVICE_ORDER_AUDIT_TIMESTAMP_KEYS.has(lowerKey)
        ? val.toISOString()
        : formatLocalDateIso(val)
    }
    const strVal = String(val).trim()
    if (strVal === '' || strVal.toLowerCase() === 'null' || strVal.startsWith('0001-01-01')) return undefined
    return strVal
  }

  // if (lowerKey === 'assignedteamid' || lowerKey === 'servicecharge' || lowerKey === 'duration') {
  //   if (typeof val === 'number') return Number.isFinite(val) ? val : undefined
  //   const strVal = String(val).trim()
  //   if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
  //   if (numericAsNumber && lowerKey === 'assignedteamid') {
  //     const num = Number(strVal)
  //     return Number.isFinite(num) && num > 0 ? num : undefined
  //   }
  //   return strVal
  // }
  //
  // if (SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)) {
  //   const strVal = String(val).trim()
  //   if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
  //   return val
  // }
  // Gene - Dec, 13, 2026: parse assignedTeamId, serviceCharge (keeping 0), and itemQuantity* as numbers while keeping duration as string
  if (lowerKey === 'assignedteamid') {
    if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : undefined
    const strVal = String(val).trim()
    if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
    if (numericAsNumber) {
      const num = Number(strVal)
      return Number.isFinite(num) && num > 0 ? num : undefined
    }
    return strVal
  }

  if (lowerKey === 'servicecharge') {
    if (typeof val === 'number') return Number.isFinite(val) ? val : undefined
    const strVal = String(val).trim()
    if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
    if (numericAsNumber) {
      const num = Number(strVal)
      return Number.isFinite(num) ? num : undefined
    }
    return strVal
  }

  if (lowerKey === 'duration') {
    const strVal = String(val).trim()
    if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
    return strVal
  }

  if (SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : undefined
    const strVal = String(val).trim()
    if (strVal === '' || strVal.toLowerCase() === 'null') return undefined
    if (numericAsNumber && lowerKey.startsWith('itemquantity')) {
      const num = Number(strVal)
      return Number.isFinite(num) ? num : val
    }
    return val
  }

  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? undefined : val.toISOString()
  }
  const strVal = String(val)
  if (strVal.trim().toLowerCase() === 'null') return undefined
  return val
}

function collectSelectedCreateFiles(files = {}, formValues = {}, removed = {}) {
  const attached = []
  for (const slot of SERVICE_ORDER_IMAGE_SLOTS) {
    if (Boolean(lookupSoMapValue(removed, slot.key, slot.formKey))) continue
    const selected = lookupSoMapValue(files, slot.key, slot.formKey)
    if (isFileOrBlob(selected)) {
      attached.push({ slot, blob: selected, filename: selected.name || slot.fallbackFileName })
      continue
    }
    const previewVal = lookupSoMapValue(formValues, slot.key, slot.formKey)
    if (typeof previewVal === 'string' && previewVal.startsWith('data:image/')) {
      const blob = dataUriToBlob(previewVal)
      if (blob) {
        attached.push({ slot, blob, filename: slot.fallbackFileName })
      }
    }
  }
  return attached
}

function appendFormScalar(form, key, val) {
  if (val === undefined || val === null) return
  if (typeof val === 'boolean') {
    form.append(key, val ? 'true' : 'false')
    return
  }
  const strVal = val instanceof Date ? val.toISOString() : String(val)
  if (strVal.trim().toLowerCase() === 'null') return
  form.append(key, strVal)
}

/**
 * Build POST /api/v2/ServiceOrders request body: multipart FormData when files exist, JSON otherwise.
 */
export function buildServiceOrderCreateRequest({
  payload = {},
  files = {},
  removed = {},
  formValues = {},
  serializeTime = null,
  getFieldType = null,
  isAuditField = null
} = {}) {
  const sanitized = sanitizeServiceOrderCreatePayload(payload)
  const scalar = {}

  Object.entries(sanitized || {}).forEach(([key, val]) => {
    const lowerKey = normalizeSoKey(key)
    if (lowerKey === 'id' || lowerKey === 'createdby') return
    if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) return
    if (
      typeof isAuditField === 'function' &&
      isAuditField(key) &&
      lowerKey !== 'createddate' &&
      lowerKey !== 'modifiedby' &&
      lowerKey !== 'modifieddate'
    ) {
      return
    }
    const nextVal = serializeSoScalarValue(key, val, {
      payload: sanitized,
      serializeTime,
      getFieldType,
      numericAsNumber: true
    })
    if (nextVal !== undefined) {
      scalar[key] = nextVal
    }
  })

  const attachedFiles = collectSelectedCreateFiles(files, formValues, removed)
  if (attachedFiles.length === 0) {
    return scalar
  }

  const form = new FormData()
  Object.entries(scalar).forEach(([key, val]) => appendFormScalar(form, key, val))
  attachedFiles.forEach(({ slot, blob, filename }) => {
    form.append(slot.key, blob, filename)
  })
  return form
}

// /**
//  * Build partial PATCH /api/v2/ServiceOrders/{id} body: sends changed scalar fields and explicit
//  * delete flags, omitting unchanged photo slots and only using FormData when new files are attached.
//  */
// export function buildServiceOrderPatchRequest({
//   payload = {},
//   files = {},
//   removed = {},
//   serializeTime = null,
//   getFieldType = null,
//   isAuditField = null
// } = {}) {
//   const scalar = {}
//
//   Object.entries(payload || {}).forEach(([key, val]) => {
//     const lowerKey = normalizeSoKey(key)
//     if (lowerKey === 'id' || lowerKey === 'createdby' || lowerKey === 'createddate') return
//     if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) return
//     if (
//       typeof isAuditField === 'function' &&
//       isAuditField(key) &&
//       lowerKey !== 'modifiedby' &&
//       lowerKey !== 'modifieddate'
//     ) {
//       return
//     }
//     const nextVal = serializeSoScalarValue(key, val, {
//       payload,
//       serializeTime,
//       getFieldType,
//       numericAsNumber: true
//     })
//     if (nextVal !== undefined) {
//       scalar[key] = nextVal
//     }
//   })
//
//   const newFiles = []
//   for (const slot of SERVICE_ORDER_IMAGE_SLOTS) {
//     const isRemoved = Boolean(lookupSoMapValue(removed, slot.key, slot.formKey))
//     const selected = lookupSoMapValue(files, slot.key, slot.formKey)
//     if (isFileOrBlob(selected) && !isRemoved) {
//       newFiles.push({ slot, blob: selected, filename: selected.name || slot.fallbackFileName })
//       continue
//     }
//     if (isRemoved) {
//       scalar[slot.deleteKey] = true
//     }
//   }
//
//   if (newFiles.length === 0) {
//     return scalar
//   }
//
//   const form = new FormData()
//   Object.entries(scalar).forEach(([key, val]) => appendFormScalar(form, key, val))
//   newFiles.forEach(({ slot, blob, filename }) => {
//     form.append(slot.key, blob, filename)
//   })
//   return form
// }
// Gene - Dec, 13, 2026: diff against baseSnapshot so PATCH sends only changed fields and explicit null/empty clears
const isBlankScalar = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

const isSameScalar = (a, b) => {
  if (isBlankScalar(a) && isBlankScalar(b)) return true
  if (isBlankScalar(a) || isBlankScalar(b)) return false
  return String(a).trim() === String(b).trim()
}

/**
 * Build partial PATCH /api/v2/ServiceOrders/{id} body: sends changed scalar fields (against
 * optional baseSnapshot), explicit clear values, and delete flags, omitting unchanged photo slots
 * and only using FormData when new files are attached.
 */
export function buildServiceOrderPatchRequest({
  payload = {},
  baseSnapshot = null,
  files = {},
  removed = {},
  serializeTime = null,
  getFieldType = null,
  isAuditField = null
} = {}) {
  const scalar = {}
  const hasSnapshot = Boolean(baseSnapshot && typeof baseSnapshot === 'object')

  Object.entries(payload || {}).forEach(([key, val]) => {
    const lowerKey = normalizeSoKey(key)
    if (lowerKey === 'id' || lowerKey === 'createdby' || lowerKey === 'createddate') return
    if (SERVICE_ORDER_PHOTO_KEYS.has(lowerKey)) return
    if (
      typeof isAuditField === 'function' &&
      isAuditField(key) &&
      lowerKey !== 'modifiedby' &&
      lowerKey !== 'modifieddate'
    ) {
      return
    }
    const nextVal = serializeSoScalarValue(key, val, {
      payload,
      serializeTime,
      getFieldType,
      numericAsNumber: true
    })

    if (!hasSnapshot) {
      if (nextVal !== undefined) {
        scalar[key] = nextVal
      }
      return
    }

    if (lowerKey === 'modifiedby' || lowerKey === 'useremail') {
      if (nextVal !== undefined) {
        scalar[key] = nextVal
      }
      return
    }

    const prevVal = serializeSoScalarValue(key, baseSnapshot[key], {
      payload: baseSnapshot,
      serializeTime,
      getFieldType,
      numericAsNumber: true
    })
    if (isSameScalar(prevVal, nextVal)) {
      return
    }

    if (!isBlankScalar(prevVal) && isBlankScalar(nextVal)) {
      const fieldType = typeof getFieldType === 'function' ? getFieldType(key) : ''
      const isNullableDateOrNum =
        fieldType === 'date' ||
        fieldType === 'time' ||
        SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey)
      scalar[key] = isNullableDateOrNum ? null : ''
      return
    }

    if (nextVal !== undefined) {
      scalar[key] = nextVal
    }
  })

  const newFiles = []
  for (const slot of SERVICE_ORDER_IMAGE_SLOTS) {
    const isRemoved = Boolean(lookupSoMapValue(removed, slot.key, slot.formKey))
    const selected = lookupSoMapValue(files, slot.key, slot.formKey)
    if (isFileOrBlob(selected) && !isRemoved) {
      newFiles.push({ slot, blob: selected, filename: selected.name || slot.fallbackFileName })
      continue
    }
    if (isRemoved) {
      scalar[slot.deleteKey] = true
    }
  }

  if (newFiles.length === 0) {
    return scalar
  }

  const form = new FormData()
  Object.entries(scalar).forEach(([key, val]) => appendFormScalar(form, key, val))
  newFiles.forEach(({ slot, blob, filename }) => {
    form.append(slot.key, blob, filename)
  })
  return form
}

export function buildServiceOrderQuickStatusPatchPayload({
  record = {},
  statusKey = 'visitStatus',
  nextStatus,
  visitBy = undefined,
  visitRemarks = undefined,
  loggedInUserId = '',
  authUserEmail = '',
  currentUserEmail = ''
} = {}) {
  const targetKey = String(statusKey || 'visitStatus').trim() || 'visitStatus'
  const userEmail = String(authUserEmail || record?.userEmail || currentUserEmail || '').trim()
  const patch = {
    [targetKey]: nextStatus
  }
  if (visitBy !== undefined && visitBy !== null && String(visitBy).trim() !== '') {
    patch.visitBy = String(visitBy).trim().slice(0, 100)
  }
  if (visitRemarks !== undefined && visitRemarks !== null && String(visitRemarks).trim() !== '') {
    patch.visitRemarks = String(visitRemarks).trim().slice(0, 1000)
  }
  if (loggedInUserId !== undefined && loggedInUserId !== null && String(loggedInUserId).trim() !== '') {
    patch.modifiedBy = String(loggedInUserId)
  }
  if (userEmail) {
    patch.userEmail = userEmail
  }
  return patch
}

const normalizeSummaryBuckets = (rawList) => {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter(item => item && item.key !== undefined && item.key !== null)
    .map(item => ({
      key: String(item.key).trim(),
      count: Number(item.count) || 0
    }))
    .filter(item => item.key !== '')
}

export function normalizeServiceOrderSummary(raw) {
  const d = unwrapApiPayload(raw)
  return {
    totalServiceOrders: Number(d?.totalServiceOrders ?? d?.totalCount ?? 0) || 0,
    bySupportStatus: normalizeSummaryBuckets(d?.bySupportStatus),
    byVisitStatus: normalizeSummaryBuckets(d?.byVisitStatus),
    byConcern: normalizeSummaryBuckets(d?.byConcern),
    byPriorityLevel: normalizeSummaryBuckets(d?.byPriorityLevel)
  }
}

export function getServiceOrderSummaryBucketCount(buckets, keyName) {
  const target = normalizeSoKey(keyName).replace(/\s+/g, '')
  const list = Array.isArray(buckets) ? buckets : []
  const match = list.find(b => normalizeSoKey(b?.key).replace(/\s+/g, '') === target)
  return match ? (Number(match.count) || 0) : 0
}

export function resolveServiceOrderCreateAssignees(payload = {}, {
  teamsById = null,
  teamsByEmail = null,
  usersByEmail = null
} = {}) {
  if (!payload || typeof payload !== 'object') return []
  if (Array.isArray(payload.assignees) && payload.assignees.length > 0) {
    return payload.assignees
  }

  const out = []
  const rawTeamId = Number(payload.assignedTeamId ?? payload.AssignedTeamId)
  if (Number.isFinite(rawTeamId) && rawTeamId > 0) {
    out.push({ assigneeType: 'TEAM', teamId: rawTeamId, isPrimary: true })
  }

  const emailRaw = String(payload.assignedEmail ?? payload.AssignedEmail ?? '').trim().toLowerCase()
  // if (emailRaw) {
  //   const matchedUser = usersByEmail instanceof Map ? usersByEmail.get(emailRaw) : null
  //   if (matchedUser && Number(matchedUser.id) > 0) {
  //     out.push({
  //       assigneeType: 'USER',
  //       userId: Number(matchedUser.id),
  //       isPrimary: out.length === 0
  //     })
  //   } else if (!rawTeamId && teamsByEmail instanceof Map && teamsByEmail.has(emailRaw)) {
  //     const matchedTeam = teamsByEmail.get(emailRaw)
  //     if (matchedTeam && Number(matchedTeam.id) > 0) {
  //       out.push({ assigneeType: 'TEAM', teamId: Number(matchedTeam.id), isPrimary: true })
  //     }
  //   }
  // }
  // Gene - Dec, 13, 2026: prefer team match over legacy user account when resolving assignedEmail
  if (emailRaw) {
    const matchedTeam = teamsByEmail instanceof Map ? teamsByEmail.get(emailRaw) : null
    const matchedUser = usersByEmail instanceof Map ? usersByEmail.get(emailRaw) : null
    if (!rawTeamId) {
      if (matchedTeam && Number(matchedTeam.id) > 0) {
        out.push({ assigneeType: 'TEAM', teamId: Number(matchedTeam.id), isPrimary: true })
      } else if (matchedUser && Number(matchedUser.id) > 0) {
        out.push({ assigneeType: 'USER', userId: Number(matchedUser.id), isPrimary: true })
      }
    } else if (!(matchedTeam && Number(matchedTeam.id) === rawTeamId)) {
      if (matchedUser && Number(matchedUser.id) > 0) {
        out.push({ assigneeType: 'USER', userId: Number(matchedUser.id), isPrimary: false })
      }
    }
  }

  return out
}

const withServiceOrderV2Headers = (data, config = {}) => {
  const mergedHeaders = {
    ...buildV2AuditHeaders(),
    ...(config && config.headers)
  }
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    delete mergedHeaders['Content-Type']
    delete mergedHeaders['content-type']
  }
  return {
    ...config,
    headers: mergedHeaders
  }
}

// Gene - Dec, 13, 2026: v2->v1 fallback helpers when production lacks v2 ServiceOrders write/images/summary routes (404/405)
const isV2EndpointUnavailable = (err) => {
  const s = Number(err?.status ?? err?.response?.status)
  return s === 404 || s === 405
}

const stripHelperConfig = (config = {}) => {
  if (!config || typeof config !== 'object') return {}
  const { v1Fallback: _v1Fallback, ...rest } = config
  return rest
}

const stripFormContentType = (config = {}) => {
  const cleanHeaders = { ...(config && config.headers) }
  delete cleanHeaders['Content-Type']
  delete cleanHeaders['content-type']
  return { ...config, headers: cleanHeaders }
}

const extractServiceOrderPayloadParts = (data) => {
  const scalars = {}
  const files = {}
  const removed = {}

  const handleEntry = (rawKey, rawVal) => {
    const norm = normalizeSoKey(rawKey)
    const deleteSlot = SERVICE_ORDER_IMAGE_SLOTS.find(s => normalizeSoKey(s.deleteKey) === norm)
    if (deleteSlot) {
      if (rawVal === true || String(rawVal).trim().toLowerCase() === 'true') {
        removed[deleteSlot.key] = true
      }
      return
    }
    const imgSlot = SERVICE_ORDER_IMAGE_SLOTS.find(s =>
      normalizeSoKey(s.key) === norm ||
      normalizeSoKey(s.formKey) === norm ||
      normalizeSoKey(s.legacyFileKey) === norm
    )
    if (imgSlot && isFileOrBlob(rawVal)) {
      files[imgSlot.key] = rawVal
      return
    }
    scalars[rawKey] = rawVal
  }

  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    for (const [rawKey, rawVal] of data.entries()) {
      handleEntry(rawKey, rawVal)
    }
    return { scalars, files, removed }
  }

  if (data && typeof data === 'object') {
    for (const [rawKey, rawVal] of Object.entries(data)) {
      handleEntry(rawKey, rawVal)
    }
  }
  return { scalars, files, removed }
}

/**
 * Service Orders — post-installation support, repair, and pullout visits.
 * Adheres strictly to REST conventions (/api/ServiceOrders).
 */
export const ServiceOrderService = {
  // async getServiceOrders() {
  //   const res = await apiClient.get('/ServiceOrders')
  //   const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])
  //   return list.map(normalizeServiceOrder)
  // },
  // Gene - Dec, 12, 2026: allow optional filter params/config on v1 list for on-demand full exports
  async getServiceOrders(params = undefined, config = {}) {
    const reqConfig = params ? { ...config, params } : config
    const res = await apiClient.get('/ServiceOrders', reqConfig)
    const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : [])
    return list.map(normalizeServiceOrder)
  },
  // Gene - Dec, 12, 2026: fetch paginated ServiceOrders and counts from /api/v2/ServiceOrders
  async getServiceOrdersPaged(params = {}, config = {}) {
    const res = await apiClient.get('/v2/ServiceOrders', { ...config, params })
    const paged = parseV2PagedResponse(res)
    return {
      ...paged,
      items: paged.items.map(normalizeServiceOrder)
    }
  },
  async getServiceOrderCount(params = {}, config = {}) {
    const res = await apiClient.get('/v2/ServiceOrders', {
      ...config,
      params: { ...(params || {}), pageNumber: 1, pageSize: 1 }
    })
    return parseV2PagedResponse(res).totalCount
  },
  // async getServiceOrderById(id) {
  //   const res = await apiClient.get(`/ServiceOrders/${id}`)
  //   const record = res?.data || res
  //   return normalizeServiceOrder(record)
  // },
  // Gene - Dec, 12, 2026: read single ServiceOrder from /api/v2/ServiceOrders/{id}
  async getServiceOrderById(id, config = {}) {
    const res = await apiClient.get(`/v2/ServiceOrders/${id}`, config)
    const record = res?.data || res
    return normalizeServiceOrder(record)
  },
  // // Gene - Nov 5, 2026: Added getServiceOrderImage(id) to fetch Service Order photos from GET /api/ServiceOrders/{id}/GetServiceOrderImage
  // getServiceOrderImage(id) {
  //   return apiClient.get(`/ServiceOrders/${id}/GetServiceOrderImage`)
  // },
  // // Gene - Dec, 13, 2026: read Service Order images from v2 /api/v2/ServiceOrders/{id}/images
  // getServiceOrderImages(id, config = {}) {
  //   return apiClient.get(`/v2/ServiceOrders/${id}/images`, config)
  // },
  // getServiceOrderImage(id, config = {}) {
  //   return this.getServiceOrderImages(id, config)
  // },
  // // Gene - Dec, 13, 2026: read aggregate Service Order KPIs from /api/v2/ServiceOrders/summary
  // async getServiceOrderSummary(params = {}, config = {}) {
  //   const res = await apiClient.get('/v2/ServiceOrders/summary', { ...config, params })
  //   return normalizeServiceOrderSummary(res)
  // },
  // // Gene - Dec, 13, 2026: create Service Order via /api/v2/ServiceOrders (JSON or multipart FormData) with v2 audit headers
  // createServiceOrder(data, config = {}) {
  //   return apiClient.post('/v2/ServiceOrders', data, withServiceOrderV2Headers(data, config))
  // },
  // // Gene - Dec, 13, 2026: partial update via PATCH /api/v2/ServiceOrders/{id} preserving omitted fields & images
  // patchServiceOrder(id, data, config = {}) {
  //   return apiClient.patch(`/v2/ServiceOrders/${id}`, data, withServiceOrderV2Headers(data, config))
  // },
  // Gene - Dec, 13, 2026: try v2 images/summary/create/patch first and fall back to v1 on 404/405 for older backends
  /**
   * Fetch Service Order image slots from v2 (fileContents, url, or null per slot),
   * falling back to v1 GetServiceOrderImage on 404/405.
   * @param {string|number} id
   * @param {Object} [config]
   */
  async getServiceOrderImages(id, config = {}) {
    try {
      return await apiClient.get(`/v2/ServiceOrders/${id}/images`, config)
    } catch (err) {
      if (!isV2EndpointUnavailable(err)) throw err
      return await apiClient.get(`/ServiceOrders/${id}/GetServiceOrderImage`, config)
    }
  },
  getServiceOrderImage(id, config = {}) {
    return this.getServiceOrderImages(id, config)
  },
  async getServiceOrderSummary(params = {}, config = {}) {
    try {
      const res = await apiClient.get('/v2/ServiceOrders/summary', { ...config, params })
      return normalizeServiceOrderSummary(res)
    } catch (err) {
      if (!isV2EndpointUnavailable(err)) throw err
      const baseParams = params && typeof params === 'object' ? { ...params } : {}
      const queries = [
        ['total', baseParams],
        ['forVisit', { ...baseParams, supportStatus: 'For Visit' }],
        ['resolved', { ...baseParams, supportStatus: 'Resolved' }],
        ['done', { ...baseParams, visitStatus: 'Done' }],
        ['reschedule', { ...baseParams, visitStatus: 'Reschedule' }],
        ['failed', { ...baseParams, visitStatus: 'Failed' }],
        ['inprogress', { ...baseParams, visitStatus: 'inprogress' }],
        ['scheduled', { ...baseParams, visitStatus: 'Scheduled' }],
        ['dispatched', { ...baseParams, visitStatus: 'Dispatched' }]
      ]
      const settled = await Promise.allSettled(
        queries.map(([, qParams]) => this.getServiceOrderCount(qParams, config))
      )
      const totalRes = settled[0]
      if (!totalRes || totalRes.status !== 'fulfilled') {
        throw err
      }
      const counts = {}
      queries.forEach(([key], idx) => {
        const resItem = settled[idx]
        counts[key] = resItem?.status === 'fulfilled' ? (Number(resItem.value) || 0) : 0
      })
      const knownVisitTotal =
        counts.done +
        counts.reschedule +
        counts.failed +
        counts.inprogress +
        counts.scheduled +
        counts.dispatched
      const unassigned = Math.max(0, counts.total - knownVisitTotal)

      return normalizeServiceOrderSummary({
        totalServiceOrders: counts.total,
        bySupportStatus: [
          { key: 'For Visit', count: counts.forVisit },
          { key: 'Resolved', count: counts.resolved }
        ],
        byVisitStatus: [
          { key: 'Unassigned', count: unassigned },
          { key: 'Done', count: counts.done },
          { key: 'Failed', count: counts.failed },
          { key: 'Reschedule', count: counts.reschedule },
          { key: 'inprogress', count: counts.inprogress },
          { key: 'Scheduled', count: counts.scheduled },
          { key: 'Dispatched', count: counts.dispatched }
        ],
        byConcern: [],
        byPriorityLevel: []
      })
    }
  },
  /**
   * @param {import('../models/types').CreateServiceOrderRequest|FormData} data
   * @param {Object} [config]
   */
  async createServiceOrder(data, config = {}) {
    const reqConfig = stripHelperConfig(config)
    try {
      return await apiClient.post('/v2/ServiceOrders', data, withServiceOrderV2Headers(data, reqConfig))
    } catch (err) {
      if (!isV2EndpointUnavailable(err)) throw err
      const { scalars, files } = extractServiceOrderPayloadParts(data)
      const v1Json = sanitizeServiceOrderCreatePayload(scalars)
      delete v1Json.assignedTeamId
      delete v1Json.AssignedTeamId
      if (!v1Json.createdDate) v1Json.createdDate = new Date().toISOString()
      if (!v1Json.modifiedDate) v1Json.modifiedDate = v1Json.createdDate

      const created = await apiClient.post('/ServiceOrders', v1Json, reqConfig)
      if (Object.keys(files).length > 0) {
        const createdObj = unwrapApiPayload(created)
        const createdId = createdObj?.id ?? createdObj?.Id ?? createdObj?.ID
        if (createdId) {
          try {
            const v1Form = buildServiceOrderMultipartFormData({
              payload: {
                ...v1Json,
                id: createdId,
                createdDate: createdObj?.createdDate || v1Json.createdDate,
                modifiedDate: new Date().toISOString()
              },
              files,
              removed: {},
              existingImages: {}
            })
            await apiClient.put(`/ServiceOrders/${createdId}`, v1Form, stripFormContentType(reqConfig))
          } catch (imgErr) {
            console.warn('[ServiceOrderService] Follow-up v1 image upload after create failed:', imgErr)
            if (created && typeof created === 'object') {
              Object.defineProperty(created, '_v1ImageUploadError', {
                value: imgErr,
                enumerable: false,
                configurable: true
              })
            }
            config?.v1Fallback?.onImageUploadWarning?.(imgErr)
          }
        }
      }
      return created
    }
  },
  /**
   * @param {string|number} id
   * @param {import('../models/types').UpdateServiceOrderRequest|FormData} data
   * @param {Object} [config]
   */
  async patchServiceOrder(id, data, config = {}) {
    const reqConfig = stripHelperConfig(config)
    try {
      return await apiClient.patch(`/v2/ServiceOrders/${id}`, data, withServiceOrderV2Headers(data, reqConfig))
    } catch (err) {
      if (!isV2EndpointUnavailable(err)) throw err
      const { scalars, files, removed } = extractServiceOrderPayloadParts(data)
      let currentRecord = null
      try {
        currentRecord = await this.getServiceOrderById(id, {
          ...reqConfig,
          params: { ...(reqConfig.params || {}), fresh: true }
        })
      } catch {
        currentRecord = config?.v1Fallback?.baseRecord || null
      }
      if (!currentRecord || typeof currentRecord !== 'object') {
        throw err
      }

      let normalizedExisting = {}
      try {
        const imgRes = await this.getServiceOrderImages(id, reqConfig)
        normalizedExisting = normalizeServiceOrderImagesResponse(imgRes)
      } catch {
        normalizedExisting = {}
      }
      for (const slot of SERVICE_ORDER_IMAGE_SLOTS) {
        if (!normalizedExisting[slot.key]) {
          const recVal = lookupSoMapValue(currentRecord, slot.key, slot.formKey)
          if (typeof recVal === 'string' && recVal.startsWith('data:image/')) {
            normalizedExisting[slot.key] = recVal
          }
        }
      }

      const mergedPayload = {
        ...currentRecord,
        ...scalars,
        id,
        modifiedDate: scalars.modifiedDate || new Date().toISOString()
      }
      if (
        currentRecord.createdDate !== undefined &&
        currentRecord.createdDate !== null &&
        String(currentRecord.createdDate).trim() !== '' &&
        !String(currentRecord.createdDate).trim().startsWith('0001-01-01')
      ) {
        mergedPayload.createdDate = currentRecord.createdDate
      }
      delete mergedPayload.assignedTeamId
      delete mergedPayload.AssignedTeamId
      delete mergedPayload.assignees
      delete mergedPayload.createdBy
      delete mergedPayload.CreatedBy

      Object.keys(scalars).forEach((key) => {
        if (scalars[key] === null) {
          const lowerKey = normalizeSoKey(key)
          mergedPayload[key] = SERVICE_ORDER_NUMERIC_OR_DATE_KEYS.has(lowerKey) ? null : ''
        }
      })

      const v1Form = buildServiceOrderMultipartFormData({
        payload: mergedPayload,
        files,
        removed,
        existingImages: normalizedExisting,
        isAuditField: (k) => ['createdby', 'rowversion', 'timestamp'].includes(normalizeSoKey(k))
      })
      return await apiClient.put(`/ServiceOrders/${id}`, v1Form, stripFormContentType(reqConfig))
    }
  },
  updateServiceOrder(id, data, config = {}) {
    return this.patchServiceOrder(id, data, config)
  },
  deleteServiceOrder(id) {
    return apiClient.delete(`/ServiceOrders/${id}`)
  }
}

export default ServiceOrderService
