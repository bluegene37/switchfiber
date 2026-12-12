// Gene - Dec, 2, 2026: Unit and structural wiring tests for Automated Application KYC & Red-Flag Checker
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  KYC_RISK_LEVELS,
  KYC_OVERRIDE_STORAGE_KEY,
  getApplicationKycKey,
  normalizeKycPhone,
  normalizeKycEmail,
  normalizeKycName,
  hasDocumentValue,
  isTruthyAgreement,
  loadKycOverrides,
  saveKycOverrides,
  setApplicationKycVerified,
  evaluateSingleApplication,
  evaluateApplicationsBatch,
  summarizeKycEvaluations,
  matchesKycFilter,
  getKycBadgeMeta,
  formatKycExportText
} from '../src/utils/applicationKycChecker.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const tableSource = fs.readFileSync(path.resolve(__dirname, '../src/components/DynamicApiTable.vue'), 'utf8')
const cardSource = fs.readFileSync(path.resolve(__dirname, '../src/components/ApplicationKycCard.vue'), 'utf8')
const listSource = fs.readFileSync(path.resolve(__dirname, '../src/views/ApplicationList.vue'), 'utf8')

const stripHtmlComments = (src) => src.replace(/<!--[\s\S]*?-->/g, '')
const stripBlockComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '')

const makeLegitApp = (overrides = {}) => ({
  id: 1001,
  applicationid: 'APP-1001',
  firstName: 'Marisol',
  lastName: 'Reyes',
  mobileNumber: '09178234561',
  secondaryMobileNumber: '',
  emailAddress: 'marisol.reyes@gmail.com',
  region: 'Rizal',
  city: 'Binangonan',
  barangay: 'Calumpang',
  installationAddress: '48 Bonifacio Street, Purok 2',
  governmentValidId: 'gov_id_1001.jpg',
  secondGovernmentValidId: '',
  houseFrontPicture: 'house_1001.jpg',
  proofOfBilling: 'meralco_bill_1001.jpg',
  documentPicture: '',
  termsAndConditionsAgreement: 'Yes, I Agree',
  remarks: 'Confirmed fiber coverage near basketball court',
  status: 'Schedule',
  dateTime: '2026-12-01T09:00:00.000Z',
  ...overrides
})

describe('Application KYC Normalizers', () => {
  test('normalizeKycPhone standardizes Philippine mobile variants', () => {
    assert.equal(normalizeKycPhone('0917 123-4567'), '09171234567')
    assert.equal(normalizeKycPhone('9171234567'), '09171234567')
    assert.equal(normalizeKycPhone('+63 (917) 123.4567'), '09171234567')
    assert.equal(normalizeKycPhone('639171234567'), '09171234567')
    assert.equal(normalizeKycPhone(''), '')
    assert.equal(normalizeKycPhone(null), '')
  })

  test('normalizeKycEmail, normalizeKycName, hasDocumentValue, and isTruthyAgreement handle edge cases', () => {
    assert.equal(normalizeKycEmail('  USER@Example.COM '), 'user@example.com')
    assert.equal(normalizeKycName({ firstName: 'Maria-Clara', lastName: 'De Los Santos!' }), 'maria clara de los santos')

    assert.equal(hasDocumentValue('id_photo.jpg'), true)
    assert.equal(hasDocumentValue('data:image/jpeg;base64,abc'), true)
    assert.equal(hasDocumentValue('-'), false)
    assert.equal(hasDocumentValue('null'), false)
    assert.equal(hasDocumentValue('N/A'), false)
    assert.equal(hasDocumentValue(''), false)

    assert.equal(isTruthyAgreement(true), true)
    assert.equal(isTruthyAgreement('Yes, I Agree'), true)
    assert.equal(isTruthyAgreement('1'), true)
    assert.equal(isTruthyAgreement('false'), false)
    assert.equal(isTruthyAgreement(''), false)
  })
})

describe('Application KYC Duplicate Detection', () => {
  test('flags duplicate primary/secondary mobile, email, and name+location with accurate relatedMatches excluding self', () => {
    const app1 = makeLegitApp({
      id: 1,
      applicationid: 'APP-1',
      firstName: 'Roberto',
      lastName: 'Mendoza',
      mobileNumber: '09175551111',
      emailAddress: 'roberto.mendoza@gmail.com',
      barangay: 'San Isidro',
      city: 'Antipolo',
      installationAddress: '12 Mabini Extension Lot 4'
    })
    const app2 = makeLegitApp({
      id: 2,
      applicationid: 'APP-2',
      firstName: 'Roberto',
      lastName: 'Mendoza',
      mobileNumber: '09182223333',
      secondaryMobileNumber: '+639175551111',
      emailAddress: 'roberto.mendoza@gmail.com',
      barangay: 'San Isidro',
      city: 'Antipolo',
      installationAddress: '12 Mabini Extension Lot 4'
    })
    const app3 = makeLegitApp({
      id: 3,
      applicationid: 'APP-3',
      firstName: 'Carla',
      lastName: 'Villanueva',
      mobileNumber: '09198887777',
      emailAddress: 'carla.v@gmail.com',
      barangay: 'Bagumbayan',
      city: 'Taguig',
      installationAddress: '88 Rizal Avenue Corner 5th'
    })

    const batch = evaluateApplicationsBatch([app1, app2, app3])
    const ev1 = batch.byKey.get('APP-1')
    const ev2 = batch.byKey.get('APP-2')
    const ev3 = batch.byKey.get('APP-3')

    assert.equal(ev1.level, KYC_RISK_LEVELS.HIGH)
    assert.ok(ev1.flags.some(f => f.code === 'DUPLICATE_MOBILE'))
    assert.ok(ev1.flags.some(f => f.code === 'DUPLICATE_EMAIL'))
    assert.ok(ev1.flags.some(f => f.code === 'DUPLICATE_NAME_LOCATION'))
    // Exact same applicant & address should not double-penalize DUPLICATE_ADDRESS
    assert.equal(ev1.flags.some(f => f.code === 'DUPLICATE_ADDRESS'), false)

    const mobFlag1 = ev1.flags.find(f => f.code === 'DUPLICATE_MOBILE')
    assert.deepEqual(mobFlag1.relatedMatches.map(m => m.key), ['APP-2'])
    assert.equal(ev2.flags.find(f => f.code === 'DUPLICATE_MOBILE').relatedMatches.map(m => m.key)[0], 'APP-1')

    assert.equal(ev3.level, KYC_RISK_LEVELS.CLEAN)
    assert.equal(ev3.flags.length, 0)
  })

  test('flags DUPLICATE_ADDRESS when different applicant names use the exact same installation address', () => {
    const app1 = makeLegitApp({
      id: 11,
      applicationid: 'APP-11',
      firstName: 'Pedro',
      lastName: 'Bautista',
      mobileNumber: '09171110001',
      emailAddress: 'pedro@gmail.com',
      barangay: 'Poblacion',
      installationAddress: '77 Sampaguita Street Block 5'
    })
    const app2 = makeLegitApp({
      id: 12,
      applicationid: 'APP-12',
      firstName: 'Lucia',
      lastName: 'Fernandez',
      mobileNumber: '09171110002',
      emailAddress: 'lucia@gmail.com',
      barangay: 'Poblacion',
      installationAddress: '77 Sampaguita Street Block 5'
    })

    const batch = evaluateApplicationsBatch([app1, app2])
    const ev1 = batch.byKey.get('APP-11')
    assert.equal(ev1.level, KYC_RISK_LEVELS.MEDIUM)
    const addrFlag = ev1.flags.find(f => f.code === 'DUPLICATE_ADDRESS')
    assert.ok(addrFlag)
    assert.equal(addrFlag.relatedMatches[0].key, 'APP-12')
  })

  test('flags RAPID_SUBMISSION_BURST when 3+ rows share contact details within 24 hours', () => {
    const rows = [
      makeLegitApp({ id: 21, applicationid: 'APP-21', firstName: 'Ana', lastName: 'Lopez', mobileNumber: '09174445555', emailAddress: 'ana1@gmail.com', installationAddress: '101 Maharlika Rd', dateTime: '2026-12-01T08:00:00.000Z' }),
      makeLegitApp({ id: 22, applicationid: 'APP-22', firstName: 'Bea', lastName: 'Garcia', mobileNumber: '09174445555', emailAddress: 'bea2@gmail.com', installationAddress: '202 Maharlika Rd', dateTime: '2026-12-01T14:00:00.000Z' }),
      makeLegitApp({ id: 23, applicationid: 'APP-23', firstName: 'Cris', lastName: 'Ramos', mobileNumber: '09174445555', emailAddress: 'cris3@gmail.com', installationAddress: '303 Maharlika Rd', dateTime: '2026-12-01T20:00:00.000Z' })
    ]

    const batch = evaluateApplicationsBatch(rows)
    const ev = batch.byKey.get('APP-21')
    assert.ok(ev.flags.some(f => f.code === 'RAPID_SUBMISSION_BURST'))
    assert.ok(ev.flags.some(f => f.code === 'DUPLICATE_MOBILE'))
  })
})

describe('Application KYC Bogus, Scam & Document Completeness Heuristics', () => {
  test('legitimate complete Filipino application scores 0 and is Clean', () => {
    const clean = makeLegitApp()
    const ev = evaluateSingleApplication(clean)
    assert.equal(ev.level, KYC_RISK_LEVELS.CLEAN)
    assert.equal(ev.score, 0)
    assert.equal(ev.isFlagged, false)
    assert.equal(ev.flags.length, 0)
  })

  test('detects gibberish/dummy names, placeholder names, fake mobiles, disposable/dummy emails, vague addresses, and suspicious remarks', () => {
    const bogus = makeLegitApp({
      id: 99,
      applicationid: 'APP-99',
      firstName: 'Test',
      lastName: 'Asdf',
      mobileNumber: '09123456789',
      emailAddress: 'spammer@mailinator.com',
      installationAddress: 'test',
      remarks: 'Suspected bogus scam account - blacklisted'
    })

    const ev = evaluateSingleApplication(bogus)
    assert.equal(ev.level, KYC_RISK_LEVELS.HIGH)
    assert.equal(ev.isFlagged, true)
    assert.equal(ev.score, 100)
    const codes = ev.flags.map(f => f.code)
    assert.ok(codes.includes('SUSPICIOUS_NAME'))
    assert.ok(codes.includes('INVALID_OR_FAKE_MOBILE'))
    assert.ok(codes.includes('SUSPICIOUS_EMAIL'))
    assert.ok(codes.includes('SUSPICIOUS_ADDRESS'))
    assert.ok(codes.includes('SUSPICIOUS_REMARKS'))

    const placeholder = evaluateSingleApplication(makeLegitApp({
      id: 100,
      applicationid: 'APP-100',
      firstName: 'Juan',
      lastName: 'Dela Cruz'
    }))
    assert.equal(placeholder.level, KYC_RISK_LEVELS.MEDIUM)
    const placeholderFlag = placeholder.flags.find(f => f.code === 'SUSPICIOUS_NAME')
    assert.equal(placeholderFlag.severity, 'medium')
    assert.match(placeholderFlag.detail, /placeholder/i)

    const dummyLocalEmail = evaluateSingleApplication(makeLegitApp({
      id: 101,
      applicationid: 'APP-101',
      emailAddress: 'test@gmail.com'
    }))
    assert.equal(dummyLocalEmail.level, KYC_RISK_LEVELS.HIGH)
    assert.ok(dummyLocalEmail.flags.some(f => f.code === 'SUSPICIOUS_EMAIL'))

    const badPhone = evaluateSingleApplication(makeLegitApp({
      id: 102,
      applicationid: 'APP-102',
      mobileNumber: '09000000000'
    }))
    assert.ok(badPhone.flags.some(f => f.code === 'INVALID_OR_FAKE_MOBILE'))
  })

  test('checks KYC documents & agreement safely, respects either-or proof/doc, ignores sparse rows, and re-evaluates live hydrated photos', () => {
    const missingDocs = makeLegitApp({
      id: 201,
      applicationid: 'APP-201',
      governmentValidId: '-',
      secondGovernmentValidId: '',
      houseFrontPicture: '',
      proofOfBilling: '',
      documentPicture: 'null',
      termsAndConditionsAgreement: ''
    })
    const evMissing = evaluateSingleApplication(missingDocs)
    const missingCodes = evMissing.flags.map(f => f.code)
    assert.equal(evMissing.level, KYC_RISK_LEVELS.HIGH)
    assert.equal(evMissing.score, 75)
    assert.ok(missingCodes.includes('MISSING_GOV_ID'))
    assert.ok(missingCodes.includes('MISSING_HOUSE_PHOTO'))
    assert.ok(missingCodes.includes('MISSING_PROOF_OR_DOC'))
    assert.ok(missingCodes.includes('MISSING_AGREEMENT'))

    const missingOnlyGovId = evaluateSingleApplication(makeLegitApp({
      id: 2011,
      applicationid: 'APP-2011',
      governmentValidId: '-'
    }))
    assert.equal(missingOnlyGovId.level, KYC_RISK_LEVELS.MEDIUM)
    assert.equal(missingOnlyGovId.score, 30)

    // Either-or Proof of Billing / Document Picture passes when only documentPicture is supplied
    const eitherOrOk = evaluateSingleApplication(makeLegitApp({
      id: 202,
      applicationid: 'APP-202',
      proofOfBilling: '',
      documentPicture: 'company_id_202.jpg'
    }))
    assert.equal(eitherOrOk.flags.some(f => f.code === 'MISSING_PROOF_OR_DOC'), false)

    // Sparse row without doc keys should NOT trigger missing-doc flags
    const sparseRow = {
      id: 203,
      firstName: 'Elena',
      lastName: 'Navarro',
      mobileNumber: '09179998888',
      emailAddress: 'elena.navarro@gmail.com',
      installationAddress: '15 Mabini Street Subdivision',
      city: 'Cainta',
      barangay: 'San Juan'
    }
    const evSparse = evaluateSingleApplication(sparseRow)
    assert.equal(evSparse.level, KYC_RISK_LEVELS.CLEAN)

    // Live View Details hydration clears missing-doc flags while preserving duplicate match
    const dupRowA = makeLegitApp({
      id: 204,
      applicationid: 'APP-204',
      mobileNumber: '09173332222',
      governmentValidId: '',
      houseFrontPicture: ''
    })
    const dupRowB = makeLegitApp({
      id: 205,
      applicationid: 'APP-205',
      firstName: 'Other',
      lastName: 'Person',
      emailAddress: 'other.person@gmail.com',
      installationAddress: '99 Katipunan Ave',
      mobileNumber: '09173332222'
    })
    const batch = evaluateApplicationsBatch([dupRowA, dupRowB])
    const hydratedRecord = {
      ...dupRowA,
      governmentValidId: 'data:image/jpeg;base64,/9j/4AAQ',
      houseFrontPicture: 'data:image/jpeg;base64,/9j/4AAQ'
    }
    const evHydrated = evaluateSingleApplication(hydratedRecord, batch)
    assert.equal(evHydrated.flags.some(f => f.code === 'MISSING_GOV_ID'), false)
    assert.equal(evHydrated.flags.some(f => f.code === 'MISSING_HOUSE_PHOTO'), false)
    assert.ok(evHydrated.flags.some(f => f.code === 'DUPLICATE_MOBILE'))
  })
})

describe('Application KYC Overrides, Filtering, Badges & Exports', () => {
  test('persists Verified OK overrides cleanly and handles null or corrupt storage safely', () => {
    const store = new Map()
    const mockStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    }

    assert.deepEqual(loadKycOverrides(null), {})
    mockStorage.setItem(KYC_OVERRIDE_STORAGE_KEY, '{corrupt json')
    assert.deepEqual(loadKycOverrides(mockStorage), {})

    const app = makeLegitApp({ id: 301, applicationid: 'APP-301', firstName: 'Test', lastName: 'User' })
    let overrides = setApplicationKycVerified({}, app, {
      verified: true,
      verifiedBy: 'SuperAdmin',
      nowIso: '2026-12-02T01:00:00.000Z'
    })
    assert.equal(saveKycOverrides(overrides, mockStorage), true)

    const loaded = loadKycOverrides(mockStorage)
    assert.equal(loaded['APP-301'].verifiedBy, 'SuperAdmin')

    const evVerified = evaluateSingleApplication(app, null, loaded)
    assert.equal(evVerified.level, KYC_RISK_LEVELS.VERIFIED)
    assert.equal(evVerified.rawLevel, KYC_RISK_LEVELS.HIGH)
    assert.equal(evVerified.isFlagged, false)
    assert.equal(evVerified.rawFlagged, true)
    assert.equal(evVerified.isVerifiedOverride, true)
    assert.ok(evVerified.flags.length > 0)

    overrides = setApplicationKycVerified(loaded, app, { verified: false })
    assert.equal(overrides['APP-301'], undefined)
  })

  test('matchesKycFilter, getKycBadgeMeta, formatKycExportText, and summarizeKycEvaluations work across all levels', () => {
    const cleanApp = makeLegitApp({ id: 401, applicationid: 'APP-401', installationAddress: '10 Mabini St Purok 1' })
    const medApp = makeLegitApp({ id: 402, applicationid: 'APP-402', firstName: 'Juan', lastName: 'Dela Cruz', emailAddress: 'jdc@gmail.com', mobileNumber: '09172223331', installationAddress: '20 Rizal St Purok 2' })
    const highApp = makeLegitApp({ id: 403, applicationid: 'APP-403', firstName: 'Fake', lastName: 'Bot', emailAddress: 'fake.bot@mailinator.com', mobileNumber: '09123456789', installationAddress: '30 Luna St Purok 3' })
    const verifiedApp = makeLegitApp({ id: 404, applicationid: 'APP-404', firstName: 'John', lastName: 'Doe', emailAddress: 'john.doe@gmail.com', mobileNumber: '09172223332', installationAddress: '40 Bonifacio St Purok 4' })

    const overrides = setApplicationKycVerified({}, verifiedApp, { verified: true, verifiedBy: 'Admin' })
    const batch = evaluateApplicationsBatch([cleanApp, medApp, highApp, verifiedApp], overrides)

    const evClean = batch.byKey.get(getApplicationKycKey(cleanApp))
    const evMed = batch.byKey.get(getApplicationKycKey(medApp))
    const evHigh = batch.byKey.get(getApplicationKycKey(highApp))
    const evVerified = batch.byKey.get(getApplicationKycKey(verifiedApp))

    assert.equal(matchesKycFilter(evHigh, ''), true)
    assert.equal(matchesKycFilter(evHigh, 'flagged'), true)
    assert.equal(matchesKycFilter(evMed, 'flagged'), true)
    assert.equal(matchesKycFilter(evClean, 'flagged'), false)
    assert.equal(matchesKycFilter(evVerified, 'flagged'), false)
    assert.equal(matchesKycFilter(evHigh, 'high'), true)
    assert.equal(matchesKycFilter(evMed, 'high'), false)
    assert.equal(matchesKycFilter(evVerified, 'verified'), true)
    assert.equal(matchesKycFilter(evClean, 'clean'), true)

    assert.match(getKycBadgeMeta(evHigh).label, /^Red Flag/)
    assert.match(getKycBadgeMeta(evMed).label, /^Review/)
    assert.equal(getKycBadgeMeta(evVerified).label, 'Verified OK')
    assert.equal(getKycBadgeMeta(evClean).label, 'Clean')

    assert.match(formatKycExportText(evHigh), /^Red Flag \(\d+\):/)
    assert.match(formatKycExportText(evMed), /^Review \(\d+\):/)
    assert.equal(formatKycExportText(evVerified), 'Verified OK')
    assert.equal(formatKycExportText(evClean), 'Clean')

    const summary = summarizeKycEvaluations([cleanApp, medApp, highApp, verifiedApp], r => batch.byKey.get(getApplicationKycKey(r)))
    assert.deepEqual(summary, {
      total: 4,
      flagged: 2,
      high: 1,
      medium: 1,
      verified: 1,
      clean: 1
    })
  })
})

describe('Structural Integration Wiring across DynamicApiTable, ApplicationKycCard & ApplicationList', () => {
  test('DynamicApiTable registers virtual kycRisk column, renders ApplicationKycCard, handles actions/exports, and exposes counts', () => {
    const activeTemplate = stripHtmlComments(tableSource.slice(tableSource.indexOf('<template>'), tableSource.indexOf('<script setup>')))
    const activeScript = stripBlockComments(tableSource.slice(tableSource.indexOf('<script setup>')))

    assert.match(activeScript, /import ApplicationKycCard from '\.\/ApplicationKycCard\.vue'/)
    assert.match(activeScript, /from '\.\.\/utils\/applicationKycChecker'/)
    assert.match(activeScript, /kycFilter:\s*\{[\s\S]*?type:\s*String/)
    assert.match(activeScript, /const APPLICATION_COLUMNS = \[\s*'id',[\s\S]{0,250}'status',\s*'kycRisk'/)
    assert.match(activeScript, /isApplicationEndpoint\.value && normKey === 'kycrisk'/)
    assert.match(activeScript, /formatKycExportText\(getApplicationKycEvaluation\(row\)\)/)
    assert.match(activeScript, /applicationKycCounts/)

    // assert.match(activeTemplate, /:sortable="col !== 'kycRisk'"/)
    // Gene - Dec, 12, 2026: sortable now also checks v2 endpoint sort whitelist
    assert.match(activeTemplate, /:sortable="col !== 'kycRisk' && \(!isV2ReadMode \|\| isV2SortableColumn\(endpoint, col\)\)"/)
    assert.match(activeTemplate, /v-else-if="isApplicationEndpoint && col === 'kycRisk'"/)
    assert.match(activeTemplate, /sfa-kyc-badge-trigger/)
    assert.match(activeTemplate, /<ApplicationKycCard[\s\S]*?@mark-status="handleApplicationKycStatusAction"/)
    assert.match(activeTemplate, /@toggle-verified="handleApplicationKycToggleVerified"/)
    assert.match(activeTemplate, /@inspect-related="inspectRelatedApplicationById"/)
  })

  test('ApplicationKycCard renders admin quick actions and related match inspection chips', () => {
    assert.match(cardSource, /sfa-tracker-application-kyc-card/)
    assert.match(cardSource, /Mark as Duplicate/)
    assert.match(cardSource, /Mark as Cancelled/)
    assert.match(cardSource, /Mark Verified OK/)
    assert.match(cardSource, /Undo Verification/)
    assert.match(cardSource, /defineEmits\(\['mark-status', 'toggle-verified', 'inspect-related'\]\)/)
  })

  test('ApplicationList wires Flagged chip, red-flag alert, client-side :kyc-filter, and keeps activeFilterParams date-only', () => {
    const activeTemplate = stripHtmlComments(listSource.slice(listSource.indexOf('<template>'), listSource.indexOf('<script setup>')))
    assert.match(activeTemplate, /sfa-tracker-application-list-kyc-filter-btn/)
    assert.match(activeTemplate, /sfa-tracker-application-list-kyc-alert/)
    assert.match(activeTemplate, /:kyc-filter="kycRiskFilter"/)

    assert.match(listSource, /const kycRiskFilter = ref\(''\)/)
    assert.match(listSource, /table\.applicationKycCounts/)
    assert.match(listSource, /kycRiskFilter\.value = ''/)

    // activeFilterParams must never send kycFilter upstream
    const paramsMatch = listSource.match(/const activeFilterParams = computed\(\(\) => \{[\s\S]*?\n\}\)/)
    assert.ok(paramsMatch, 'activeFilterParams computed must exist')
    assert.doesNotMatch(paramsMatch[0], /kycRiskFilter/)
  })
})
