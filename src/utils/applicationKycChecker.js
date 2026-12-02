// Gene - Dec, 2, 2026: Automated KYC & Red-Flag Checker for SwitchFiber Applications (duplicates, bogus/scam heuristics, KYC completeness, and admin verification overrides)
import { getCanonicalApplicationId } from './applicationJobOrderAutomation.js'

export const KYC_RISK_LEVELS = Object.freeze({
  HIGH: 'high',
  MEDIUM: 'medium',
  CLEAN: 'clean',
  VERIFIED: 'verified'
})

export const KYC_FLAG_SEVERITY = Object.freeze({
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low'
})

export const KYC_FLAG_CATEGORY = Object.freeze({
  DUPLICATE: 'duplicate',
  BOGUS: 'bogus',
  KYC_DOCS: 'kyc_docs',
  REMARKS: 'remarks'
})

export const KYC_OVERRIDE_STORAGE_KEY = 'switchfiber_application_kyc_overrides_v1'

const DAY_MS = 24 * 60 * 60 * 1000
const SEVERITY_ORDER = Object.freeze({
  high: 0,
  medium: 1,
  low: 2
})

const EMPTY_DOC_TOKENS = new Set([
  '',
  '-',
  '--',
  'null',
  'undefined',
  'none',
  'n/a',
  'na',
  'false'
])

const DUMMY_NAME_TOKENS = new Set([
  'test',
  'testing',
  'tester',
  'asdf',
  'asdfg',
  'qwer',
  'qwerty',
  'zxcv',
  'dummy',
  'fake',
  'bogus',
  'scam',
  'scammer',
  'prank',
  'spam',
  'sample',
  'unknown',
  'none',
  'na',
  'xxx',
  'abc',
  'abcd',
  'haha',
  'hehe',
  'lmao',
  'lol',
  'admin'
])

const PLACEHOLDER_FULL_NAMES = new Set([
  'juan dela cruz',
  'john doe',
  'jane doe',
  'maria clara'
])

const FAKE_MOBILE_NUMBERS = new Set([
  '09123456789',
  '09987654321',
  '09012345678',
  '09123456780',
  '09111222333',
  '09123123123'
])

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'yopmail.com',
  'guerrillamail.com',
  'tempmail.com',
  'temp-mail.org',
  '10minutemail.com',
  'trashmail.com',
  'sharklasers.com',
  'dispostable.com',
  'getnada.com',
  'fakeinbox.com',
  'throwaway.email',
  'maildrop.cc',
  'example.com',
  'test.com'
])

const DUMMY_EMAIL_LOCALS = new Set([
  'test',
  'testing',
  'asdf',
  'fake',
  'bogus',
  'scam',
  'none',
  'na',
  'xxx',
  '12345',
  'aaa',
  'aaaa',
  'admin',
  'sample'
])

const DUMMY_ADDRESS_TOKENS = new Set([
  'test',
  'asdf',
  'qwer',
  'none',
  'na',
  'n/a',
  'xxx',
  '12345',
  'sample',
  'fake',
  'bogus'
])

const SUSPICIOUS_REMARKS_RE = /\b(bogus|scam|scammer|fraud|fake|prank|spam|blacklist(?:ed)?|delinquent|unpaid\s+balance|red\s*flag|joy\s*miner)\b/i
const PH_MOBILE_RE = /^09\d{9}$/
const REPEATED_PH_DIGITS_RE = /^09(\d)\1{8}$/
const EMAIL_BASIC_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const pickApplicationField = (record, ...keys) => {
  if (!record || typeof record !== 'object') return undefined
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) {
      return record[key]
    }
  }
  const lowerLookup = new Map()
  for (const ownKey of Object.keys(record)) {
    lowerLookup.set(ownKey.toLowerCase(), ownKey)
  }
  for (const key of keys) {
    const matched = lowerLookup.get(String(key).toLowerCase())
    if (matched && record[matched] !== undefined && record[matched] !== null) {
      return record[matched]
    }
  }
  return undefined
}

const hasAnyKey = (record, candidateKeys = []) => {
  if (!record || typeof record !== 'object') return false
  const presentKeys = new Set(Object.keys(record).map(k => k.toLowerCase()))
  return candidateKeys.some(k => presentKeys.has(String(k).toLowerCase()))
}

export const getApplicationKycKey = (record) => {
  if (!record || typeof record !== 'object') return ''
  return getCanonicalApplicationId(record)
}

export const normalizeKycPhone = (val) => {
  if (val === null || val === undefined) return ''
  const raw = String(val).trim().replace(/[\s\-().]/g, '')
  if (!raw) return ''
  if (/^9\d{9}$/.test(raw)) return `0${raw}`
  if (/^639\d{9}$/.test(raw)) return `0${raw.slice(2)}`
  if (/^\+639\d{9}$/.test(raw)) return `0${raw.slice(3)}`
  return raw
}

export const normalizeKycEmail = (val) => {
  if (val === null || val === undefined) return ''
  return String(val).trim().toLowerCase()
}

export const normalizeKycText = (val) => {
  if (val === null || val === undefined) return ''
  return String(val)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export const normalizeKycName = (record) => {
  if (!record || typeof record !== 'object') return ''
  const first = normalizeKycText(pickApplicationField(record, 'firstName', 'FirstName'))
  const last = normalizeKycText(pickApplicationField(record, 'lastName', 'LastName'))
  return [first, last].filter(Boolean).join(' ').trim()
}

export const hasDocumentValue = (val) => {
  if (val === null || val === undefined) return false
  if (typeof val === 'object') {
    if (typeof File !== 'undefined' && val instanceof File) return true
    if (typeof Blob !== 'undefined' && val instanceof Blob) return true
    if (val.fileContents || val.dataUrl || val.url) return true
    return false
  }
  const trimmed = String(val).trim()
  return !EMPTY_DOC_TOKENS.has(trimmed.toLowerCase())
}

export const isTruthyAgreement = (val) => {
  if (val === true || val === 1) return true
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase()
    if (!lower) return false
    return lower === 'true' || lower === '1' || lower.startsWith('yes') || lower.startsWith('agree')
  }
  return false
}

const isDummyOrInvalidPhoneForIndexing = (normalizedPhone) => {
  if (!normalizedPhone) return true
  const digits = normalizedPhone.replace(/\D/g, '')
  if (digits.length < 7) return true
  if (REPEATED_PH_DIGITS_RE.test(normalizedPhone)) return true
  if (/^(\d)\1+$/.test(digits)) return true
  if (FAKE_MOBILE_NUMBERS.has(normalizedPhone)) return true
  return false
}

const parseRecordTimestampMs = (record) => {
  const raw = pickApplicationField(record, 'dateTime', 'DateTime', 'timestamp', 'Timestamp', 'createdDate', 'CreatedDate', 'applicationDate', 'ApplicationDate')
  if (!raw) return null
  const ms = new Date(raw).getTime()
  return Number.isFinite(ms) ? ms : null
}

const getRecordDisplayId = (record, fallbackKey = '') => {
  const raw = pickApplicationField(record, 'applicationid', 'applicationId', 'applicationIdValue', 'id', 'Id', 'ID')
  const str = raw !== undefined && raw !== null ? String(raw).trim() : ''
  return str || fallbackKey || 'Unknown'
}

export const loadKycOverrides = (storage = typeof localStorage !== 'undefined' ? localStorage : null) => {
  if (!storage || typeof storage.getItem !== 'function') return {}
  try {
    const raw = storage.getItem(KYC_OVERRIDE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return parsed
  } catch {
    return {}
  }
}

export const saveKycOverrides = (overrides, storage = typeof localStorage !== 'undefined' ? localStorage : null) => {
  if (!storage || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(KYC_OVERRIDE_STORAGE_KEY, JSON.stringify(overrides && typeof overrides === 'object' ? overrides : {}))
    return true
  } catch {
    return false
  }
}

export const setApplicationKycVerified = (
  overrides,
  recordOrKey,
  { verified = true, verifiedBy = 'Admin', nowIso = new Date().toISOString() } = {}
) => {
  const base = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? { ...overrides } : {}
  const key = typeof recordOrKey === 'object' && recordOrKey !== null
    ? getApplicationKycKey(recordOrKey)
    : String(recordOrKey ?? '').trim()

  if (!key) return base

  if (verified) {
    base[key] = {
      verifiedBy: String(verifiedBy || 'Admin').trim() || 'Admin',
      verifiedAt: String(nowIso || new Date().toISOString())
    }
  } else {
    delete base[key]
  }
  return base
}

const addIndexEntry = (map, indexKey, entry) => {
  if (!indexKey) return
  let list = map.get(indexKey)
  if (!list) {
    list = []
    map.set(indexKey, list)
  }
  if (!list.some(item => item.key === entry.key)) {
    list.push(entry)
  }
}

export const buildApplicationDuplicateIndex = (rows = []) => {
  const byMobile = new Map()
  const byEmail = new Map()
  const byNameLocation = new Map()
  const byAddressLocation = new Map()
  const rowFallbackKeys = new WeakMap()

  const list = Array.isArray(rows) ? rows : []
  list.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return
    const canonicalKey = getApplicationKycKey(row)
    const key = canonicalKey || `__row_${idx}`
    if (!canonicalKey) {
      rowFallbackKeys.set(row, key)
    }

    const entry = {
      key,
      displayId: getRecordDisplayId(row, canonicalKey || String(idx + 1)),
      status: String(pickApplicationField(row, 'status', 'Status') ?? '').trim(),
      timestampMs: parseRecordTimestampMs(row)
    }

    const primaryMobile = normalizeKycPhone(pickApplicationField(row, 'mobileNumber', 'MobileNumber'))
    const secondaryMobile = normalizeKycPhone(pickApplicationField(row, 'secondaryMobileNumber', 'SecondaryMobileNumber'))
    if (!isDummyOrInvalidPhoneForIndexing(primaryMobile)) {
      addIndexEntry(byMobile, primaryMobile, entry)
    }
    if (!isDummyOrInvalidPhoneForIndexing(secondaryMobile)) {
      addIndexEntry(byMobile, secondaryMobile, entry)
    }

    const email = normalizeKycEmail(pickApplicationField(row, 'emailAddress', 'EmailAddress'))
    if (email && EMAIL_BASIC_RE.test(email)) {
      addIndexEntry(byEmail, email, entry)
    }

    const normName = normalizeKycName(row)
    const normBarangay = normalizeKycText(pickApplicationField(row, 'barangay', 'Barangay', 'barangay1', 'Barangay1'))
    const normCity = normalizeKycText(pickApplicationField(row, 'city', 'City'))
    const locationPart = normBarangay || normCity

    if (normName.length >= 4 && locationPart) {
      addIndexEntry(byNameLocation, `${normName}|${locationPart}`, entry)
    }

    const normAddress = normalizeKycText(pickApplicationField(row, 'installationAddress', 'InstallationAddress'))
    if (normAddress.length >= 12 && locationPart) {
      addIndexEntry(byAddressLocation, `${normAddress}|${locationPart}`, entry)
    }
  })

  return {
    byMobile,
    byEmail,
    byNameLocation,
    byAddressLocation,
    rowFallbackKeys
  }
}

const collectMatchesExcludingSelf = (map, mapKey, selfKey) => {
  if (!map || !mapKey) return []
  const list = map.get(mapKey)
  if (!Array.isArray(list) || list.length <= 1) return []
  return list.filter(item => item.key !== selfKey)
}

const mergeUniqueMatches = (...lists) => {
  const seen = new Set()
  const out = []
  for (const list of lists) {
    for (const item of list || []) {
      if (!item || !item.key || seen.has(item.key)) continue
      seen.add(item.key)
      out.push({
        key: item.key,
        displayId: item.displayId,
        status: item.status,
        timestampMs: item.timestampMs
      })
    }
  }
  return out
}

const toMatchChips = (matches) =>
  matches.slice(0, 5).map(m => ({
    key: m.key,
    displayId: m.displayId,
    status: m.status
  }))

const formatMatchIdsSummary = (matches) => {
  const preview = matches.slice(0, 3).map(m => `#${m.displayId}`).join(', ')
  const remaining = matches.length - 3
  return remaining > 0 ? `${preview} (+${remaining} more)` : preview
}

const countLatinLetters = (str) => (String(str || '').match(/[a-z]/gi) || []).length

const hasDummyNameToken = (nameValue) => {
  const tokens = normalizeKycText(nameValue).split(' ').filter(Boolean)
  return tokens.some(tok => DUMMY_NAME_TOKENS.has(tok))
}

export const evaluateSingleApplication = (record, batchContextOrRows = null, overrides = {}) => {
  if (!record || typeof record !== 'object') {
    return {
      key: '',
      level: KYC_RISK_LEVELS.CLEAN,
      rawLevel: KYC_RISK_LEVELS.CLEAN,
      isFlagged: false,
      rawFlagged: false,
      isVerifiedOverride: false,
      override: null,
      score: 0,
      flags: [],
      highFlagCount: 0,
      mediumFlagCount: 0,
      lowFlagCount: 0
    }
  }

  let index = null
  if (Array.isArray(batchContextOrRows)) {
    index = buildApplicationDuplicateIndex(batchContextOrRows)
  } else if (batchContextOrRows && typeof batchContextOrRows === 'object') {
    index = batchContextOrRows.index || (batchContextOrRows.byMobile ? batchContextOrRows : null)
  }

  const canonicalKey = getApplicationKycKey(record)
  const selfKey = canonicalKey || index?.rowFallbackKeys?.get(record) || ''
  const flags = []

  // 1. Duplicate checks across loaded Applications
  let mobileMatches = []
  let emailMatches = []
  let nameLocMatches = []

  if (index) {
    const primaryMobile = normalizeKycPhone(pickApplicationField(record, 'mobileNumber', 'MobileNumber'))
    const secondaryMobile = normalizeKycPhone(pickApplicationField(record, 'secondaryMobileNumber', 'SecondaryMobileNumber'))

    const primaryMatches = !isDummyOrInvalidPhoneForIndexing(primaryMobile)
      ? collectMatchesExcludingSelf(index.byMobile, primaryMobile, selfKey)
      : []
    const secondaryMatches = !isDummyOrInvalidPhoneForIndexing(secondaryMobile)
      ? collectMatchesExcludingSelf(index.byMobile, secondaryMobile, selfKey)
      : []

    mobileMatches = mergeUniqueMatches(primaryMatches, secondaryMatches)
    if (mobileMatches.length > 0) {
      flags.push({
        code: 'DUPLICATE_MOBILE',
        category: KYC_FLAG_CATEGORY.DUPLICATE,
        severity: KYC_FLAG_SEVERITY.HIGH,
        weight: 55,
        title: 'Duplicate Mobile Number',
        detail: `Same mobile number found on ${mobileMatches.length} other application(s): ${formatMatchIdsSummary(mobileMatches)}.`,
        relatedMatches: toMatchChips(mobileMatches)
      })
    }

    const email = normalizeKycEmail(pickApplicationField(record, 'emailAddress', 'EmailAddress'))
    emailMatches = email && EMAIL_BASIC_RE.test(email)
      ? collectMatchesExcludingSelf(index.byEmail, email, selfKey)
      : []
    if (emailMatches.length > 0) {
      flags.push({
        code: 'DUPLICATE_EMAIL',
        category: KYC_FLAG_CATEGORY.DUPLICATE,
        severity: KYC_FLAG_SEVERITY.HIGH,
        weight: 50,
        title: 'Duplicate Email Address',
        detail: `Same email address found on ${emailMatches.length} other application(s): ${formatMatchIdsSummary(emailMatches)}.`,
        relatedMatches: toMatchChips(emailMatches)
      })
    }

    const normName = normalizeKycName(record)
    const normBarangay = normalizeKycText(pickApplicationField(record, 'barangay', 'Barangay', 'barangay1', 'Barangay1'))
    const normCity = normalizeKycText(pickApplicationField(record, 'city', 'City'))
    const locationPart = normBarangay || normCity

    nameLocMatches = normName.length >= 4 && locationPart
      ? collectMatchesExcludingSelf(index.byNameLocation, `${normName}|${locationPart}`, selfKey)
      : []
    if (nameLocMatches.length > 0) {
      flags.push({
        code: 'DUPLICATE_NAME_LOCATION',
        category: KYC_FLAG_CATEGORY.DUPLICATE,
        severity: KYC_FLAG_SEVERITY.HIGH,
        weight: 45,
        title: 'Duplicate Applicant & Location',
        detail: `Same name and barangay/city found on ${nameLocMatches.length} other application(s): ${formatMatchIdsSummary(nameLocMatches)}.`,
        relatedMatches: toMatchChips(nameLocMatches)
      })
    }

    const normAddress = normalizeKycText(pickApplicationField(record, 'installationAddress', 'InstallationAddress'))
    const addressMatches = normAddress.length >= 12 && locationPart
      ? collectMatchesExcludingSelf(index.byAddressLocation, `${normAddress}|${locationPart}`, selfKey)
      : []

    if (addressMatches.length > 0) {
      const nameLocKeySet = new Set(nameLocMatches.map(m => m.key))
      const hasDistinctAddressMatch = addressMatches.some(m => !nameLocKeySet.has(m.key))
      if (hasDistinctAddressMatch) {
        flags.push({
          code: 'DUPLICATE_ADDRESS',
          category: KYC_FLAG_CATEGORY.DUPLICATE,
          severity: KYC_FLAG_SEVERITY.MEDIUM,
          weight: 30,
          title: 'Duplicate Installation Address',
          detail: `Same installation address appears on ${addressMatches.length} other application(s): ${formatMatchIdsSummary(addressMatches)}.`,
          relatedMatches: toMatchChips(addressMatches)
        })
      }
    }

    const selfTs = parseRecordTimestampMs(record)
    if (selfTs !== null) {
      const mobileBurst = mobileMatches.filter(m => m.timestampMs !== null && Math.abs(m.timestampMs - selfTs) <= DAY_MS)
      const emailBurst = emailMatches.filter(m => m.timestampMs !== null && Math.abs(m.timestampMs - selfTs) <= DAY_MS)
      if (mobileBurst.length >= 2 || emailBurst.length >= 2) {
        const burstMatches = mergeUniqueMatches(
          mobileBurst.length >= 2 ? mobileBurst : [],
          emailBurst.length >= 2 ? emailBurst : []
        )
        flags.push({
          code: 'RAPID_SUBMISSION_BURST',
          category: KYC_FLAG_CATEGORY.DUPLICATE,
          severity: KYC_FLAG_SEVERITY.HIGH,
          weight: 40,
          title: 'Rapid Repeat Submissions (24h)',
          detail: `${burstMatches.length + 1} applications shared the same contact details within 24 hours (${formatMatchIdsSummary(burstMatches)}).`,
          relatedMatches: toMatchChips(burstMatches)
        })
      }
    }
  }

  // 2. Bogus / Scam / Spam Pattern Heuristics
  const firstName = String(pickApplicationField(record, 'firstName', 'FirstName') ?? '').trim()
  const lastName = String(pickApplicationField(record, 'lastName', 'LastName') ?? '').trim()
  const normFullName = [normalizeKycText(firstName), normalizeKycText(lastName)].filter(Boolean).join(' ')

  if (!firstName || !lastName) {
    flags.push({
      code: 'SUSPICIOUS_NAME',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 45,
      title: 'Incomplete Applicant Name',
      detail: 'First name or last name is missing.'
    })
  } else if (
    countLatinLetters(firstName) < 2 ||
    countLatinLetters(lastName) < 2 ||
    hasDummyNameToken(firstName) ||
    hasDummyNameToken(lastName) ||
    /(.)\1{3,}/i.test(firstName) ||
    /(.)\1{3,}/i.test(lastName)
  ) {
    flags.push({
      code: 'SUSPICIOUS_NAME',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 45,
      title: 'Suspicious / Dummy Name',
      detail: `Applicant name "${firstName} ${lastName}" matches gibberish, test, or repeated-character patterns.`
    })
  } else if (PLACEHOLDER_FULL_NAMES.has(normFullName)) {
    flags.push({
      code: 'SUSPICIOUS_NAME',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.MEDIUM,
      weight: 25,
      title: 'Common Placeholder Name',
      detail: 'Common placeholder name — verify government ID.'
    })
  }

  const rawMobile = String(pickApplicationField(record, 'mobileNumber', 'MobileNumber') ?? '').trim()
  const normalizedMobile = normalizeKycPhone(rawMobile)
  if (!rawMobile) {
    flags.push({
      code: 'INVALID_OR_FAKE_MOBILE',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 45,
      title: 'Missing Mobile Number',
      detail: 'Primary mobile number is missing.'
    })
  } else if (!PH_MOBILE_RE.test(normalizedMobile)) {
    flags.push({
      code: 'INVALID_OR_FAKE_MOBILE',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 45,
      title: 'Invalid Mobile Format',
      detail: `"${rawMobile}" is not a valid Philippine 11-digit mobile number (09XXXXXXXXX).`
    })
  } else if (REPEATED_PH_DIGITS_RE.test(normalizedMobile) || FAKE_MOBILE_NUMBERS.has(normalizedMobile)) {
    flags.push({
      code: 'INVALID_OR_FAKE_MOBILE',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 45,
      title: 'Dummy / Fake Mobile Number',
      detail: `Mobile number "${normalizedMobile}" matches a sequential or repeated-digit dummy pattern.`
    })
  }

  const normalizedEmail = normalizeKycEmail(pickApplicationField(record, 'emailAddress', 'EmailAddress'))
  if (!normalizedEmail || !EMAIL_BASIC_RE.test(normalizedEmail)) {
    flags.push({
      code: 'SUSPICIOUS_EMAIL',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.MEDIUM,
      weight: 25,
      title: 'Missing or Invalid Email',
      detail: normalizedEmail
        ? `Email "${normalizedEmail}" is not properly formatted.`
        : 'Email address is missing.'
    })
  } else {
    const [localPart, domainPart] = normalizedEmail.split('@')
    const localBase = localPart.split('+')[0].replace(/[._-]/g, '')
    if (DISPOSABLE_EMAIL_DOMAINS.has(domainPart)) {
      flags.push({
        code: 'SUSPICIOUS_EMAIL',
        category: KYC_FLAG_CATEGORY.BOGUS,
        severity: KYC_FLAG_SEVERITY.HIGH,
        weight: 45,
        title: 'Disposable / Test Email Domain',
        detail: `Domain "${domainPart}" is a known temporary or test email provider.`
      })
    } else if (DUMMY_EMAIL_LOCALS.has(localPart) || DUMMY_EMAIL_LOCALS.has(localBase)) {
      flags.push({
        code: 'SUSPICIOUS_EMAIL',
        category: KYC_FLAG_CATEGORY.BOGUS,
        severity: KYC_FLAG_SEVERITY.HIGH,
        weight: 40,
        title: 'Suspicious / Dummy Email',
        detail: `Email "${normalizedEmail}" uses a placeholder or test username.`
      })
    }
  }

  const rawAddress = String(pickApplicationField(record, 'installationAddress', 'InstallationAddress') ?? '').trim()
  const normAddressText = normalizeKycText(rawAddress)
  const addressWords = normAddressText.split(' ').filter(Boolean)
  const city = String(pickApplicationField(record, 'city', 'City') ?? '').trim()
  const barangay = String(pickApplicationField(record, 'barangay', 'Barangay', 'barangay1', 'Barangay1') ?? '').trim()

  if (
    !rawAddress ||
    rawAddress.length < 6 ||
    DUMMY_ADDRESS_TOKENS.has(normAddressText) ||
    (addressWords.length > 0 && addressWords.every(w => DUMMY_ADDRESS_TOKENS.has(w))) ||
    /(.)\1{4,}/i.test(rawAddress) ||
    (!city && !barangay)
  ) {
    flags.push({
      code: 'SUSPICIOUS_ADDRESS',
      category: KYC_FLAG_CATEGORY.BOGUS,
      severity: KYC_FLAG_SEVERITY.MEDIUM,
      weight: 25,
      title: 'Vague or Dummy Address',
      detail: 'Installation address or city/barangay appears incomplete, dummy, or unverified.'
    })
  }

  // 3. KYC Document & Consent Completeness (gated by field key presence)
  if (hasAnyKey(record, ['governmentValidId', 'secondGovernmentValidId'])) {
    const gov1 = pickApplicationField(record, 'governmentValidId', 'GovernmentValidId')
    const gov2 = pickApplicationField(record, 'secondGovernmentValidId', 'SecondGovernmentValidId')
    if (!hasDocumentValue(gov1) && !hasDocumentValue(gov2)) {
      flags.push({
        code: 'MISSING_GOV_ID',
        category: KYC_FLAG_CATEGORY.KYC_DOCS,
        severity: KYC_FLAG_SEVERITY.MEDIUM,
        weight: 30,
        title: 'Missing Government Valid ID',
        detail: 'No primary or secondary Government Valid ID is attached.'
      })
    }
  }

  if (hasAnyKey(record, ['houseFrontPicture', 'houseFront'])) {
    const house1 = pickApplicationField(record, 'houseFrontPicture', 'HouseFrontPicture')
    const house2 = pickApplicationField(record, 'houseFront', 'HouseFront')
    if (!hasDocumentValue(house1) && !hasDocumentValue(house2)) {
      flags.push({
        code: 'MISSING_HOUSE_PHOTO',
        category: KYC_FLAG_CATEGORY.KYC_DOCS,
        severity: KYC_FLAG_SEVERITY.MEDIUM,
        weight: 20,
        title: 'Missing House Front Photo',
        detail: 'House front photo is missing for site verification.'
      })
    }
  }

  if (hasAnyKey(record, ['proofOfBilling', 'documentPicture'])) {
    const proof = pickApplicationField(record, 'proofOfBilling', 'ProofOfBilling')
    const docPic = pickApplicationField(record, 'documentPicture', 'DocumentPicture')
    if (!hasDocumentValue(proof) && !hasDocumentValue(docPic)) {
      flags.push({
        code: 'MISSING_PROOF_OR_DOC',
        category: KYC_FLAG_CATEGORY.KYC_DOCS,
        severity: KYC_FLAG_SEVERITY.LOW,
        weight: 15,
        title: 'Missing Proof of Billing / Document',
        detail: 'Neither Proof of Billing nor Supporting Document Picture is attached.'
      })
    }
  }

  if (hasAnyKey(record, ['termsAndConditionsAgreement'])) {
    const agreement = pickApplicationField(record, 'termsAndConditionsAgreement', 'TermsAndConditionsAgreement')
    if (!isTruthyAgreement(agreement)) {
      flags.push({
        code: 'MISSING_AGREEMENT',
        category: KYC_FLAG_CATEGORY.KYC_DOCS,
        severity: KYC_FLAG_SEVERITY.LOW,
        weight: 10,
        title: 'Terms & Conditions Not Confirmed',
        detail: 'Applicant Terms & Conditions agreement is missing or unchecked.'
      })
    }
  }

  // 4. Suspicious Remarks Keywords
  const rawRemarks = String(pickApplicationField(record, 'remarks', 'Remarks') ?? '').trim()
  const remarksMatch = rawRemarks ? rawRemarks.match(SUSPICIOUS_REMARKS_RE) : null
  if (remarksMatch) {
    flags.push({
      code: 'SUSPICIOUS_REMARKS',
      category: KYC_FLAG_CATEGORY.REMARKS,
      severity: KYC_FLAG_SEVERITY.HIGH,
      weight: 50,
      title: 'Suspicious Remarks Keyword',
      detail: `Remarks contain red-flag keyword "${remarksMatch[0]}".`
    })
  }

  flags.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9) || b.weight - a.weight)

  const score = Math.min(100, flags.reduce((acc, f) => acc + (Number(f.weight) || 0), 0))
  const highFlagCount = flags.filter(f => f.severity === KYC_FLAG_SEVERITY.HIGH).length
  const mediumFlagCount = flags.filter(f => f.severity === KYC_FLAG_SEVERITY.MEDIUM).length
  const lowFlagCount = flags.filter(f => f.severity === KYC_FLAG_SEVERITY.LOW).length

  let rawLevel = KYC_RISK_LEVELS.CLEAN
  if (highFlagCount > 0 || score >= 50) {
    rawLevel = KYC_RISK_LEVELS.HIGH
  } else if (mediumFlagCount > 0 || score >= 25) {
    rawLevel = KYC_RISK_LEVELS.MEDIUM
  }

  const rawFlagged = rawLevel === KYC_RISK_LEVELS.HIGH || rawLevel === KYC_RISK_LEVELS.MEDIUM
  const override = canonicalKey && overrides && typeof overrides === 'object' ? (overrides[canonicalKey] || null) : null
  const isVerifiedOverride = Boolean(override)
  const level = isVerifiedOverride ? KYC_RISK_LEVELS.VERIFIED : rawLevel
  const isFlagged = !isVerifiedOverride && rawFlagged

  return {
    key: canonicalKey || selfKey,
    level,
    rawLevel,
    isFlagged,
    rawFlagged,
    isVerifiedOverride,
    override,
    score,
    flags,
    highFlagCount,
    mediumFlagCount,
    lowFlagCount
  }
}

export const evaluateApplicationsBatch = (rows = [], overrides = {}) => {
  const listRows = Array.isArray(rows) ? rows : []
  const index = buildApplicationDuplicateIndex(listRows)
  const byKey = new Map()
  const list = []
  const summary = {
    total: 0,
    flagged: 0,
    high: 0,
    medium: 0,
    verified: 0,
    clean: 0
  }

  listRows.forEach((row) => {
    const evaluation = evaluateSingleApplication(row, index, overrides)
    list.push(evaluation)
    if (evaluation.key) {
      byKey.set(evaluation.key, evaluation)
    }
    summary.total += 1
    if (evaluation.level === KYC_RISK_LEVELS.HIGH) {
      summary.high += 1
      summary.flagged += 1
    } else if (evaluation.level === KYC_RISK_LEVELS.MEDIUM) {
      summary.medium += 1
      summary.flagged += 1
    } else if (evaluation.level === KYC_RISK_LEVELS.VERIFIED) {
      summary.verified += 1
    } else {
      summary.clean += 1
    }
  })

  return { index, byKey, list, summary }
}

export const summarizeKycEvaluations = (rows = [], getEval) => {
  const summary = {
    total: 0,
    flagged: 0,
    high: 0,
    medium: 0,
    verified: 0,
    clean: 0
  }
  const list = Array.isArray(rows) ? rows : []
  const resolveEval = typeof getEval === 'function' ? getEval : (row) => evaluateSingleApplication(row)

  for (const row of list) {
    const ev = resolveEval(row)
    summary.total += 1
    if (!ev) {
      summary.clean += 1
      continue
    }
    if (ev.level === KYC_RISK_LEVELS.HIGH) {
      summary.high += 1
      summary.flagged += 1
    } else if (ev.level === KYC_RISK_LEVELS.MEDIUM) {
      summary.medium += 1
      summary.flagged += 1
    } else if (ev.level === KYC_RISK_LEVELS.VERIFIED) {
      summary.verified += 1
    } else {
      summary.clean += 1
    }
  }
  return summary
}

export const matchesKycFilter = (evaluation, filterValue) => {
  const f = String(filterValue ?? '').trim().toLowerCase()
  if (!f || f === 'all') return true
  const level = evaluation?.level || KYC_RISK_LEVELS.CLEAN
  if (f === 'flagged') {
    return level === KYC_RISK_LEVELS.HIGH || level === KYC_RISK_LEVELS.MEDIUM
  }
  if (f === 'high') return level === KYC_RISK_LEVELS.HIGH
  if (f === 'medium') return level === KYC_RISK_LEVELS.MEDIUM
  if (f === 'verified') return level === KYC_RISK_LEVELS.VERIFIED
  if (f === 'clean') return level === KYC_RISK_LEVELS.CLEAN
  return true
}

export const getKycBadgeMeta = (evaluation) => {
  const flags = Array.isArray(evaluation?.flags) ? evaluation.flags : []
  const level = evaluation?.level || KYC_RISK_LEVELS.CLEAN
  const flagCount = flags.length
  const topReasons = flags.slice(0, 3).map(f => f.title).join(' • ')

  if (level === KYC_RISK_LEVELS.HIGH) {
    return {
      label: flagCount > 0 ? `Red Flag (${flagCount})` : 'Red Flag',
      icon: 'pi-flag-fill',
      badgeClass: 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25',
      tooltip: topReasons ? `High Risk: ${topReasons}` : 'High-risk application detected — click to inspect'
    }
  }
  if (level === KYC_RISK_LEVELS.MEDIUM) {
    return {
      label: flagCount > 0 ? `Review (${flagCount})` : 'Review',
      icon: 'pi-exclamation-triangle',
      badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25',
      tooltip: topReasons ? `Needs Review: ${topReasons}` : 'Needs KYC review — click to inspect'
    }
  }
  if (level === KYC_RISK_LEVELS.VERIFIED) {
    const by = evaluation?.override?.verifiedBy || 'Admin'
    return {
      label: 'Verified OK',
      icon: 'pi-verified',
      badgeClass: 'bg-info bg-opacity-10 text-info-emphasis border-info border-opacity-25',
      tooltip: `Manually verified OK by ${by}`
    }
  }
  return {
    label: 'Clean',
    icon: 'pi-check-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success border-success border-opacity-25',
    tooltip: flagCount > 0 ? `Minor note: ${topReasons}` : 'No red flags or missing KYC documents detected'
  }
}

export const formatKycExportText = (evaluation) => {
  const flags = Array.isArray(evaluation?.flags) ? evaluation.flags : []
  const level = evaluation?.level || KYC_RISK_LEVELS.CLEAN
  const titles = flags.map(f => f.title).join(', ')

  if (level === KYC_RISK_LEVELS.HIGH) {
    return titles ? `Red Flag (${flags.length}): ${titles}` : 'Red Flag'
  }
  if (level === KYC_RISK_LEVELS.MEDIUM) {
    return titles ? `Review (${flags.length}): ${titles}` : 'Review'
  }
  if (level === KYC_RISK_LEVELS.VERIFIED) {
    return 'Verified OK'
  }
  return 'Clean'
}
