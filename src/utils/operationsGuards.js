// Gene - Dec, 5, 2026: checks for coordinates, plant port/capacity conflicts, duplicate hardware/usernames, payments, promos, and inventory
import { normalizeStatusToken } from './applicationJobOrderAutomation.js'
import { formatLocalYmd } from './formatters.js'

const toTrimmed = (value) => (
  value !== null && value !== undefined ? String(value).trim() : ''
)

const normalizeEndpointKey = (endpoint) => (
  String(endpoint || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '').replace(/[-_]/g, '')
)

const INACTIVE_JOB_ORDER_TOKENS = new Set(['cancelled', 'canceled', 'failed'])
const INACTIVE_BILLING_TOKENS = new Set(['disconnected', 'cancelled', 'canceled'])

/**
 * Parse a "lat, lng" pair without rejecting swapped >90 latitudes so swapped checks still fire.
 */
export function parseLatLng(raw) {
  if (!raw) return null
  if (typeof raw === 'object') {
    const lat = Number(raw.lat ?? raw.latitude)
    const lng = Number(raw.lng ?? raw.longitude ?? raw.lon)
    if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) {
      return { lat, lng }
    }
    if (Array.isArray(raw) && raw.length === 2) {
      const [a, b] = raw.map(Number)
      if (Number.isFinite(a) && Number.isFinite(b) && !(a === 0 && b === 0)) {
        return { lat: a, lng: b }
      }
    }
    return null
  }
  if (typeof raw !== 'string') return null
  const clean = raw.replace(/lat:|latitude:|lng:|longitude:|lon:/gi, '').trim()
  if (!clean) return null
  const parts = clean.split(/[,;\s]+/).map(p => Number(p.trim())).filter(n => !Number.isNaN(n))
  if (parts.length !== 2 || parts.some(n => !Number.isFinite(n))) return null
  if (parts[0] === 0 && parts[1] === 0) return null
  return { lat: parts[0], lng: parts[1] }
}

/**
 * Warn if GPS coordinates appear swapped (lng, lat) or outside Philippine bounds.
 */
export function evaluateCoordinateWarnings(rawCoords) {
  const str = toTrimmed(rawCoords)
  if (!str) return []

  const coords = parseLatLng(rawCoords)
  if (!coords) return []

  const { lat, lng } = coords
  if (lat >= 115 && lat <= 128 && lng >= 4 && lng <= 22) {
    return [{
      code: 'COORDS_SWAPPED',
      severity: 'warn',
      title: 'Coordinates look swapped',
      message: `"${lat}, ${lng}" looks like longitude, latitude. Put latitude first (e.g. ${lng}, ${lat}) so pins plot in the Philippines.`
    }]
  }

  if (lat < 4 || lat > 22 || lng < 115 || lng > 128) {
    return [{
      code: 'COORDS_OUTSIDE_PH',
      severity: 'warn',
      title: 'Coordinates outside the Philippines',
      message: `"${lat}, ${lng}" falls outside Philippine bounds and may be skipped or misplotted on maps.`
    }]
  }

  return []
}

const matchesMasterOption = (val, masterList = []) => {
  const wanted = toTrimmed(val).toLowerCase()
  if (!wanted) return true
  if (!Array.isArray(masterList) || masterList.length === 0) return true
  return masterList.some(item => {
    if (!item || typeof item !== 'object') return toTrimmed(item).toLowerCase() === wanted
    return [item.name, item.value, item.label, item.id]
      .some(c => c !== undefined && c !== null && toTrimmed(c).toLowerCase() === wanted)
  })
}

const buildPlantKeyParts = (rec) => {
  const lcp = toTrimmed(rec?.lcpId ?? rec?.lcp).toLowerCase()
  const nap = toTrimmed(rec?.napId ?? rec?.nap).toLowerCase()
  const port = toTrimmed(rec?.portId ?? rec?.port).toLowerCase()
  const lcpNapPort = toTrimmed(rec?.lcpnapportId ?? rec?.lcpNapPort).toLowerCase()
  return { lcp, nap, port, lcpNapPort }
}

/**
 * Check LCP/NAP master linking, coordinates, port double-booking, NAP capacity, modem SN, and PPPoE username conflicts.
 */
export function evaluatePlantConflicts({
  endpoint = '',
  form = {},
  excludeId = null,
  lcpNapLocations = [],
  lcps = [],
  naps = [],
  jobOrders = [],
  billingDetails = []
} = {}) {
  if (!form || typeof form !== 'object') return []
  const ep = normalizeEndpointKey(endpoint)
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''
  const warnings = []

  if (ep === 'lcpnaplocations' || ep === 'lcpnaplocation') {
    const lcpVal = toTrimmed(form.lcp)
    const napVal = toTrimmed(form.nap)
    if (lcpVal && Array.isArray(lcps) && lcps.length > 0 && !matchesMasterOption(lcpVal, lcps)) {
      warnings.push({
        code: 'LCP_UNLINKED_MASTER',
        severity: 'warn',
        title: 'LCP not in master list',
        message: `"${lcpVal}" does not match any record in LCPs. Map badges will show it as unlinked.`
      })
    }
    if (napVal && Array.isArray(naps) && naps.length > 0 && !matchesMasterOption(napVal, naps)) {
      warnings.push({
        code: 'NAP_UNLINKED_MASTER',
        severity: 'warn',
        title: 'NAP not in master list',
        message: `"${napVal}" does not match any record in NAPs. Map badges will show it as unlinked.`
      })
    }

    if (form.portTotal !== null && form.portTotal !== undefined && String(form.portTotal).trim() !== '') {
      const portTotal = Number(form.portTotal)
      if (Number.isFinite(portTotal) && portTotal <= 0) {
        warnings.push({
          code: 'PLANT_INVALID_PORT_TOTAL',
          severity: 'warn',
          title: 'Zero or negative Port Total',
          message: 'Port Total is 0 or negative, so NAP capacity checks will treat this box as full.'
        })
      }
    }

    warnings.push(...evaluateCoordinateWarnings(form.coordinates))
    return warnings
  }

  const isJobOrder = ep === 'joborders' || ep === 'joborder'
  const isBilling = ep === 'billingdetails' || ep === 'billingdetail' || ep === 'billing'
  if (!isJobOrder && !isBilling) return []

  warnings.push(...evaluateCoordinateWarnings(form.addressCoordinates ?? form.coordinates))

  const activeRecords = []
  for (const b of Array.isArray(billingDetails) ? billingDetails : []) {
    if (!b || typeof b !== 'object') continue
    const bStatus = normalizeStatusToken(b.status)
    if (INACTIVE_BILLING_TOKENS.has(bStatus)) continue
    const idStr = toTrimmed(b.id)
    if (isBilling && excludeStr && idStr === excludeStr) continue
    activeRecords.push({ ...b, _src: 'billing' })
  }
  for (const jo of Array.isArray(jobOrders) ? jobOrders : []) {
    if (!jo || typeof jo !== 'object') continue
    const joStatus = normalizeStatusToken(jo.status)
    if (INACTIVE_JOB_ORDER_TOKENS.has(joStatus)) continue
    const idStr = toTrimmed(jo.id)
    if (isJobOrder && excludeStr && idStr === excludeStr) continue
    activeRecords.push({ ...jo, _src: 'jo' })
  }

  const selfPlant = buildPlantKeyParts(form)
  if ((selfPlant.lcp && selfPlant.nap && selfPlant.port) || selfPlant.lcpNapPort) {
    const portClash = activeRecords.find(rec => {
      const other = buildPlantKeyParts(rec)
      if (selfPlant.lcp && selfPlant.nap && selfPlant.port && other.lcp && other.nap && other.port) {
        return other.lcp === selfPlant.lcp && other.nap === selfPlant.nap && other.port === selfPlant.port
      }
      return Boolean(selfPlant.lcpNapPort && other.lcpNapPort && other.lcpNapPort === selfPlant.lcpNapPort)
    })
    if (portClash) {
      const clashName = toTrimmed(portClash.fullName || [portClash.firstName, portClash.lastName].filter(Boolean).join(' ') || portClash.accountNo)
      warnings.push({
        code: 'PLANT_PORT_DOUBLE_BOOKED',
        severity: 'warn',
        title: 'Port already in use',
        message: `This LCP/NAP/Port is already assigned to ${clashName || (portClash.id ? `record #${portClash.id}` : 'another subscriber')}.`
      })
    }
  }

  if (selfPlant.lcp && selfPlant.nap && Array.isArray(lcpNapLocations) && lcpNapLocations.length > 0) {
    const site = lcpNapLocations.find(loc =>
      toTrimmed(loc?.lcp).toLowerCase() === selfPlant.lcp &&
      toTrimmed(loc?.nap).toLowerCase() === selfPlant.nap
    )
    const portTotal = Number(site?.portTotal)
    if (site && Number.isFinite(portTotal) && portTotal > 0) {
      const usedKeys = new Set()
      activeRecords.forEach(rec => {
        const other = buildPlantKeyParts(rec)
        if (other.lcp !== selfPlant.lcp || other.nap !== selfPlant.nap) return
        const uniqueSlot = other.port || other.lcpNapPort || toTrimmed(rec.accountNo).toLowerCase() || toTrimmed(rec.username).toLowerCase() || `${rec._src}:${rec.id}`
        usedKeys.add(uniqueSlot)
      })
      if (usedKeys.size >= portTotal) {
        warnings.push({
          code: 'PLANT_NAP_AT_CAPACITY',
          severity: 'warn',
          title: 'NAP box at port capacity',
          message: `${site.lcpnap || `${site.lcp} / ${site.nap}`} already has ${usedKeys.size} of ${portTotal} port(s) allocated.`
        })
      }
    }
  }

  const modemSn = toTrimmed(form.modemRouterSN ?? form.routerModemSn ?? form.routermodemsn).toLowerCase()
  if (modemSn) {
    const snClash = activeRecords.find(rec =>
      toTrimmed(rec.modemRouterSN ?? rec.routerModemSn ?? rec.routermodemsn).toLowerCase() === modemSn
    )
    if (snClash) {
      const owner = toTrimmed(snClash.fullName || [snClash.firstName, snClash.lastName].filter(Boolean).join(' ') || snClash.accountNo)
      warnings.push({
        code: 'DUPLICATE_MODEM_SN',
        severity: 'warn',
        title: 'Duplicate Modem / Router SN',
        message: `Serial "${toTrimmed(form.modemRouterSN ?? form.routerModemSn)}" is already used by ${owner || `record #${snClash.id}`}.`
      })
    }
  }

  const username = toTrimmed(form.username).toLowerCase()
  if (username) {
    const userClash = activeRecords.find(rec => toTrimmed(rec.username).toLowerCase() === username)
    if (userClash) {
      const owner = toTrimmed(userClash.fullName || [userClash.firstName, userClash.lastName].filter(Boolean).join(' ') || userClash.accountNo)
      warnings.push({
        code: 'DUPLICATE_RADIUS_USERNAME',
        severity: 'warn',
        title: 'Duplicate PPPoE / RADIUS username',
        message: `Username "${toTrimmed(form.username)}" is already assigned to ${owner || `record #${userClash.id}`}.`
      })
    }
  }

  return warnings
}

/**
 * Warn on zero/negative amounts, duplicate reference/OR numbers, same-day double-postings, and unknown accounts.
 */
export function evaluatePaymentWarnings({
  form = {},
  payments = [],
  billingDetails = [],
  excludeId = null
} = {}) {
  if (!form || typeof form !== 'object') return []
  const warnings = []
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''
  const rows = Array.isArray(payments) ? payments : []

  const rawAmt = form.receivedPayment
  let numAmt = null
  if (rawAmt !== null && rawAmt !== undefined && String(rawAmt).trim() !== '' && !(rawAmt instanceof Date)) {
    const parsed = Number(String(rawAmt).replace(/[^0-9.-]/g, ''))
    if (Number.isFinite(parsed)) {
      numAmt = parsed
      if (parsed <= 0) {
        warnings.push({
          code: 'PAYMENT_NON_POSITIVE',
          severity: 'warn',
          title: 'Zero or negative payment amount',
          message: `Paid amount is ${parsed}. Verify this is intentional before saving.`
        })
      }
    }
  }

  const refNo = toTrimmed(form.referenceNo).toLowerCase()
  const orNo = toTrimmed(form.orNo).toLowerCase()
  const acctNo = toTrimmed(form.accountNo).toLowerCase()
  const payYmd = formatLocalYmd(form.paymentDate)

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    if (excludeStr && toTrimmed(row.id) === excludeStr) continue

    const rowRef = toTrimmed(row.referenceNo).toLowerCase()
    const rowOr = toTrimmed(row.orNo).toLowerCase()
    if ((refNo && rowRef && rowRef === refNo) || (orNo && rowOr && rowOr === orNo)) {
      warnings.push({
        code: 'PAYMENT_DUPLICATE_REF',
        severity: 'warn',
        title: 'Duplicate Reference / OR #',
        message: `Payment #${row.id ?? '?'} already uses the same ${refNo && rowRef === refNo ? 'Reference #' : 'OR #'}.`
      })
      break
    }
  }

  if (acctNo && numAmt !== null && numAmt > 0 && payYmd) {
    const doublePost = rows.find(row => {
      if (!row || typeof row !== 'object') return false
      if (excludeStr && toTrimmed(row.id) === excludeStr) return false
      if (toTrimmed(row.accountNo).toLowerCase() !== acctNo) return false
      const rowAmt = Number(String(row.receivedPayment ?? '').replace(/[^0-9.-]/g, ''))
      if (!Number.isFinite(rowAmt) || rowAmt !== numAmt) return false
      return formatLocalYmd(row.paymentDate) === payYmd
    })
    if (doublePost) {
      warnings.push({
        code: 'PAYMENT_POSSIBLE_DOUBLE_POST',
        severity: 'warn',
        title: 'Possible duplicate payment',
        message: `Account #${toTrimmed(form.accountNo)} already has a payment of ${numAmt} on ${payYmd} (Record #${doublePost.id ?? '?'}).`
      })
    }
  }

  if (acctNo && Array.isArray(billingDetails) && billingDetails.length > 0) {
    const known = billingDetails.some(b =>
      toTrimmed(b?.accountNo ?? b?.accountNumber ?? b?.value).toLowerCase() === acctNo
    )
    if (!known) {
      warnings.push({
        code: 'PAYMENT_UNKNOWN_ACCOUNT',
        severity: 'warn',
        title: 'Unrecognized Account #',
        message: `Account # "${toTrimmed(form.accountNo)}" was not found in Billing Details.`
      })
    }
  }

  return warnings
}

/**
 * Warn on inverted DiscountType date ranges, inactive/expired discount types, and duplicate promo codes.
 */
export function evaluatePromoAndDiscountWarnings({
  endpoint = '',
  form = {},
  discountTypes = [],
  promotions = [],
  excludeId = null,
  now = new Date()
} = {}) {
  if (!form || typeof form !== 'object') return []
  const ep = normalizeEndpointKey(endpoint)
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''
  const warnings = []

  if (ep === 'discounttypes' || ep === 'discounttype') {
    if (form.startDate && form.endDate) {
      const start = new Date(form.startDate)
      const end = new Date(form.endDate)
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end.getTime() < start.getTime()) {
        warnings.push({
          code: 'DISCOUNT_INVALID_DATE_RANGE',
          severity: 'warn',
          title: 'End Date is earlier than Start Date',
          message: 'End Date comes before Start Date, so this discount will always evaluate as invalid or expired.'
        })
      }
    }
    return warnings
  }

  const isPromo = ep === 'promotions' || ep === 'promotion' || ep === 'promos' || ep === 'promo'
  const isDiscount = ep === 'discounts' || ep === 'discount'
  if (!isPromo && !isDiscount) return []

  const selectedTypeId = toTrimmed(form.discountTypeId ?? form.discounttype_id ?? form.discountId)
  if (selectedTypeId && Array.isArray(discountTypes) && discountTypes.length > 0) {
    const dt = discountTypes.find(d =>
      toTrimmed(d?.id ?? d?.value) === selectedTypeId ||
      toTrimmed(d?.name).toLowerCase() === selectedTypeId.toLowerCase()
    )
    if (dt) {
      if (dt.isActive === false || String(dt.isActive ?? '').trim().toLowerCase() === 'false') {
        warnings.push({
          code: 'DISCOUNT_TYPE_INACTIVE',
          severity: 'warn',
          title: 'Selected Discount Type is inactive',
          message: `"${dt.name || selectedTypeId}" is currently marked inactive in Discount Types.`
        })
      }
      if (dt.endDate) {
        const end = new Date(dt.endDate)
        const refNow = now instanceof Date ? now : new Date(now)
        if (!Number.isNaN(end.getTime()) && end.getTime() < refNow.getTime()) {
          warnings.push({
            code: 'DISCOUNT_TYPE_EXPIRED',
            severity: 'warn',
            title: 'Selected Discount Type has expired',
            message: `"${dt.name || selectedTypeId}" ended on ${formatLocalYmd(end) || dt.endDate}.`
          })
        }
      }
    }
  }

  if (isPromo) {
    const promoCode = toTrimmed(form.promoCode).toLowerCase()
    if (promoCode && Array.isArray(promotions) && promotions.length > 0) {
      const clash = promotions.find(p => {
        if (!p || typeof p !== 'object') return false
        if (excludeStr && toTrimmed(p.id) === excludeStr) return false
        return toTrimmed(p.promoCode).toLowerCase() === promoCode
      })
      if (clash) {
        warnings.push({
          code: 'DUPLICATE_PROMO_CODE',
          severity: 'warn',
          title: 'Duplicate Promo Code',
          message: `Promo code "${toTrimmed(form.promoCode)}" is already used by Promotion #${clash.id ?? '?'}.`
        })
      }
    }
  }

  return warnings
}

/**
 * Warn on InventoryLogs stock overruns / non-positive qty and duplicate InventoryItem itemId.
 */
export function evaluateInventoryWarnings({
  endpoint = '',
  form = {},
  inventoryItems = [],
  excludeId = null
} = {}) {
  if (!form || typeof form !== 'object') return []
  const ep = normalizeEndpointKey(endpoint)
  const excludeStr = excludeId !== null && excludeId !== undefined ? toTrimmed(excludeId) : ''
  const warnings = []
  const items = Array.isArray(inventoryItems) ? inventoryItems : []

  if (ep === 'inventorylogs' || ep === 'inventorylog') {
    const rawQty = form.quantity
    const qty = (rawQty !== null && rawQty !== undefined && String(rawQty).trim() !== '') ? Number(rawQty) : null
    if (qty !== null && Number.isFinite(qty) && qty <= 0) {
      warnings.push({
        code: 'INVENTORY_NON_POSITIVE_QTY',
        severity: 'warn',
        title: 'Quantity must be positive',
        message: 'Inventory log quantity is 0 or negative.'
      })
    }

    const wantedItem = toTrimmed(form.itemId).toLowerCase()
    if (wantedItem && items.length > 0) {
      const matched = items.find(item =>
        toTrimmed(item?.itemId).toLowerCase() === wantedItem ||
        toTrimmed(item?.id).toLowerCase() === wantedItem ||
        toTrimmed(item?.name).toLowerCase() === wantedItem
      )
      if (!matched) {
        warnings.push({
          code: 'INVENTORY_UNKNOWN_ITEM',
          severity: 'warn',
          title: 'Item not found in inventory',
          message: `Item "${toTrimmed(form.itemId)}" does not match any record in Inventory Items.`
        })
      } else if (qty !== null && Number.isFinite(qty) && matched.quantity !== null && matched.quantity !== undefined) {
        const available = Number(matched.quantity)
        if (Number.isFinite(available) && qty > available) {
          warnings.push({
            code: 'INVENTORY_EXCEEDS_STOCK',
            severity: 'warn',
            title: 'Requested quantity exceeds stock',
            message: `Requested quantity (${qty}) exceeds available stock (${available}) for "${matched.name || matched.itemId}".`
          })
        }
      }
    }
    return warnings
  }

  if (ep === 'inventoryitem' || ep === 'inventoryitems') {
    const rawQty = form.quantity
    const qty = (rawQty !== null && rawQty !== undefined && String(rawQty).trim() !== '') ? Number(rawQty) : null
    if (qty !== null && Number.isFinite(qty) && qty < 0) {
      warnings.push({
        code: 'INVENTORY_NEGATIVE_STOCK',
        severity: 'warn',
        title: 'Negative stock quantity',
        message: 'Stock quantity cannot be negative.'
      })
    }

    const itemCode = toTrimmed(form.itemId).toLowerCase()
    if (itemCode && items.length > 0) {
      const clash = items.find(item => {
        if (!item || typeof item !== 'object') return false
        if (excludeStr && toTrimmed(item.id) === excludeStr) return false
        return toTrimmed(item.itemId).toLowerCase() === itemCode
      })
      if (clash) {
        warnings.push({
          code: 'INVENTORY_DUPLICATE_ITEM_ID',
          severity: 'warn',
          title: 'Duplicate Item ID',
          message: `Item ID "${toTrimmed(form.itemId)}" is already used by "${clash.name || `Item #${clash.id}`}".`
        })
      }
    }
  }

  return warnings
}
