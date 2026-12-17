import { normalizeRadiusUserRow } from './radiusUserNormalizer.js'

export const SWITCHFIBER_SUPPORT_CONTACT = '09154077565 / 09154077555'

export const EMAIL_CATEGORY_LABELS = Object.freeze({
  CONTRACT: 'Contract PDF',
  CUSTOMER: 'Customer Email',
  SERVICE_ORDER_CREATED: 'Service Order Created',
  SERVICE_ORDER_RESCHEDULED: 'Service Order Rescheduled',
  GENERAL: 'General Email'
})

export const EMAIL_QUICK_INSERT_CHIPS = Object.freeze([
  { key: 'fullName', label: 'Customer Name', sample: 'Juan Dela Cruz' },
  { key: 'accountNumber', label: 'Account #', sample: '202300123' },
  { key: 'plan', label: 'Plan', sample: 'SwitchNet - P999' },
  { key: 'accountBalance', label: 'Balance', sample: '999.00' },
  { key: 'username', label: 'Username', sample: 'delacruzj123' },
  { key: 'barangay', label: 'Barangay', sample: 'San Isidro' },
  { key: 'city', label: 'City / Town', sample: 'Binangonan' }
])

export const SUBSCRIBER_EMAIL_PRESETS = Object.freeze([
  {
    code: 'BILLING_REMINDER',
    label: 'Billing Balance Reminder',
    subject: 'SwitchFiber Billing Reminder - Account {{accountNumber}}',
    body: [
      'Dear {{fullName}},',
      '',
      'This is a friendly billing reminder for your SwitchFiber internet account:',
      '- Account Number: {{accountNumber}}',
      '- Plan: {{plan}}',
      '- Current Balance: PHP {{accountBalance}}',
      '',
      'Please settle your balance promptly to keep your fiber connection active and uninterrupted.',
      '',
      'If you have already settled this amount, please disregard this reminder or send us your payment confirmation.',
      '',
      'Regards,',
      'SwitchFiber Support'
    ].join('\n')
  },
  {
    code: 'ACCOUNT_WELCOME',
    label: 'Account Activation / Welcome',
    subject: 'Welcome to SwitchFiber - Account {{accountNumber}} Activated',
    body: [
      'Dear {{fullName}},',
      '',
      'Welcome to SwitchFiber! Your fiber internet service is now active.',
      '- Account Number: {{accountNumber}}',
      '- Username: {{username}}',
      '- Plan: {{plan}}',
      '- Service Area: {{barangay}}, {{city}}',
      '',
      'For any technical support or billing concerns, you can reach us at ' + SWITCHFIBER_SUPPORT_CONTACT + '.',
      '',
      'Thank you for choosing SwitchFiber!',
      'SwitchFiber Support'
    ].join('\n')
  },
  {
    code: 'DISCONNECTION_WARNING',
    label: 'Overdue / Disconnection Notice',
    subject: 'SwitchFiber Notice: Overdue Balance for Account {{accountNumber}}',
    body: [
      'Dear {{fullName}},',
      '',
      'Our records show an overdue balance on your SwitchFiber account ({{accountNumber}}, {{plan}}):',
      '- Current Balance: PHP {{accountBalance}}',
      '',
      'Please settle your overdue balance today to avoid temporary service disconnection. For assistance, contact us at ' + SWITCHFIBER_SUPPORT_CONTACT + '.',
      '',
      'Regards,',
      'SwitchFiber Billing Team'
    ].join('\n')
  },
  {
    code: 'RECONNECTION_CONFIRMED',
    label: 'Service Reconnection Confirmed',
    subject: 'SwitchFiber Connection Restored - Account {{accountNumber}}',
    body: [
      'Dear {{fullName}},',
      '',
      'Your SwitchFiber internet connection for Account {{accountNumber}} ({{plan}}) has been restored.',
      '',
      'If your connection does not come back online automatically, please restart your modem/router and wait 2-3 minutes. For further help, contact us at ' + SWITCHFIBER_SUPPORT_CONTACT + '.',
      '',
      'Thank you,',
      'SwitchFiber Support'
    ].join('\n')
  },
  {
    code: 'SERVICE_FOLLOW_UP',
    label: 'Service / Account Follow-Up',
    subject: 'SwitchFiber Account Update - {{accountNumber}}',
    body: [
      'Dear {{fullName}},',
      '',
      'We are reaching out regarding your SwitchFiber account ({{accountNumber}}, {{plan}}).',
      '',
      '[Write your update here]',
      '',
      'Please let us know if you need any assistance by replying to this email or calling ' + SWITCHFIBER_SUPPORT_CONTACT + '.',
      '',
      'Regards,',
      'SwitchFiber Support'
    ].join('\n')
  }
])

const cleanText = (value, fallback = '') => {
  if (value === null || value === undefined) return fallback
  const trimmed = String(value).trim()
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return fallback
  }
  return trimmed
}

const formatMoneyForEmail = (raw) => {
  const num = Number(raw)
  if (!Number.isFinite(num)) return '0.00'
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
}

export function isInternalSwitchFiberEmail(value) {
  const trimmed = cleanText(value).toLowerCase()
  return Boolean(trimmed && trimmed.endsWith('@switchfiber.ph'))
}

export function isValidEmailAddress(value) {
  const trimmed = cleanText(value)
  if (!trimmed || trimmed.length > 255) return false
  if (/[\s,;<>]/.test(trimmed)) return false
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(trimmed)
}

export function normalizeAllowedRecipients(list = []) {
  if (!Array.isArray(list) || list.length === 0) return []
  const out = []
  const seen = new Set()
  for (const item of list) {
    const email = cleanText(item)
    if (!email || !isValidEmailAddress(email)) continue
    const lower = email.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    out.push(email)
  }
  return out
}

export function isRecipientAllowed(email, allowedList = []) {
  const normalized = normalizeAllowedRecipients(allowedList)
  if (normalized.length === 0) return true
  const target = cleanText(email).toLowerCase()
  if (!target) return false
  return normalized.some(addr => addr.toLowerCase() === target)
}

export function isEmailBlockedByAllowlist(email, emailStatus) {
  if (emailStatus?.allowManualRecipientOverride) return false
  if (!emailStatus?.hasRecipientAllowlist || emailStatus?.hasRedirectOverride) return false
  const target = cleanText(email)
  if (!target) return false
  const allowed = normalizeAllowedRecipients(emailStatus.allowedRecipients)
  if (allowed.length === 0) return true
  return !allowed.some(addr => addr.toLowerCase() === target.toLowerCase())
}

export function parseRecipientEmailList(raw, { allowMultiple = false, maxCount = 10 } = {}) {
  const text = cleanText(raw)
  if (!text) {
    return {
      emails: [],
      invalid: [],
      duplicatesRemoved: 0,
      tooMany: false,
      hasDisallowedSeparator: false
    }
  }

  if (!allowMultiple) {
    if (/[\r\n,;]/.test(text)) {
      return {
        emails: [],
        invalid: [],
        duplicatesRemoved: 0,
        tooMany: false,
        hasDisallowedSeparator: true
      }
    }
    if (isValidEmailAddress(text)) {
      return {
        emails: [text],
        invalid: [],
        duplicatesRemoved: 0,
        tooMany: false,
        hasDisallowedSeparator: false
      }
    }
    return {
      emails: [],
      invalid: [text],
      duplicatesRemoved: 0,
      tooMany: false,
      hasDisallowedSeparator: false
    }
  }

  if (/[\r\n;]/.test(text)) {
    return {
      emails: [],
      invalid: [],
      duplicatesRemoved: 0,
      tooMany: false,
      hasDisallowedSeparator: true
    }
  }

  const parts = text
    .split(',')
    .map(part => cleanText(part))
    .filter(Boolean)

  const emails = []
  const invalid = []
  const seen = new Set()
  let duplicatesRemoved = 0

  for (const part of parts) {
    if (!isValidEmailAddress(part)) {
      invalid.push(part)
      continue
    }
    const lower = part.toLowerCase()
    if (seen.has(lower)) {
      duplicatesRemoved += 1
      continue
    }
    seen.add(lower)
    emails.push(part)
  }

  return {
    emails,
    invalid,
    duplicatesRemoved,
    tooMany: emails.length > maxCount,
    hasDisallowedSeparator: false
  }
}

export function extractSubscriberEmailCandidates(subscriber, jobOrder = null) {
  const flat = subscriber && typeof subscriber === 'object'
    ? ((subscriber.radiusUser || subscriber.billingDetails)
      ? normalizeRadiusUserRow(subscriber)
      : subscriber)
    : {}
  const jo = jobOrder && typeof jobOrder === 'object' ? jobOrder : {}

  // Intentionally excludes userEmail (staff modifier column on BILLING_DETAILS)
  const rawSources = [
    {
      key: 'subscriber',
      label: 'Subscriber Email',
      raw: flat.emailAddress ?? flat.EmailAddress ?? flat.EMAIL_ADDRESS ?? ''
    },
    {
      key: 'joApplicant',
      label: 'JO Applicant Email',
      raw: jo.applicantEmailAddress ?? jo.ApplicantEmailAddress ?? ''
    },
    {
      key: 'joEmail',
      label: 'JO Email',
      raw: jo.emailAddress ?? jo.EmailAddress ?? ''
    }
  ]

  const candidates = []
  const seen = new Set()

  for (const src of rawSources) {
    const email = cleanText(src.raw)
    if (!email || !isValidEmailAddress(email)) continue
    const lower = email.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    const isInternal = isInternalSwitchFiberEmail(email)
    candidates.push({
      key: src.key,
      label: src.key === 'joEmail' && isInternal ? 'JO Email (Staff)' : src.label,
      email,
      isInternal
    })
  }

  return candidates
}

export function pickDefaultSubscriberEmail(candidates = []) {
  if (!Array.isArray(candidates) || candidates.length === 0) return ''
  const external = candidates.find(c => c && !c.isInternal && c.email)
  return external ? external.email : ''
}

export function parseContractLinkStatus(contractLink) {
  const raw = cleanText(contractLink)
  if (!raw) {
    return {
      isEmailed: false,
      emailedAtUtc: '',
      messageId: '',
      isLegacyLink: false,
      raw: ''
    }
  }

  if (raw.toLowerCase().startsWith('emailed:')) {
    const rest = raw.slice('emailed:'.length)
    const pipeIdx = rest.indexOf('|')
    const emailedAtUtc = (pipeIdx >= 0 ? rest.slice(0, pipeIdx) : rest).trim()
    const messageId = (pipeIdx >= 0 ? rest.slice(pipeIdx + 1) : '').trim()
    return {
      isEmailed: true,
      emailedAtUtc,
      messageId,
      isLegacyLink: false,
      raw
    }
  }

  return {
    isEmailed: false,
    emailedAtUtc: '',
    messageId: '',
    isLegacyLink: true,
    raw
  }
}

export function buildSubscriberEmailVariables(subscriber, jobOrder = null) {
  const flat = subscriber && typeof subscriber === 'object'
    ? ((subscriber.radiusUser || subscriber.billingDetails)
      ? normalizeRadiusUserRow(subscriber)
      : subscriber)
    : {}
  const jo = jobOrder && typeof jobOrder === 'object' ? jobOrder : {}

  const joName = [
    cleanText(jo.firstName ?? jo.FirstName),
    cleanText(jo.middleInitial ?? jo.MiddleInitial),
    cleanText(jo.lastName ?? jo.LastName)
  ].filter(Boolean).join(' ')

  const fullName = cleanText(
    flat.fullName ??
      flat.FullName ??
      (joName || cleanText(jo.fullName ?? jo.FullName ?? jo.customerName ?? jo.applicantName)),
    'Valued Subscriber'
  )
  const accountNumber = cleanText(
    flat.accountNo ?? flat.accountNumber ?? flat.AccountNo ?? jo.accountNo ?? jo.AccountNo,
    'N/A'
  )
  const username = cleanText(
    flat.username ?? flat.name ?? jo.username ?? jo.Username,
    'N/A'
  )
  const plan = cleanText(
    flat.plan ??
      flat.Plan ??
      jo.choosePlan ??
      jo.ChoosePlan ??
      jo.planName ??
      jo.PlanName ??
      jo.planId ??
      jo.PlanId,
    'SwitchFiber Internet Plan'
  )
  const accountBalance = formatMoneyForEmail(flat.accountBalance ?? flat.AccountBalance ?? 0)
  const barangay = cleanText(flat.barangay ?? flat.Barangay ?? jo.barangay ?? jo.Barangay, 'your area')
  const city = cleanText(flat.city ?? flat.City ?? jo.city ?? jo.City, 'your area')

  return {
    fullName,
    accountNumber,
    username,
    plan,
    accountBalance,
    barangay,
    city,
    hotline: SWITCHFIBER_SUPPORT_CONTACT
  }
}

export function renderEmailTemplate(template, variables = {}) {
  const raw = String(template ?? '')
  if (!raw) return ''
  const vars = variables && typeof variables === 'object' ? variables : {}
  const replaced = raw.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = vars[key]
    return val === null || val === undefined ? '' : String(val)
  })
  return replaced
    .split('\n')
    .map(line => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .trim()
}

export function formatEmailTimestamp(utcValue) {
  if (!utcValue) return ''
  const raw = String(utcValue).trim()
  if (!raw) return ''
  const parsed = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}Z`)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

export function formatEmailProviderLabel(provider) {
  const raw = cleanText(provider, 'Smtp')
  const lower = raw.toLowerCase()
  if (lower === 'smtp') return 'Gmail SMTP'
  if (
    lower === 'azureemail' ||
    lower === 'azure' ||
    lower === 'acs' ||
    lower === 'azurecommunicationservices'
  ) {
    return 'Azure Email'
  }
  if (lower === 'resend') return 'Resend'
  return raw
}

export function unwrapApiPayload(res) {
  if (!res || typeof res !== 'object') return res
  if (typeof Blob !== 'undefined' && res instanceof Blob) return res
  return res.data !== undefined ? res.data : res
}

export function unwrapApiBlob(res, fallbackType = 'application/pdf') {
  if (typeof Blob !== 'undefined' && res instanceof Blob) return res
  if (typeof Blob !== 'undefined' && res?.data instanceof Blob) return res.data
  return new Blob([res?.data ?? res ?? ''], { type: fallbackType })
}
