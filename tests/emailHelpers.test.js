import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  EMAIL_PLACEHOLDER_REFERENCE,
  EMAIL_TEMPLATE_SCOPE_LABELS,
  SUBSCRIBER_EMAIL_PRESETS,
  buildSubscriberEmailVariables,
  extractSubscriberEmailCandidates,
  filterEmailTemplatesForContext,
  formatEmailProviderLabel,
  isEmailBlockedByAllowlist,
  isInternalSwitchFiberEmail,
  isRecipientAllowed,
  isValidEmailAddress,
  normalizeAllowedRecipients,
  normalizeEmailTemplateRecord,
  parseContractLinkStatus,
  parseRecipientEmailList,
  pickDefaultSubscriberEmail,
  renderEmailTemplate,
  unwrapApiBlob,
  unwrapApiPayload
} from '../src/utils/emailHelpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('emailHelpers validation & internal email detection', () => {
  test('isInternalSwitchFiberEmail detects @switchfiber.ph addresses case-insensitively', () => {
    assert.equal(isInternalSwitchFiberEmail('staff@switchfiber.ph'), true)
    assert.equal(isInternalSwitchFiberEmail('  ADMIN@SwitchFiber.PH '), true)
    assert.equal(isInternalSwitchFiberEmail('customer@gmail.com'), false)
    assert.equal(isInternalSwitchFiberEmail(''), false)
  })

  test('isValidEmailAddress validates single strict email addresses', () => {
    assert.equal(isValidEmailAddress('customer@gmail.com'), true)
    assert.equal(isValidEmailAddress('  jane.doe+1@sub.domain.ph '), true)
    assert.equal(isValidEmailAddress(''), false)
    assert.equal(isValidEmailAddress('invalid@localhost'), false)
    assert.equal(isValidEmailAddress('a@b.com, c@d.com'), false)
    assert.equal(isValidEmailAddress('a@b.com; c@d.com'), false)
    assert.equal(isValidEmailAddress('line1@b.com\nline2'), false)
  })
})

describe('emailHelpers subscriber candidate extraction & default selection', () => {
  test('extracts deduplicated emails, excludes userEmail, and flags @switchfiber.ph staff emails', () => {
    const subscriber = {
      radiusUser: { name: 'sub01' },
      billingDetails: {
        id: 42,
        accountNo: '202312999',
        emailAddress: 'customer@gmail.com',
        userEmail: 'ignored-staff-modifier@gmail.com'
      }
    }
    const jobOrder = {
      id: 5251,
      applicantEmailAddress: 'CUSTOMER@gmail.com',
      emailAddress: 'agent@switchfiber.ph'
    }

    const candidates = extractSubscriberEmailCandidates(subscriber, jobOrder)
    assert.equal(candidates.length, 2)
    assert.deepEqual(candidates[0], {
      key: 'subscriber',
      label: 'Subscriber Email',
      email: 'customer@gmail.com',
      isInternal: false
    })
    assert.deepEqual(candidates[1], {
      key: 'joEmail',
      label: 'JO Email (Staff)',
      email: 'agent@switchfiber.ph',
      isInternal: true
    })
    assert.equal(pickDefaultSubscriberEmail(candidates), 'customer@gmail.com')
  })

  test('pickDefaultSubscriberEmail returns empty string when only internal staff email exists', () => {
    const candidates = extractSubscriberEmailCandidates(
      { id: 1, accountNo: '202300001', emailAddress: '' },
      { id: 10, applicantEmailAddress: '', emailAddress: 'heather@switchfiber.ph' }
    )
    assert.equal(candidates.length, 1)
    assert.equal(candidates[0].isInternal, true)
    assert.equal(pickDefaultSubscriberEmail(candidates), '')
  })
})

describe('emailHelpers contract link parsing, templates & unwrap helpers', () => {
  test('parseContractLinkStatus handles emailed marker, legacy link, and empty value', () => {
    const emailed = parseContractLinkStatus('emailed:2026-12-16T10:54:32Z|MSG123@host')
    assert.deepEqual(emailed, {
      isEmailed: true,
      emailedAtUtc: '2026-12-16T10:54:32Z',
      messageId: 'MSG123@host',
      isLegacyLink: false,
      raw: 'emailed:2026-12-16T10:54:32Z|MSG123@host'
    })

    const legacy = parseContractLinkStatus('1LQkDlQiQ7H1BXB6Pq8jh9dBN66gD4vUO/view?usp=sharing')
    assert.equal(legacy.isEmailed, false)
    assert.equal(legacy.isLegacyLink, true)

    const empty = parseContractLinkStatus('')
    assert.equal(empty.isEmailed, false)
    assert.equal(empty.isLegacyLink, false)
  })

  test('renders subscriber variables into email starter presets', () => {
    const vars = buildSubscriberEmailVariables(
      {
        fullName: 'Juan Dela Cruz',
        accountNo: '202312949',
        username: 'delacruzj',
        plan: 'SwitchNet - P999',
        accountBalance: 999,
        barangay: 'Lunsad',
        city: 'Binangonan'
      },
      null
    )
    const reminder = SUBSCRIBER_EMAIL_PRESETS.find(p => p.code === 'BILLING_REMINDER')
    assert.ok(reminder)
    const renderedSubject = renderEmailTemplate(reminder.subject, vars)
    const renderedBody = renderEmailTemplate(reminder.body, vars)
    assert.ok(renderedSubject.includes('202312949'))
    assert.ok(renderedBody.includes('Juan Dela Cruz'))
    assert.ok(renderedBody.includes('PHP 999.00'))
  })

  test('unwrapApiPayload and unwrapApiBlob handle both unwrapped interceptor data and raw AxiosResponse', () => {
    assert.deepEqual(unwrapApiPayload({ sent: true, logId: 5 }), { sent: true, logId: 5 })
    assert.deepEqual(unwrapApiPayload({ data: { sent: true } }), { sent: true })

    const fakeBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    assert.equal(unwrapApiBlob(fakeBlob), fakeBlob)
    assert.equal(unwrapApiBlob({ data: fakeBlob }), fakeBlob)
    const fallbackBlob = unwrapApiBlob(new Uint8Array([1, 2, 3]), 'application/pdf')
    assert.ok(fallbackBlob instanceof Blob)
  })
})

describe('Subscribers Email & Contract wiring in DynamicApiTable and EmailService', () => {
  test('DynamicApiTable.vue mounts SendEmailDialog, widens RadiusUser Actions, and fixes unwrap helpers', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    assert.ok(tableSrc.includes('SendEmailDialog'))
    assert.ok(tableSrc.includes('sfa-tracker-row-email-btn'))
    assert.ok(tableSrc.includes('sfa-tracker-view-email-btn'))
    assert.ok(tableSrc.includes('openSendEmailDialog'))
    assert.ok(tableSrc.includes("isRadiusUserEndpoint ? '240px'"))
    assert.ok(tableSrc.includes('unwrapApiPayload('))
    assert.ok(tableSrc.includes('unwrapApiBlob('))
  })

  test('EmailService and SendEmailDialog exist with required endpoints and controls', () => {
    const emailSvcSrc = readRepo('src/services/email.js')
    assert.ok(emailSvcSrc.includes("'/v2/email'"))
    assert.ok(emailSvcSrc.includes('/status'))
    assert.ok(emailSvcSrc.includes('/logs'))
    assert.ok(emailSvcSrc.includes('/send'))
    assert.ok(emailSvcSrc.includes('/contract/send'))

    const dialogSrc = readRepo('src/components/SendEmailDialog.vue')
    assert.ok(dialogSrc.includes('sfa-tracker-dialog-send-email'))
    assert.ok(dialogSrc.includes('Email History'))
    assert.ok(dialogSrc.includes('Attach Subscription Agreement PDF'))
    assert.ok(dialogSrc.includes('isRecipientBlockedByAllowlist'))
    assert.ok(dialogSrc.includes('hasStagingAllowlistOnly'))
  })
})

describe('emailHelpers Staging allowlist helpers', () => {
  test('normalizeAllowedRecipients filters invalid emails and deduplicates case-insensitively', () => {
    assert.deepEqual(
      normalizeAllowedRecipients([
        ' BlueGene37@gmail.com ',
        'bluegene37@gmail.com',
        'invalid-email',
        '',
        'contactus@switchfiber.ph'
      ]),
      ['BlueGene37@gmail.com', 'contactus@switchfiber.ph']
    )
    assert.deepEqual(normalizeAllowedRecipients(null), [])
  })

  test('isRecipientAllowed matches allowlist case-insensitively and allows any when empty', () => {
    const allowed = ['bluegene37@gmail.com', 'harmonyitco@gmail.com']
    assert.equal(isRecipientAllowed('BLUEGENE37@gmail.com', allowed), true)
    assert.equal(isRecipientAllowed('customer@gmail.com', allowed), false)
    assert.equal(isRecipientAllowed('', allowed), false)
    assert.equal(isRecipientAllowed('anyone@example.com', []), true)
  })

  test('isEmailBlockedByAllowlist blocks unlisted emails only when allowlist is active without redirect override', () => {
    const allowlistOnly = {
      hasRecipientAllowlist: true,
      hasRedirectOverride: false,
      allowedRecipients: ['bluegene37@gmail.com']
    }
    assert.equal(isEmailBlockedByAllowlist('bluegene37@gmail.com', allowlistOnly), false)
    assert.equal(isEmailBlockedByAllowlist('BLUEGENE37@GMAIL.COM', allowlistOnly), false)
    assert.equal(isEmailBlockedByAllowlist('customer@gmail.com', allowlistOnly), true)
    assert.equal(isEmailBlockedByAllowlist('', allowlistOnly), false)

    // Fail-closed if allowlist is configured on server but allowedRecipients list is empty/invalid
    assert.equal(
      isEmailBlockedByAllowlist('customer@gmail.com', {
        hasRecipientAllowlist: true,
        hasRedirectOverride: false,
        allowedRecipients: []
      }),
      true
    )

    // When redirect override is active or allowlist is inactive, allowlist check does not block
    assert.equal(
      isEmailBlockedByAllowlist('customer@gmail.com', {
        hasRecipientAllowlist: true,
        hasRedirectOverride: true,
        allowedRecipients: ['bluegene37@gmail.com']
      }),
      false
    )
    assert.equal(
      isEmailBlockedByAllowlist('customer@gmail.com', {
        hasRecipientAllowlist: false,
        hasRedirectOverride: false,
        allowedRecipients: []
      }),
      false
    )
  })
})

describe('emailHelpers provider formatting', () => {
  test('formatEmailProviderLabel maps Smtp, AzureEmail aliases, Resend, and custom providers', () => {
    assert.equal(formatEmailProviderLabel('Smtp'), 'Gmail SMTP')
    assert.equal(formatEmailProviderLabel('smtp'), 'Gmail SMTP')
    assert.equal(formatEmailProviderLabel(''), 'Gmail SMTP')
    assert.equal(formatEmailProviderLabel(null), 'Gmail SMTP')

    assert.equal(formatEmailProviderLabel('AzureEmail'), 'Azure Email')
    assert.equal(formatEmailProviderLabel('azure'), 'Azure Email')
    assert.equal(formatEmailProviderLabel('ACS'), 'Azure Email')
    assert.equal(formatEmailProviderLabel('AzureCommunicationServices'), 'Azure Email')

    assert.equal(formatEmailProviderLabel('Resend'), 'Resend')
    assert.equal(formatEmailProviderLabel('resend'), 'Resend')
    assert.equal(formatEmailProviderLabel('CustomProvider'), 'CustomProvider')
  })

  test('SendEmailDialog and MessageHistoryView use formatEmailProviderLabel', () => {
    assert.ok(readRepo('src/components/SendEmailDialog.vue').includes('formatEmailProviderLabel'))
    assert.ok(readRepo('src/views/MessageHistoryView.vue').includes('formatEmailProviderLabel'))
  })
})

describe('emailHelpers manual recipient override & comma-separated list parsing', () => {
  test('isEmailBlockedByAllowlist returns false when allowManualRecipientOverride is enabled', () => {
    assert.equal(
      isEmailBlockedByAllowlist('any-admin@example.com', {
        hasRecipientAllowlist: true,
        hasRedirectOverride: false,
        allowManualRecipientOverride: true,
        allowedRecipients: ['bluegene37@gmail.com']
      }),
      false
    )
  })

  test('parseRecipientEmailList validates single mode and rejects commas or semicolons', () => {
    assert.deepEqual(parseRecipientEmailList('single@example.com', { allowMultiple: false }), {
      emails: ['single@example.com'],
      invalid: [],
      duplicatesRemoved: 0,
      tooMany: false,
      hasDisallowedSeparator: false
    })

    const withComma = parseRecipientEmailList('a@example.com, b@example.com', { allowMultiple: false })
    assert.equal(withComma.hasDisallowedSeparator, true)

    const withSemicolon = parseRecipientEmailList('a@example.com; b@example.com', { allowMultiple: false })
    assert.equal(withSemicolon.hasDisallowedSeparator, true)

    const invalidSingle = parseRecipientEmailList('bad@localhost', { allowMultiple: false })
    assert.deepEqual(invalidSingle.invalid, ['bad@localhost'])
  })

  test('parseRecipientEmailList parses comma-separated lists, trims, deduplicates, and enforces limits', () => {
    const parsed = parseRecipientEmailList('  first@example.com , SECOND@example.com, first@example.com, ', {
      allowMultiple: true,
      maxCount: 10
    })
    assert.deepEqual(parsed, {
      emails: ['first@example.com', 'SECOND@example.com'],
      invalid: [],
      duplicatesRemoved: 1,
      tooMany: false,
      hasDisallowedSeparator: false
    })

    const withInvalid = parseRecipientEmailList('good@example.com, invalid-addr, also@bad', {
      allowMultiple: true
    })
    assert.deepEqual(withInvalid.emails, ['good@example.com'])
    assert.deepEqual(withInvalid.invalid, ['invalid-addr', 'also@bad'])

    const withSemicolon = parseRecipientEmailList('a@example.com; b@example.com', { allowMultiple: true })
    assert.equal(withSemicolon.hasDisallowedSeparator, true)

    const withNewline = parseRecipientEmailList('a@example.com\nb@example.com', { allowMultiple: true })
    assert.equal(withNewline.hasDisallowedSeparator, true)

    const tooMany = parseRecipientEmailList('u1@a.com, u2@a.com, u3@a.com', { allowMultiple: true, maxCount: 2 })
    assert.equal(tooMany.emails.length, 3)
    assert.equal(tooMany.tooMany, true)
  })

  test('SendEmailDialog and MessageHistoryView wire allowManualRecipientOverride and parseRecipientEmailList', () => {
    const dialogSrc = readRepo('src/components/SendEmailDialog.vue')
    assert.ok(dialogSrc.includes('allowManualRecipientOverride'))
    assert.ok(dialogSrc.includes('parseRecipientEmailList'))

    const historySrc = readRepo('src/views/MessageHistoryView.vue')
    assert.ok(historySrc.includes('allowManualRecipientOverride'))
  })
})

describe('Job Order Email & Contract popup wiring & Settings scope', () => {
  test('extractSubscriberEmailCandidates(null, jo) classifies JO applicant vs internal staff emails', () => {
    const jo = {
      id: 42,
      applicantEmailAddress: 'applicant@gmail.com',
      emailAddress: 'tech@switchfiber.ph'
    }
    const candidates = extractSubscriberEmailCandidates(null, jo)
    assert.equal(candidates.length, 2)
    assert.deepEqual(
      candidates.map(c => ({ key: c.key, label: c.label, isInternal: c.isInternal })),
      [
        { key: 'joApplicant', label: 'JO Applicant Email', isInternal: false },
        { key: 'joEmail', label: 'JO Email (Staff)', isInternal: true }
      ]
    )
    assert.equal(pickDefaultSubscriberEmail(candidates), 'applicant@gmail.com')

    const staffOnly = extractSubscriberEmailCandidates(null, {
      id: 43,
      emailAddress: 'installer@switchfiber.ph'
    })
    assert.equal(pickDefaultSubscriberEmail(staffOnly), '')
  })

  test('buildSubscriberEmailVariables(null, jo) resolves middleInitial and PascalCase JO fields', () => {
    const vars = buildSubscriberEmailVariables(null, {
      FirstName: 'Maria',
      MiddleInitial: 'C.',
      LastName: 'Santos',
      AccountNo: '20260042',
      Username: 'msantos',
      ChoosePlan: 'SwitchFiber 1500',
      Barangay: 'San Roque',
      City: 'Antipolo'
    })
    assert.equal(vars.fullName, 'Maria C. Santos')
    assert.equal(vars.accountNumber, '20260042')
    assert.equal(vars.username, 'msantos')
    assert.equal(vars.plan, 'SwitchFiber 1500')
    assert.equal(vars.barangay, 'San Roque')
    assert.equal(vars.city, 'Antipolo')
  })

  test('DynamicApiTable.vue wires JO Email & Contract row button, 304px width, entityType prop, and popup route', () => {
    const tableSrc = readRepo('src/components/DynamicApiTable.vue')
    assert.ok(tableSrc.includes('v-if="isRadiusUserEndpoint || isJobOrderEndpoint"'))
    assert.ok(tableSrc.includes("isJobOrderEndpoint ? '304px'"))
    assert.ok(tableSrc.includes(':entity-type="emailDialog.entityType"'))
    assert.ok(tableSrc.includes('@sent="onEmailDialogSent"'))
    assert.ok(tableSrc.includes("openSendEmailDialog(recordWithId, 'JOB_ORDER')"))
  })

  test('SendEmailDialog.vue supports JOB_ORDER mode and CommunicationSettingsPanel clarifies SO v2 scope', () => {
    const dialogSrc = readRepo('src/components/SendEmailDialog.vue')
    assert.ok(dialogSrc.includes('isJobOrderMode'))
    assert.ok(dialogSrc.includes('resolvedEntityType'))
    assert.ok(dialogSrc.includes('normalizeJobOrderForDialog'))
    assert.ok(
      dialogSrc.includes('extractSubscriberEmailCandidates(isJobOrderMode.value ? null : normalizedRecord.value, linkedJobOrder.value)')
    )

    const panelSrc = readRepo('src/components/CommunicationSettingsPanel.vue')
    assert.ok(panelSrc.includes('Service Order emails (v2)'))
  })
})

describe('emailHelpers DB template normalization, filtering & EmailTemplatesView wiring', () => {
  test('EMAIL_PLACEHOLDER_REFERENCE and EMAIL_TEMPLATE_SCOPE_LABELS cover expected scopes and tokens', () => {
    assert.equal(EMAIL_TEMPLATE_SCOPE_LABELS.SUBSCRIBER, 'Subscribers')
    assert.equal(EMAIL_TEMPLATE_SCOPE_LABELS.JOB_ORDER, 'Job Orders')
    assert.equal(EMAIL_TEMPLATE_SCOPE_LABELS.SERVICE_ORDER, 'Service Orders')
    assert.equal(EMAIL_TEMPLATE_SCOPE_LABELS.GENERAL, 'General')

    const tokens = new Set(EMAIL_PLACEHOLDER_REFERENCE.map(item => item.token))
    for (const expected of ['{{fullName}}', '{{accountNumber}}', '{{jobOrderId}}', '{{serviceOrderId}}', '{{hotline}}']) {
      assert.ok(tokens.has(expected), `Missing token ${expected}`)
    }
  })

  test('normalizeEmailTemplateRecord normalizes DB DTOs and legacy SUBSCRIBER_EMAIL_PRESETS', () => {
    const fromPreset = normalizeEmailTemplateRecord(SUBSCRIBER_EMAIL_PRESETS[0])
    assert.deepEqual(
      {
        code: fromPreset.code,
        name: fromPreset.name,
        scope: fromPreset.scope,
        category: fromPreset.category,
        attachContractDefault: fromPreset.attachContractDefault,
        isActive: fromPreset.isActive
      },
      {
        code: 'BILLING_REMINDER',
        name: 'Billing Balance Reminder',
        scope: 'SUBSCRIBER',
        category: 'CUSTOMER',
        attachContractDefault: false,
        isActive: true
      }
    )
    assert.ok(fromPreset.subjectTemplate.includes('{{accountNumber}}'))
    assert.ok(fromPreset.bodyTemplate.includes('{{fullName}}'))

    const fromDto = normalizeEmailTemplateRecord({
      Id: 12,
      Code: 'jo_contract',
      Name: 'JO Welcome',
      Scope: 'JOB_ORDER',
      Category: 'CONTRACT',
      SubjectTemplate: 'Welcome JO #{{jobOrderId}}',
      BodyTemplate: 'Body text',
      AttachContractDefault: true,
      IsActive: false,
      IsDefault: true,
      SortOrder: 5
    })
    assert.equal(fromDto.id, 12)
    assert.equal(fromDto.code, 'JO_CONTRACT')
    assert.equal(fromDto.scope, 'JOB_ORDER')
    assert.equal(fromDto.category, 'CONTRACT')
    assert.equal(fromDto.attachContractDefault, true)
    assert.equal(fromDto.isActive, false)
    assert.equal(fromDto.isDefault, true)
    assert.equal(fromDto.sortOrder, 5)
  })

  test('filterEmailTemplatesForContext orders by context priority and excludes inactive unless requested', () => {
    const mixed = [
      { id: 1, code: 'GEN_1', name: 'General', scope: 'GENERAL', subjectTemplate: 'S', bodyTemplate: 'B', isActive: true, sortOrder: 10 },
      { id: 2, code: 'SUB_2', name: 'Sub B', scope: 'SUBSCRIBER', subjectTemplate: 'S', bodyTemplate: 'B', isActive: true, sortOrder: 20 },
      { id: 3, code: 'SUB_1', name: 'Sub A', scope: 'SUBSCRIBER', subjectTemplate: 'S', bodyTemplate: 'B', isActive: true, sortOrder: 10 },
      { id: 4, code: 'JO_1', name: 'JO Active', scope: 'JOB_ORDER', subjectTemplate: 'S', bodyTemplate: 'B', isActive: true, sortOrder: 10 },
      { id: 5, code: 'JO_OFF', name: 'JO Inactive', scope: 'JOB_ORDER', subjectTemplate: 'S', bodyTemplate: 'B', isActive: false, sortOrder: 1 },
      { id: 6, code: 'SO_1', name: 'SO Active', scope: 'SERVICE_ORDER', subjectTemplate: 'S', bodyTemplate: 'B', isActive: true, sortOrder: 10 }
    ]

    assert.deepEqual(
      filterEmailTemplatesForContext(mixed, 'JOB_ORDER').map(t => t.code),
      ['JO_1', 'SUB_1', 'SUB_2', 'GEN_1']
    )
    assert.deepEqual(
      filterEmailTemplatesForContext(mixed, 'SUBSCRIBER').map(t => t.code),
      ['SUB_1', 'SUB_2', 'GEN_1']
    )
    assert.deepEqual(
      filterEmailTemplatesForContext(mixed, 'SERVICE_ORDER').map(t => t.code),
      ['SO_1', 'SUB_1', 'SUB_2', 'GEN_1']
    )
    assert.deepEqual(
      filterEmailTemplatesForContext(mixed, 'JOB_ORDER', { includeInactive: true }).map(t => t.code),
      ['JO_OFF', 'JO_1', 'SUB_1', 'SUB_2', 'GEN_1']
    )
  })

  test('buildSubscriberEmailVariables resolves jobOrderId when JO is provided', () => {
    const vars = buildSubscriberEmailVariables(null, { id: 5251, AccountNo: '20260042' })
    assert.equal(vars.jobOrderId, '5251')
  })

  test('EmailService, EmailTemplatesView, and SendEmailDialog wire DB templates CRUD with fallback', () => {
    const svcSrc = readRepo('src/services/email.js')
    assert.ok(svcSrc.includes('getTemplates'))
    assert.ok(svcSrc.includes('createTemplate'))
    assert.ok(svcSrc.includes('updateTemplate'))
    assert.ok(svcSrc.includes('deleteTemplate'))
    assert.ok(svcSrc.includes('/templates'))

    const viewSrc = readRepo('src/views/EmailTemplatesView.vue')
    assert.ok(viewSrc.includes('EmailService.getTemplates'))
    assert.ok(viewSrc.includes('EmailService.createTemplate'))
    assert.ok(viewSrc.includes('EmailService.updateTemplate'))
    assert.ok(viewSrc.includes('EmailService.deleteTemplate'))

    const dialogSrc = readRepo('src/components/SendEmailDialog.vue')
    assert.ok(dialogSrc.includes('EmailService.getTemplates'))
    assert.ok(dialogSrc.includes('filterEmailTemplatesForContext'))
    assert.ok(dialogSrc.includes('SUBSCRIBER_EMAIL_PRESETS'))
    assert.ok(dialogSrc.includes('usingFallbackTemplates'))
  })
})
