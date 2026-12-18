import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ACCESS_LEVEL_CATALOG,
  getAccessLevelShortCode,
  isAdminAccessLevel,
  isAdminOrSuperAdminAccessLevel,
  isSuperAdminAccessLevel
} from '../src/constants/accessLevelCatalog.js'
import {
  applyItexmoQuickActivation,
  buildCommunicationDraft,
  buildProviderDraftTestOverrides,
  computeCommunicationDiff,
  formatSessionCountdown,
  formatSmsProviderLabel,
  getIntegrationSourceMeta,
  getIntegrationStatusMeta
} from '../src/utils/integrationSettingsHelpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const readRepo = (relPath) => fs.readFileSync(path.join(repoRoot, relPath), 'utf8')

describe('ADM1 Admin access level & integration RBAC helpers', () => {
  test('registers ADM1 without hardcoding Staging (112) or Prod (108) numeric IDs', () => {
    const adminEntry = ACCESS_LEVEL_CATALOG.find(a => a.shortCode === 'ADM1')
    assert.ok(adminEntry)
    assert.equal(adminEntry.id, null)
    assert.equal(adminEntry.code, 'admin')
    assert.equal(adminEntry.name, 'Admin')

    assert.equal(getAccessLevelShortCode('Admin'), 'ADM1')
    assert.equal(getAccessLevelShortCode('Admin (ADM1)'), 'ADM1')
    assert.equal(getAccessLevelShortCode({ shortCode: 'ADM1' }), 'ADM1')

    // Numeric IDs without name/code must not classify as Admin
    assert.equal(isAdminAccessLevel({ id: 112 }), false)
    assert.equal(isAdminAccessLevel({ id: 108 }), false)
  })

  test('isAdminOrSuperAdminAccessLevel permits SA1 and ADM1 and rejects non-admin roles', () => {
    assert.equal(isSuperAdminAccessLevel('Super Admin (SA1)'), true)
    assert.equal(isAdminAccessLevel('Admin (ADM1)'), true)
    assert.equal(isAdminOrSuperAdminAccessLevel('Super Admin (SA1)'), true)
    assert.equal(isAdminOrSuperAdminAccessLevel('Admin (ADM1)'), true)
    assert.equal(isAdminOrSuperAdminAccessLevel({ accessLevelName: 'Admin' }), true)

    assert.equal(isAdminOrSuperAdminAccessLevel('Developer (DEV1)'), false)
    assert.equal(isAdminOrSuperAdminAccessLevel('Billing Manager (BM1)'), false)
    assert.equal(isAdminOrSuperAdminAccessLevel('Guest (GST1)'), false)
    assert.equal(isAdminOrSuperAdminAccessLevel(null), false)
  })
})

describe('integrationSettingsHelpers state, status badges, and secret-safe diffing', () => {
  const sampleState = {
    environmentName: 'Staging',
    schemaReady: true,
    encryptionReady: true,
    email: {
      enabled: true,
      provider: 'AzureEmail',
      fromEmail: 'contactus@switchfiber.ph',
      fromName: 'SwitchFiber Support',
      replyToEmail: 'contactus@switchfiber.ph',
      redirectAllTo: '',
      allowedRecipients: 'admin@switchfiber.ph',
      allowManualRecipientOverride: true,
      subjectPrefix: '[STAGING] ',
      requireActiveActor: true,
      timeoutSeconds: 30,
      smtp: {
        host: 'smtp.gmail.com',
        port: 587,
        useSsl: true,
        username: 'contactus@switchfiber.ph',
        password: { hasValue: true, maskedHint: '••••••••abcd', source: 'Database' }
      },
      azure: {
        senderAddress: 'DoNotReply@test.azurecomm.net',
        waitForCompletion: true,
        connectionString: { hasValue: true, maskedHint: 'endpoint=test;accesskey=••••1234', source: 'Database' }
      },
      resend: {
        baseUrl: 'https://api.resend.com',
        fromEmail: 'noreply@switchfiber.ph',
        fromName: 'SwitchFiber Support',
        timeoutSeconds: 10,
        apiKey: { hasValue: false, maskedHint: null, source: 'NotConfigured' }
      }
    },
    sms: {
      enabled: true,
      provider: 'Semaphore',
      dryRun: true,
      senderName: 'SwitchFiber',
      redirectAllTo: '',
      messagePrefix: '',
      requireActiveActor: true,
      timeoutSeconds: 20,
      maxMessageLength: 640,
      duplicateCooldownSeconds: 300,
      perRecipientHourlyLimit: 5,
      dailyGlobalLimit: 500,
      balanceCacheSeconds: 120,
      internalApiKey: { hasValue: false, maskedHint: null, source: 'NotConfigured' },
      m360WebhookSecret: { hasValue: false, maskedHint: null, source: 'NotConfigured' },
      itexmo: {
        baseUrl: 'https://api.itexmo.com/api',
        email: 'sms@switchfiber.ph',
        senderId: '',
        password: { hasValue: false, maskedHint: null, source: 'NotConfigured' },
        apiCode: { hasValue: false, maskedHint: null, source: 'NotConfigured' }
      },
      semaphore: {
        baseUrl: 'https://api.semaphore.co/api/v4',
        senderName: 'SwitchFiber',
        usePriorityEndpoint: false,
        apiKey: { hasValue: true, maskedHint: '••••••••9999', source: 'Database' }
      },
      m360: {
        baseUrl: 'https://api.m360.com.ph/v3/api',
        shortcodeMask: '',
        isIntl: false,
        appKey: { hasValue: false, maskedHint: null, source: 'NotConfigured' },
        appSecret: { hasValue: false, maskedHint: null, source: 'NotConfigured' }
      }
    }
  }

  test('status, source, and countdown formatters map expected labels', () => {
    assert.equal(getIntegrationStatusMeta('WORKING').label, 'Working')
    assert.equal(getIntegrationStatusMeta('FAILED').label, 'Not Working')
    assert.equal(getIntegrationStatusMeta('CONFIGURED_UNTESTED').label, 'Configured — Untested')
    assert.equal(getIntegrationStatusMeta('NOT_CONFIGURED').label, 'Not Yet Configured')
    assert.equal(getIntegrationStatusMeta('KEY_ERROR').label, 'Key Error')
    assert.equal(getIntegrationStatusMeta('READY').label, 'Ready')

    assert.equal(getIntegrationSourceMeta('Database').label, 'Database (Encrypted)')
    assert.equal(getIntegrationSourceMeta('ServerConfig').label, 'Server Config')

    const now = Date.parse('2026-12-17T00:00:00Z')
    assert.equal(formatSessionCountdown('2026-12-17T00:05:09Z', now), '05:09')
    assert.equal(formatSessionCountdown('2026-12-16T23:59:59Z', now), 'Expired')
  })

  test('computeCommunicationDiff omits untouched secrets and tracks updates/clears/confirmations', () => {
    const draft = buildCommunicationDraft(sampleState)
    const initial = computeCommunicationDiff(sampleState, draft)
    assert.equal(initial.isDirty, false)
    assert.equal(initial.changeCount, 0)
    assert.deepEqual(initial.payload, {})

    // Switch provider and clear/update secrets
    draft.email.provider = 'Smtp'
    draft.email.smtp.password.clear = true
    draft.email.resend.apiKey.value = 're_new_secret_key'
    draft.sms.dryRun = false

    const changed = computeCommunicationDiff(sampleState, draft)
    assert.equal(changed.isDirty, true)
    assert.equal(changed.requiresConfirmation, true)
    assert.equal(changed.confirmationReasons.length, 2)
    assert.equal(changed.payload.email.provider, 'Smtp')
    assert.deepEqual(changed.payload.email.smtp.password, { clear: true })
    assert.deepEqual(changed.payload.email.resend.apiKey, { value: 're_new_secret_key' })
    // Untouched Azure connectionString must not be included
    assert.equal(changed.payload.email.azure, undefined)
    assert.equal(changed.payload.sms.dryRun, false)
  })

  test('iTexMo helpers populate draft, track diffs/confirmations, build test overrides, and quick-activate', () => {
    const draft = buildCommunicationDraft(sampleState)
    assert.equal(draft.sms.itexmo.baseUrl, 'https://api.itexmo.com/api')
    assert.equal(draft.sms.itexmo.email, 'sms@switchfiber.ph')
    assert.equal(draft.sms.itexmo.senderId, '')
    assert.deepEqual(draft.sms.itexmo.password, { value: '', clear: false })
    assert.deepEqual(draft.sms.itexmo.apiCode, { value: '', clear: false })

    assert.equal(formatSmsProviderLabel('Itexmo'), 'iTexMo SMS')
    assert.equal(formatSmsProviderLabel('Semaphore'), 'Semaphore SMS')
    assert.equal(formatSmsProviderLabel('DryRun'), 'Dry-Run (Safe Logging)')

    applyItexmoQuickActivation(draft, { enableLive: false })
    assert.equal(draft.sms.provider, 'Itexmo')
    assert.equal(draft.sms.enabled, true)
    assert.equal(draft.sms.dryRun, true)

    draft.sms.itexmo.email = 'alerts@switchfiber.ph'
    draft.sms.itexmo.senderId = 'SWITCHFIBER'
    draft.sms.itexmo.apiCode.value = 'PR-SWITCH1234_ABCDE'
    draft.sms.itexmo.password.clear = true

    const diff = computeCommunicationDiff(sampleState, draft)
    assert.equal(diff.isDirty, true)
    assert.equal(diff.requiresConfirmation, true)
    assert.ok(diff.confirmationReasons.some(r => r.includes('Itexmo')))
    assert.equal(diff.payload.sms.provider, 'Itexmo')
    assert.equal(diff.payload.sms.itexmo.email, 'alerts@switchfiber.ph')
    assert.equal(diff.payload.sms.itexmo.senderId, 'SWITCHFIBER')
    assert.deepEqual(diff.payload.sms.itexmo.apiCode, { value: 'PR-SWITCH1234_ABCDE' })
    assert.deepEqual(diff.payload.sms.itexmo.password, { clear: true })

    // Untouched password must not be included once cleared flag is reset
    draft.sms.itexmo.password.clear = false
    const diffWithoutPassword = computeCommunicationDiff(sampleState, draft)
    assert.equal(diffWithoutPassword.payload.sms.itexmo.password, undefined)

    const overrides = buildProviderDraftTestOverrides(sampleState, draft, 'SMS', 'Itexmo')
    assert.equal(overrides.hasOverrides, true)
    assert.equal(overrides.draftSettings.Email, 'alerts@switchfiber.ph')
    assert.equal(overrides.draftSettings.SenderId, 'SWITCHFIBER')
    assert.equal(overrides.draftSecrets.ApiCode, 'PR-SWITCH1234_ABCDE')
    assert.equal(overrides.draftSecrets.Password, undefined)
  })
})

describe('Settings Integrations wiring across proxy, apiClient, permissions, and Settings.vue', () => {
  test('wires X-Settings-Token, skipAuthRedirect, canManageIntegrations, and CommunicationSettingsPanel', () => {
    assert.ok(readRepo('server.js').includes("'X-Settings-Token'"))
    assert.ok(readRepo('src/services/api.js').includes('skipAuthRedirect'))
    assert.ok(readRepo('src/composables/usePermissions.js').includes('canManageIntegrations'))

    const settingsSrc = readRepo('src/views/Settings.vue')
    const panelSrc = readRepo('src/components/CommunicationSettingsPanel.vue')
    assert.ok(settingsSrc.includes('CommunicationSettingsPanel'))
    assert.ok(settingsSrc.includes('canManageIntegrations'))
    assert.ok(settingsSrc.includes('sms-settings'))
    assert.ok(panelSrc.includes('Itexmo'))
  })
})
