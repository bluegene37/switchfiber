const GSM7_BASIC_CHARS =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
const GSM7_EXTENSION_CHARS = '^{}\\[~]|€'

const GSM7_BASIC_SET = new Set(GSM7_BASIC_CHARS)
const GSM7_EXTENSION_SET = new Set(GSM7_EXTENSION_CHARS)

export const SWITCHFIBER_SMS_HOTLINE = '09154077565 / 09154077555'

export const SMS_PLACEHOLDER_REFERENCE = Object.freeze([
  { key: 'fullName', token: '{{fullName}}', label: 'Customer Name', scope: 'ALL', sample: 'Juan Dela Cruz' },
  { key: 'accountNumber', token: '{{accountNumber}}', label: 'Account #', scope: 'ALL', sample: 'SF-2026-00123' },
  { key: 'serviceOrderId', token: '{{serviceOrderId}}', label: 'Service Order #', scope: 'SERVICE_ORDER', sample: '1042' },
  { key: 'concern', token: '{{concern}}', label: 'Concern', scope: 'SERVICE_ORDER', sample: 'LOS / Red Blinking' },
  { key: 'visitStatus', token: '{{visitStatus}}', label: 'Visit Status', scope: 'SERVICE_ORDER', sample: 'Scheduled' },
  { key: 'supportStatus', token: '{{supportStatus}}', label: 'Support Status', scope: 'SERVICE_ORDER', sample: 'For Visit' },
  { key: 'visitBy', token: '{{visitBy}}', label: 'Technician', scope: 'SERVICE_ORDER', sample: 'Tech Team 1' },
  { key: 'visitRemarks', token: '{{visitRemarks}}', label: 'Visit Remarks', scope: 'SERVICE_ORDER', sample: 'Afternoon schedule requested' },
  { key: 'plan', token: '{{plan}}', label: 'Plan', scope: 'ALL', sample: 'Fiber Unli 100Mbps' },
  { key: 'accountBalance', token: '{{accountBalance}}', label: 'Account Balance', scope: 'SUBSCRIBER', sample: '1,500.00' },
  { key: 'billingDay', token: '{{billingDay}}', label: 'Billing Day', scope: 'SUBSCRIBER', sample: '15' },
  { key: 'barangay', token: '{{barangay}}', label: 'Barangay', scope: 'ALL', sample: 'San Isidro' },
  { key: 'city', token: '{{city}}', label: 'City / Town', scope: 'ALL', sample: 'Cainta' },
  { key: 'address', token: '{{address}}', label: 'Address', scope: 'ALL', sample: 'Blk 4 Lot 12 Rizal St' },
  { key: 'hotline', token: '{{hotline}}', label: 'Hotline', scope: 'ALL', sample: SWITCHFIBER_SMS_HOTLINE }
])

export function normalizePhilippineMobile(raw) {
  const input = String(raw ?? '').trim()
  if (!input) {
    return { valid: false, normalized: '', formatted: '', reason: 'Enter a mobile number.' }
  }

  const digits = input.replace(/\D/g, '')
  let normalized = ''

  if (digits.startsWith('639') && digits.length === 12) {
    normalized = `0${digits.slice(2)}`
  } else if (digits.startsWith('09') && digits.length === 11) {
    normalized = digits
  } else if (digits.startsWith('9') && digits.length === 10) {
    normalized = `0${digits}`
  }

  if (!/^09\d{9}$/.test(normalized)) {
    return {
      valid: false,
      normalized: '',
      formatted: '',
      reason: 'Use a valid PH mobile number (09XXXXXXXXX or +639XXXXXXXXX).'
    }
  }

  const formatted = `${normalized.slice(0, 4)} ${normalized.slice(4, 7)} ${normalized.slice(7)}`
  return { valid: true, normalized, formatted, reason: '' }
}

export function replaceSmartPunctuation(text) {
  return String(text ?? '')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/\u2022/g, '-')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
}

export function analyzeSmsText(text) {
  const str = String(text ?? '')
  const characterCount = str.length
  if (characterCount === 0) {
    return {
      encoding: 'GSM7',
      characterCount: 0,
      septetCount: 0,
      segmentCount: 0,
      maxPerSegment: 160,
      remainingInSegment: 160,
      hasNonGsm7: false,
      nonGsm7Samples: []
    }
  }

  let septetCount = 0
  const nonGsm7Samples = []
  const seenBad = new Set()

  for (const ch of str) {
    if (GSM7_BASIC_SET.has(ch)) {
      septetCount += 1
    } else if (GSM7_EXTENSION_SET.has(ch)) {
      septetCount += 2
    } else if (!seenBad.has(ch)) {
      seenBad.add(ch)
      if (nonGsm7Samples.length < 5) {
        nonGsm7Samples.push(ch)
      }
    }
  }

  if (nonGsm7Samples.length === 0) {
    if (septetCount <= 160) {
      return {
        encoding: 'GSM7',
        characterCount,
        septetCount,
        segmentCount: 1,
        maxPerSegment: 160,
        remainingInSegment: 160 - septetCount,
        hasNonGsm7: false,
        nonGsm7Samples: []
      }
    }
    const segmentCount = Math.ceil(septetCount / 153)
    return {
      encoding: 'GSM7',
      characterCount,
      septetCount,
      segmentCount,
      maxPerSegment: 153,
      remainingInSegment: segmentCount * 153 - septetCount,
      hasNonGsm7: false,
      nonGsm7Samples: []
    }
  }

  if (characterCount <= 70) {
    return {
      encoding: 'UCS2',
      characterCount,
      septetCount: characterCount,
      segmentCount: 1,
      maxPerSegment: 70,
      remainingInSegment: 70 - characterCount,
      hasNonGsm7: true,
      nonGsm7Samples
    }
  }

  const segmentCount = Math.ceil(characterCount / 67)
  return {
    encoding: 'UCS2',
    characterCount,
    septetCount: characterCount,
    segmentCount,
    maxPerSegment: 67,
    remainingInSegment: segmentCount * 67 - characterCount,
    hasNonGsm7: true,
    nonGsm7Samples
  }
}

const cleanField = (value, fallback = '') => {
  if (value === null || value === undefined) return fallback
  const trimmed = String(value).trim()
  return trimmed || fallback
}

const formatBalanceForSms = (value) => {
  const num = Number(value)
  if (!Number.isFinite(num)) return '0.00'
  return num.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
}

export function buildSmsTemplateVariables(entityType, record) {
  const row = record && typeof record === 'object' ? record : {}
  const scope = String(entityType || 'SERVICE_ORDER').toUpperCase()
  const fullName = cleanField(row.fullName ?? row.FullName ?? row.name ?? row.username, 'Customer')
  const accountNumber = cleanField(
    row.accountNumber ?? row.accountNo ?? row.AccountNumber ?? row.AccountNo,
    'N/A'
  )
  const serviceOrderId = cleanField(row.id ?? row.Id ?? row.ID, '')
  const concern = cleanField(row.concern ?? row.Concern, 'service request')
  const visitStatus = cleanField(row.visitStatus ?? row.VisitStatus, 'Pending')
  const supportStatus = cleanField(row.supportStatus ?? row.SupportStatus, 'Pending')
  const visitBy = cleanField(row.visitBy ?? row.VisitBy ?? row.assignedEmail, 'our technician')
  const visitRemarks = cleanField(row.visitRemarks ?? row.VisitRemarks, 'Pending dispatch update')
  const plan = cleanField(row.plan ?? row.Plan, 'SwitchFiber Plan')
  const accountBalance = formatBalanceForSms(row.accountBalance ?? row.AccountBalance ?? 0)
  const billingDay = cleanField(row.billingDay ?? row.BillingDay, '')
  const barangay = cleanField(row.barangay ?? row.Barangay, 'your area')
  const city = cleanField(row.city ?? row.City, 'your area')
  const address = cleanField(row.address ?? row.Address, '')

  return {
    entityType: scope,
    fullName,
    accountNumber,
    serviceOrderId,
    concern,
    visitStatus,
    supportStatus,
    visitBy,
    visitRemarks,
    plan,
    accountBalance,
    billingDay,
    barangay,
    city,
    address,
    hotline: SWITCHFIBER_SMS_HOTLINE
  }
}

export function renderSmsTemplate(bodyTemplate, variables = {}) {
  const raw = String(bodyTemplate ?? '')
  if (!raw) return ''
  const vars = variables && typeof variables === 'object' ? variables : {}
  const replaced = raw.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = vars[key]
    return val === null || val === undefined ? '' : String(val)
  })
  return replaced
    .split('\n')
    .map(line => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .trim()
}

const normalizeStatusToken = (val) => {
  const lower = String(val ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '')
  if (!lower) return ''
  if (lower === 'rescheduled') return 'reschedule'
  if (lower === 'completed') return 'done'
  return lower
}

export function selectRecommendedSmsTemplate(templates, entityType, record) {
  const list = Array.isArray(templates) ? templates : []
  const targetScope = String(entityType || 'SERVICE_ORDER').toUpperCase()
  const active = list.filter(t => t && t.isActive !== false)
  const scoped = active.filter(t => String(t.scope || '').toUpperCase() === targetScope)
  const pool = scoped.length > 0 ? scoped : active.filter(t => String(t.scope || '').toUpperCase() === 'GENERAL')
  if (pool.length === 0) return null

  const row = record && typeof record === 'object' ? record : {}

  if (targetScope === 'SERVICE_ORDER') {
    const visitNorm = normalizeStatusToken(row.visitStatus ?? row.VisitStatus)
    if (visitNorm) {
      const visitMatch = pool.find(t => normalizeStatusToken(t.matchVisitStatus) === visitNorm)
      if (visitMatch) return visitMatch
    }

    const supportNorm = normalizeStatusToken(row.supportStatus ?? row.SupportStatus)
    if (supportNorm) {
      const supportMatch = pool.find(t => normalizeStatusToken(t.matchSupportStatus) === supportNorm)
      if (supportMatch) return supportMatch
    }

    const concernLower = String(row.concern ?? row.Concern ?? '').trim().toLowerCase()
    if (concernLower) {
      const concernMatch = pool.find(t => {
        const rule = String(t.matchConcern ?? '').trim().toLowerCase()
        return rule && concernLower.includes(rule)
      })
      if (concernMatch) return concernMatch
    }
  } else if (targetScope === 'SUBSCRIBER') {
    const balance = Number(row.accountBalance ?? row.AccountBalance ?? 0)
    const billingStatus = String(row.billingStatus ?? row.BillingStatus ?? row.group ?? '').toLowerCase()
    if (balance > 0 && /suspend|disconnect|overdue/.test(billingStatus)) {
      const warnTemplate = pool.find(t => String(t.code || '').toUpperCase() === 'SUB_DISCONNECTION_WARNING')
      if (warnTemplate) return warnTemplate
    }
  }

  return pool.find(t => t.isDefault) || pool[0]
}

export function extractEntityRecipients(entityType, record) {
  const row = record && typeof record === 'object' ? record : {}
  const scope = String(entityType || 'SERVICE_ORDER').toUpperCase()

  const candidates = [
    { key: 'primary', label: 'Primary Mobile', raw: row.contactNumber ?? row.ContactNumber ?? '' }
  ]
  if (scope === 'SUBSCRIBER') {
    candidates.push({
      key: 'secondary',
      label: 'Secondary Mobile',
      raw: row.secondContactNumber ?? row.SecondContactNumber ?? ''
    })
  }

  const out = []
  const seenNormalized = new Set()

  for (const item of candidates) {
    const raw = String(item.raw ?? '').trim()
    if (!raw) continue
    const parsed = normalizePhilippineMobile(raw)
    if (parsed.valid) {
      if (seenNormalized.has(parsed.normalized)) continue
      seenNormalized.add(parsed.normalized)
    }
    out.push({
      key: item.key,
      label: item.label,
      raw,
      normalized: parsed.normalized,
      formatted: parsed.formatted || raw,
      valid: parsed.valid,
      reason: parsed.reason
    })
  }

  return out
}
