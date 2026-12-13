// Gene - Dec, 13, 2026: helpers to match a Subscriber to a Job Order and build the /job-orders target link
import { normalizeRadiusUserRow } from './radiusUserNormalizer.js'
import { formatLocalYmd } from './formatters.js'

const MS_PER_DAY = 86400000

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

const parseValidJobOrderDate = (raw) => {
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

const getJobOrderStatusPriority = (jobOrder) => {
  const token = String(jobOrder?.status ?? jobOrder?.Status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  if (token === 'activated') return 3
  if (token === 'completed' || token === 'done') return 2
  if (token === 'cancelled' || token === 'canceled' || token === 'failed') return 0
  return 1
}

const getLatestJobOrderTimestamp = (jobOrder) => {
  if (!jobOrder || typeof jobOrder !== 'object') return 0
  const dateFields = [
    jobOrder.dateInstalled,
    jobOrder.installationDate,
    jobOrder.modifiedDate,
    jobOrder.createdDate,
    jobOrder.timestamp
  ]
  let latest = 0
  for (const raw of dateFields) {
    const parsed = parseValidJobOrderDate(raw)
    if (parsed) {
      const ts = parsed.getTime()
      if (ts > latest) latest = ts
    }
  }
  return latest
}

/**
 * Extract normalized lookup keys (`accountNo`, `username`, `fullName`, `rowKey`, `hasLookupKey`)
 * from either a composite `{ radiusUser, billingDetails }` or flattened Subscriber record.
 */
export function getSubscriberJobOrderKeys(subscriber) {
  if (!subscriber || typeof subscriber !== 'object') {
    return {
      accountNo: '',
      username: '',
      fullName: '',
      rowKey: '',
      hasLookupKey: false
    }
  }

  const flat = (subscriber.radiusUser || subscriber.billingDetails)
    ? normalizeRadiusUserRow(subscriber)
    : subscriber

  const accountNo = pickFirstClean(flat, ['accountNo', 'accountNumber', 'accountno'])
  const username = pickFirstClean(flat, ['username', 'name'])
  const fullName = pickFirstClean(flat, ['fullName', 'fullname'])
  const fallbackId = cleanValue(flat.id)
  const rowKey = accountNo || username || fallbackId

  return {
    accountNo,
    username,
    fullName,
    rowKey,
    hasLookupKey: Boolean(accountNo || username)
  }
}

/**
 * Build a +/-1 day YYYY-MM-DD window covering a Job Order's dates so `/job-orders` loads it.
 */
export function extractSubscriberJobOrderDateWindow(jobOrder) {
  if (!jobOrder || typeof jobOrder !== 'object') return null
  const dateFields = [
    jobOrder.timestamp,
    jobOrder.createdDate,
    jobOrder.dateInstalled,
    jobOrder.installationDate,
    jobOrder.assignedDate,
    jobOrder.modifiedDate
  ]

  const timestamps = []
  for (const raw of dateFields) {
    const parsed = parseValidJobOrderDate(raw)
    if (parsed) {
      timestamps.push(parsed.getTime())
    }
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
 * Pick the best matching Job Order for a Subscriber, rejecting partial non-exact search hits.
 */
export function pickBestJobOrderForSubscriber(jobOrders = [], subscriberOrKeys = {}) {
  if (!Array.isArray(jobOrders) || jobOrders.length === 0) return null

  const keys = getSubscriberJobOrderKeys(subscriberOrKeys)
  const acctLower = keys.accountNo.toLowerCase()
  const userLower = keys.username.toLowerCase()
  if (!acctLower && !userLower) return null

  const candidates = []
  for (const jo of jobOrders) {
    if (!jo || typeof jo !== 'object') continue
    const joAcct = pickFirstClean(jo, ['accountNo', 'accountNumber', 'accountno']).toLowerCase()
    const joUser = pickFirstClean(jo, ['username', 'name']).toLowerCase()

    let tier = 0
    if (acctLower && joAcct && joAcct === acctLower) {
      tier = 2
    } else if (userLower && joUser && joUser === userLower) {
      tier = 1
    }

    if (tier > 0) {
      candidates.push({
        jo,
        tier,
        statusPriority: getJobOrderStatusPriority(jo),
        latestTs: getLatestJobOrderTimestamp(jo),
        numericId: Number(jo.id ?? jo.Id ?? jo.ID) || 0
      })
    }
  }

  if (candidates.length === 0) return null

  candidates.sort((a, b) => {
    if (b.tier !== a.tier) return b.tier - a.tier
    if (b.statusPriority !== a.statusPriority) return b.statusPriority - a.statusPriority
    if (b.latestTs !== a.latestTs) return b.latestTs - a.latestTs
    return b.numericId - a.numericId
  })

  return candidates[0].jo
}

/**
 * Build the Vue Router target for `/job-orders` with `search`, `locateJobOrderId`, and date window.
 * Never falls back to numeric `joId` in `search` because `/v2/JobOrders?search=` ignores `id`.
 */
export function buildSubscriberJobOrderRoute(jobOrder, subscriber = null) {
  if (!jobOrder || typeof jobOrder !== 'object') return null

  const joId = pickFirstClean(jobOrder, ['id', 'Id', 'ID'])
  const subKeys = subscriber
    ? getSubscriberJobOrderKeys(subscriber)
    : { accountNo: '', username: '' }

  const joAcct = pickFirstClean(jobOrder, ['accountNo', 'accountNumber', 'accountno'])
  const joUser = pickFirstClean(jobOrder, ['username', 'name'])
  const searchTerm = joAcct || subKeys.accountNo || joUser || subKeys.username || ''
  const dateWindow = extractSubscriberJobOrderDateWindow(jobOrder)

  return {
    path: '/job-orders',
    query: {
      ...(searchTerm ? { search: searchTerm } : {}),
      ...(joId ? { locateJobOrderId: joId } : {}),
      ...(dateWindow ? { dateFrom: dateWindow.dateFrom, dateTo: dateWindow.dateTo } : {})
    }
  }
}

/**
 * Look up a Subscriber's linked Job Order via `accountNo` first, then `search: username`.
 */
export async function findJobOrderForSubscriber(subscriber, { fetchJobOrdersPaged } = {}) {
  const keys = getSubscriberJobOrderKeys(subscriber)
  if (!keys.hasLookupKey) {
    return {
      jobOrder: null,
      matchedBy: null,
      reason: 'missing_key',
      lookupKey: ''
    }
  }

  if (typeof fetchJobOrdersPaged !== 'function') {
    throw new TypeError('fetchJobOrdersPaged callback is required')
  }

  const extractItems = (res) => (
    Array.isArray(res?.items) ? res.items : (Array.isArray(res) ? res : [])
  )

  let lastNon404Error = null

  if (keys.accountNo) {
    try {
      const res = await fetchJobOrdersPaged({
        pageNumber: 1,
        pageSize: 10,
        sortBy: 'id',
        sortDir: 'desc',
        accountNo: keys.accountNo
      })
      const match = pickBestJobOrderForSubscriber(extractItems(res), keys)
      if (match) {
        return {
          jobOrder: match,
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

  if (keys.username) {
    try {
      const res = await fetchJobOrdersPaged({
        pageNumber: 1,
        pageSize: 20,
        sortBy: 'id',
        sortDir: 'desc',
        search: keys.username
      })
      const match = pickBestJobOrderForSubscriber(extractItems(res), keys)
      if (match) {
        return {
          jobOrder: match,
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

  if (lastNon404Error) {
    throw lastNon404Error
  }

  return {
    jobOrder: null,
    matchedBy: null,
    reason: 'not_found',
    lookupKey: keys.accountNo || keys.username
  }
}
