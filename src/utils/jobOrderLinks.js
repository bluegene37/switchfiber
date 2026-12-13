// Gene - Dec, 13, 2026: pure lookup, matching, date-window, and route helpers for Job Order -> Application & Subscriber links
import { normalizeRadiusUserRow } from './radiusUserNormalizer.js'
import { formatLocalYmd } from './formatters.js'

const MS_PER_DAY = 86400000

const normalizeToken = (val) =>
  String(val ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '')

const isEmptyOrSentinel = (val) => {
  if (val === null || val === undefined) return true
  const str = String(val).trim()
  return str === '' || str.toLowerCase() === 'null' || str.startsWith('0001-01-01')
}

const cleanValue = (val) => (isEmptyOrSentinel(val) ? '' : String(val).trim())

const pickFirstClean = (obj, keys = []) => {
  if (!obj || typeof obj !== 'object') return ''
  for (const key of keys) {
    const cleaned = cleanValue(obj[key])
    if (cleaned) return cleaned
  }
  return ''
}

const parseValidDate = (raw) => {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null
    const year = raw.getFullYear()
    return year >= 2000 && year <= 2100 ? raw : null
  }
  const str = cleanValue(raw)
  if (!str) return null

  const ymd = str.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const parsed = ymd
    ? new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]), 0, 0, 0, 0)
    : new Date(str)

  if (Number.isNaN(parsed.getTime())) return null
  const year = parsed.getFullYear()
  return year >= 2000 && year <= 2100 ? parsed : null
}

const extractListItems = (res) => {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.data?.items)) return res.data.items
  if (Array.isArray(res?.data)) return res.data
  return []
}

const unwrapRecordPayload = (res) => {
  let payload = res
  if (payload && typeof payload === 'object' && !Array.isArray(payload) && payload.data && typeof payload.data === 'object') {
    payload = payload.data
  }
  if (Array.isArray(payload)) {
    payload = payload[0] || null
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  return Object.keys(payload).length > 0 ? payload : null
}

/**
 * Extract normalized Application and Subscriber link keys from a Job Order record.
 */
export function getJobOrderLinkKeys(jobOrder) {
  if (!jobOrder || typeof jobOrder !== 'object') {
    return {
      jobOrderId: '',
      applicationId: '',
      accountNo: '',
      username: '',
      status: '',
      isActivated: false,
      rowKey: '',
      hasApplicationLink: false,
      hasSubscriberLink: false
    }
  }

  const jobOrderId = pickFirstClean(jobOrder, ['id', 'Id', 'ID'])
  const applicationId = pickFirstClean(jobOrder, ['applicationId', 'applicationIdValue', 'applicationid'])
  const accountNo = pickFirstClean(jobOrder, ['accountNo', 'accountNumber', 'accountno'])
  const username = pickFirstClean(jobOrder, ['username', 'name'])
  const status = pickFirstClean(jobOrder, ['status', 'Status'])
  const isActivated = normalizeToken(status) === 'activated'
  const rowKey = jobOrderId || applicationId || accountNo || username

  return {
    jobOrderId,
    applicationId,
    accountNo,
    username,
    status,
    isActivated,
    rowKey,
    hasApplicationLink: Boolean(applicationId),
    hasSubscriberLink: Boolean(accountNo || (isActivated && username))
  }
}

/**
 * Build a +/-1 day YYYY-MM-DD date window covering an Application (with Job Order fallback dates).
 */
export function extractApplicationDateWindow(application, fallbackJobOrder = null) {
  const collectTimestamps = (fields = []) => {
    const out = []
    for (const raw of fields) {
      const parsed = parseValidDate(raw)
      if (parsed) out.push(parsed.getTime())
    }
    return out
  }

  let timestamps = application && typeof application === 'object'
    ? collectTimestamps([
      application.dateTime,
      application.timestamp,
      application.createdDate,
      application.modifiedDate
    ])
    : []

  if (timestamps.length === 0 && fallbackJobOrder && typeof fallbackJobOrder === 'object') {
    timestamps = collectTimestamps([
      fallbackJobOrder.timestamp,
      fallbackJobOrder.createdDate
    ])
  }

  if (timestamps.length === 0) return null

  const minDate = new Date(Math.min(...timestamps) - MS_PER_DAY)
  const maxDate = new Date(Math.max(...timestamps) + MS_PER_DAY)

  return {
    dateFrom: formatLocalYmd(minDate),
    dateTo: formatLocalYmd(maxDate)
  }
}

/**
 * Pick the exact Application matching a Job Order's `applicationId`, rejecting partial hits.
 */
export function pickBestApplicationForJobOrder(applications = [], jobOrderOrKeys = {}) {
  if (!Array.isArray(applications) || applications.length === 0) return null

  const targetAppId = getJobOrderLinkKeys(jobOrderOrKeys).applicationId.toLowerCase()
  if (!targetAppId) return null

  const matches = []
  for (const app of applications) {
    if (!app || typeof app !== 'object') continue
    const canonicalId = pickFirstClean(app, ['applicationid', 'applicationId', 'applicationIdValue']).toLowerCase()
    const rowId = pickFirstClean(app, ['id', 'Id', 'ID']).toLowerCase()

    let tier = 0
    if (canonicalId && canonicalId === targetAppId) {
      tier = 2
    } else if (rowId && rowId === targetAppId) {
      tier = 1
    }

    if (tier > 0) {
      matches.push({
        app,
        tier,
        numericId: Number(app.id ?? app.Id ?? app.ID) || 0
      })
    }
  }

  if (matches.length === 0) return null

  matches.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier
    return b.numericId - a.numericId
  })

  return matches[0].app
}

/**
 * Build the Vue Router target for `/application` with `search`, `locateApplicationId`, and date bounds.
 */
export function buildJobOrderApplicationRoute(application, jobOrder = null) {
  const hasAppObj = Boolean(application && typeof application === 'object')
  const hasJoObj = Boolean(jobOrder && typeof jobOrder === 'object')
  if (!hasAppObj && !hasJoObj) return null

  const appLookupId =
    pickFirstClean(application, ['applicationid', 'applicationId', 'applicationIdValue']) ||
    pickFirstClean(jobOrder, ['applicationId', 'applicationIdValue', 'applicationid']) ||
    pickFirstClean(application, ['id', 'Id', 'ID'])

  if (!appLookupId) return null

  const dateWindow = extractApplicationDateWindow(application, jobOrder)

  return {
    path: '/application',
    query: {
      search: appLookupId,
      locateApplicationId: appLookupId,
      ...(dateWindow ? { dateFrom: dateWindow.dateFrom, dateTo: dateWindow.dateTo } : {})
    }
  }
}

/**
 * Resolve a Job Order's linked Application by ID first, then paged search fallback.
 */
export async function findApplicationForJobOrder(jobOrder, { fetchApplicationById, fetchApplicationsPaged } = {}) {
  const keys = getJobOrderLinkKeys(jobOrder)
  if (!keys.applicationId) {
    return {
      application: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    }
  }

  let lastNon404Error = null

  if (typeof fetchApplicationById === 'function') {
    try {
      const res = await fetchApplicationById(keys.applicationId)
      const obj = unwrapRecordPayload(res)
      if (obj) {
        return {
          application: obj,
          matchedBy: 'id',
          reason: 'found',
          lookupKey: keys.applicationId
        }
      }
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status !== 404) {
        lastNon404Error = err
      }
    }
  }

  if (typeof fetchApplicationsPaged === 'function') {
    try {
      const res = await fetchApplicationsPaged({
        pageNumber: 1,
        pageSize: 10,
        sortBy: 'id',
        sortDir: 'desc',
        search: keys.applicationId
      })
      const match = pickBestApplicationForJobOrder(extractListItems(res), keys)
      if (match) {
        return {
          application: match,
          matchedBy: 'search',
          reason: 'found',
          lookupKey: keys.applicationId
        }
      }
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status !== 404) {
        lastNon404Error = err
      }
    }
  }

  if (lastNon404Error) {
    throw lastNon404Error
  }

  return {
    application: null,
    matchedBy: null,
    reason: 'not_found',
    lookupKey: keys.applicationId
  }
}

/**
 * Pick the exact Subscriber (RadiusUser) matching a Job Order, rejecting partial hits.
 */
export function pickBestSubscriberForJobOrder(subscribers = [], jobOrderOrKeys = {}) {
  if (!Array.isArray(subscribers) || subscribers.length === 0) return null

  const keys = getJobOrderLinkKeys(jobOrderOrKeys)
  const acctLower = keys.accountNo.toLowerCase()
  const userLower = keys.username.toLowerCase()
  if (!acctLower && !userLower) return null

  const candidates = []
  for (const rawRow of subscribers) {
    if (!rawRow || typeof rawRow !== 'object') continue
    const flat = (rawRow.radiusUser || rawRow.billingDetails)
      ? normalizeRadiusUserRow(rawRow)
      : { ...rawRow }

    const rowAcct = pickFirstClean(flat, ['accountNo', 'accountNumber', 'accountno']).toLowerCase()
    const rowUser = pickFirstClean(flat, ['username', 'name']).toLowerCase()

    let tier = 0
    if (acctLower && rowAcct && rowAcct === acctLower) {
      tier = 2
    } else if (userLower && rowUser && rowUser === userLower) {
      tier = 1
    }

    if (tier > 0) {
      candidates.push({
        flat,
        tier,
        hasAccountNo: rowAcct ? 1 : 0,
        isEnabled: flat.disabled ? 0 : 1,
        numericId: Number(flat.id ?? flat.Id ?? flat.ID) || 0
      })
    }
  }

  if (candidates.length === 0) return null

  candidates.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier
    if (b.hasAccountNo !== a.hasAccountNo) return b.hasAccountNo - a.hasAccountNo
    if (b.isEnabled !== a.isEnabled) return b.isEnabled - a.isEnabled
    return b.numericId - a.numericId
  })

  return candidates[0].flat
}

/**
 * Build the Vue Router target for `/subscribers` with `search` and `locateSubscriberKey`.
 */
export function buildJobOrderSubscriberRoute(subscriber, jobOrder = null) {
  const flat = subscriber && typeof subscriber === 'object'
    ? ((subscriber.radiusUser || subscriber.billingDetails) ? normalizeRadiusUserRow(subscriber) : subscriber)
    : {}
  const joKeys = jobOrder ? getJobOrderLinkKeys(jobOrder) : { accountNo: '', username: '' }

  const acct = pickFirstClean(flat, ['accountNo', 'accountNumber', 'accountno']) || joKeys.accountNo
  const user = pickFirstClean(flat, ['username', 'name']) || joKeys.username
  const lookupKey = acct || user

  if (!lookupKey) return null

  return {
    path: '/subscribers',
    query: {
      search: lookupKey,
      locateSubscriberKey: lookupKey
    }
  }
}

/**
 * Resolve a Job Order's linked Subscriber via `accountNo`, then `username`, then direct key lookup.
 */
export async function findSubscriberForJobOrder(jobOrder, { fetchRadiusUsersPaged, fetchRadiusUserByKey } = {}) {
  const keys = getJobOrderLinkKeys(jobOrder)
  if (!keys.accountNo && !keys.username) {
    return {
      subscriber: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    }
  }

  let lastNon404Error = null

  if (keys.accountNo && typeof fetchRadiusUsersPaged === 'function') {
    try {
      const res = await fetchRadiusUsersPaged({
        pageNumber: 1,
        pageSize: 10,
        accountNo: keys.accountNo
      })
      const match = pickBestSubscriberForJobOrder(extractListItems(res), keys)
      if (match) {
        return {
          subscriber: match,
          matchedBy: 'accountNo',
          reason: 'found',
          lookupKey: keys.accountNo
        }
      }
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status !== 404) {
        lastNon404Error = err
      }
    }
  }

  if (keys.username && typeof fetchRadiusUsersPaged === 'function') {
    try {
      const res = await fetchRadiusUsersPaged({
        pageNumber: 1,
        pageSize: 10,
        username: keys.username
      })
      const match = pickBestSubscriberForJobOrder(extractListItems(res), keys)
      if (match) {
        return {
          subscriber: match,
          matchedBy: 'username',
          reason: 'found',
          lookupKey: keys.username
        }
      }
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status !== 404) {
        lastNon404Error = err
      }
    }
  }

  if (typeof fetchRadiusUserByKey === 'function') {
    const candidateKey = keys.accountNo || keys.username
    try {
      const res = await fetchRadiusUserByKey(candidateKey)
      const obj = unwrapRecordPayload(res)
      if (obj) {
        const normalized = (obj.radiusUser || obj.billingDetails)
          ? normalizeRadiusUserRow(obj)
          : obj
        const validated = pickBestSubscriberForJobOrder([normalized], keys)
        if (validated) {
          return {
            subscriber: validated,
            matchedBy: 'key',
            reason: 'found',
            lookupKey: candidateKey
          }
        }
      }
    } catch (err) {
      const status = err?.status ?? err?.response?.status
      if (status !== 404) {
        lastNon404Error = err
      }
    }
  }

  if (lastNon404Error) {
    throw lastNon404Error
  }

  return {
    subscriber: null,
    matchedBy: null,
    reason: 'not_found',
    lookupKey: keys.accountNo || keys.username
  }
}
