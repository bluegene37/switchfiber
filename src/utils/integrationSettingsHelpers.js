const STATUS_META_MAP = Object.freeze({
  WORKING: Object.freeze({
    label: 'Working',
    icon: 'pi-check-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25',
    severity: 'success'
  }),
  READY: Object.freeze({
    label: 'Ready',
    icon: 'pi-check-circle',
    badgeClass: 'bg-info bg-opacity-10 text-info-emphasis border border-info border-opacity-25',
    severity: 'info'
  }),
  CONFIGURED_UNTESTED: Object.freeze({
    label: 'Configured — Untested',
    icon: 'pi-clock',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25',
    severity: 'warn'
  }),
  NOT_CONFIGURED: Object.freeze({
    label: 'Not Yet Configured',
    icon: 'pi-minus-circle',
    badgeClass: 'bg-secondary bg-opacity-15 text-secondary border border-secondary border-opacity-25',
    severity: 'secondary'
  }),
  FAILED: Object.freeze({
    label: 'Not Working',
    icon: 'pi-times-circle',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
    severity: 'danger'
  }),
  KEY_ERROR: Object.freeze({
    label: 'Key Error',
    icon: 'pi-key',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
    severity: 'danger'
  })
})

const SOURCE_META_MAP = Object.freeze({
  Database: Object.freeze({
    label: 'Database (Encrypted)',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25'
  }),
  ServerConfig: Object.freeze({
    label: 'Server Config',
    badgeClass: 'bg-secondary bg-opacity-15 text-secondary border border-secondary border-opacity-25'
  }),
  Mixed: Object.freeze({
    label: 'DB + Server Config',
    badgeClass: 'bg-info bg-opacity-10 text-info-emphasis border border-info border-opacity-25'
  }),
  NotConfigured: Object.freeze({
    label: 'Not Configured',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25'
  })
})

export function getIntegrationStatusMeta(status) {
  const key = String(status || '').trim().toUpperCase()
  return STATUS_META_MAP[key] || {
    label: key || 'Unknown',
    icon: 'pi-question-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25',
    severity: 'secondary'
  }
}

export function getIntegrationSourceMeta(source) {
  const key = String(source || '').trim()
  return SOURCE_META_MAP[key] || SOURCE_META_MAP.NotConfigured
}

export function formatSessionCountdown(expiresAtUtc, nowMs = Date.now()) {
  if (!expiresAtUtc) return 'Expired'
  const targetMs = expiresAtUtc instanceof Date
    ? expiresAtUtc.getTime()
    : Date.parse(String(expiresAtUtc))
  if (!Number.isFinite(targetMs)) return 'Expired'
  const remainingSec = Math.floor((targetMs - nowMs) / 1000)
  if (remainingSec <= 0) return 'Expired'
  const mins = Math.floor(remainingSec / 60)
  const secs = remainingSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatSmsProviderLabel(provider) {
  const raw = String(provider || '').trim()
  if (!raw) return 'Dry-Run (Safe Logging)'
  const normalized = raw.toLowerCase()
  if (normalized === 'itexmo') return 'iTexMo SMS'
  if (normalized === 'semaphore') return 'Semaphore SMS'
  if (normalized === 'm360') return 'M360 Enterprise SMS'
  if (normalized === 'dryrun') return 'Dry-Run (Safe Logging)'
  return raw
}

export function applyItexmoQuickActivation(draft, { enableLive = false } = {}) {
  if (!draft?.sms) return draft
  draft.sms.provider = 'Itexmo'
  draft.sms.enabled = true
  if (enableLive) {
    draft.sms.dryRun = false
  }
  return draft
}

const emptySecretDraft = () => ({ value: '', clear: false })

export function buildCommunicationDraft(state) {
  const email = state?.email || {}
  const smtp = email.smtp || {}
  const azure = email.azure || {}
  const resend = email.resend || {}
  const sms = state?.sms || {}
  const itexmo = sms.itexmo || {}
  const semaphore = sms.semaphore || {}
  const m360 = sms.m360 || {}

  return {
    email: {
      enabled: Boolean(email.enabled),
      provider: String(email.provider || 'Smtp'),
      fromEmail: String(email.fromEmail ?? ''),
      fromName: String(email.fromName ?? ''),
      replyToEmail: String(email.replyToEmail ?? ''),
      redirectAllTo: String(email.redirectAllTo ?? ''),
      allowedRecipients: String(email.allowedRecipients ?? ''),
      allowManualRecipientOverride: Boolean(email.allowManualRecipientOverride),
      subjectPrefix: String(email.subjectPrefix ?? ''),
      requireActiveActor: email.requireActiveActor !== false,
      timeoutSeconds: Number(email.timeoutSeconds ?? 30),
      smtp: {
        host: String(smtp.host ?? ''),
        port: Number(smtp.port ?? 587),
        useSsl: smtp.useSsl !== false,
        username: String(smtp.username ?? ''),
        password: emptySecretDraft()
      },
      azure: {
        senderAddress: String(azure.senderAddress ?? ''),
        waitForCompletion: azure.waitForCompletion !== false,
        connectionString: emptySecretDraft()
      },
      resend: {
        baseUrl: String(resend.baseUrl ?? 'https://api.resend.com'),
        fromEmail: String(resend.fromEmail ?? ''),
        fromName: String(resend.fromName ?? ''),
        timeoutSeconds: Number(resend.timeoutSeconds ?? 10),
        apiKey: emptySecretDraft()
      }
    },
    sms: {
      enabled: Boolean(sms.enabled),
      provider: String(sms.provider || 'DryRun'),
      dryRun: sms.dryRun !== false,
      senderName: String(sms.senderName ?? ''),
      redirectAllTo: String(sms.redirectAllTo ?? ''),
      messagePrefix: String(sms.messagePrefix ?? ''),
      requireActiveActor: sms.requireActiveActor !== false,
      timeoutSeconds: Number(sms.timeoutSeconds ?? 20),
      maxMessageLength: Number(sms.maxMessageLength ?? 640),
      duplicateCooldownSeconds: Number(sms.duplicateCooldownSeconds ?? 300),
      perRecipientHourlyLimit: Number(sms.perRecipientHourlyLimit ?? 5),
      dailyGlobalLimit: Number(sms.dailyGlobalLimit ?? 500),
      balanceCacheSeconds: Number(sms.balanceCacheSeconds ?? 120),
      internalApiKey: emptySecretDraft(),
      m360WebhookSecret: emptySecretDraft(),
      itexmo: {
        baseUrl: String(itexmo.baseUrl ?? 'https://api.itexmo.com/api'),
        email: String(itexmo.email ?? ''),
        senderId: String(itexmo.senderId ?? ''),
        password: emptySecretDraft(),
        apiCode: emptySecretDraft()
      },
      semaphore: {
        baseUrl: String(semaphore.baseUrl ?? 'https://api.semaphore.co/api/v4'),
        senderName: String(semaphore.senderName ?? ''),
        usePriorityEndpoint: Boolean(semaphore.usePriorityEndpoint),
        apiKey: emptySecretDraft()
      },
      m360: {
        baseUrl: String(m360.baseUrl ?? 'https://api.m360.com.ph/v3/api'),
        shortcodeMask: String(m360.shortcodeMask ?? ''),
        isIntl: Boolean(m360.isIntl),
        appKey: emptySecretDraft(),
        appSecret: emptySecretDraft()
      }
    }
  }
}

const assignChangedField = (target, key, nextVal, prevVal, label, summary) => {
  if (nextVal !== prevVal) {
    target[key] = nextVal
    summary.push(label)
  }
}

const assignSecretChange = (target, key, secretDraft, label, summary) => {
  if (!secretDraft) return
  if (secretDraft.clear) {
    target[key] = { clear: true }
    summary.push(`${label} (cleared)`)
    return
  }
  const trimmed = String(secretDraft.value ?? '').trim()
  if (trimmed.length > 0) {
    target[key] = { value: trimmed }
    summary.push(`${label} (updated)`)
  }
}

export function computeCommunicationDiff(state, draft) {
  if (!state || !draft) {
    return {
      isDirty: false,
      changeCount: 0,
      changedSummary: [],
      requiresConfirmation: false,
      confirmationReasons: [],
      payload: {}
    }
  }

  const changedSummary = []
  const confirmationReasons = []
  const payload = {}

  const baseEmail = state.email || {}
  const dEmail = draft.email || {}
  const emailPatch = {}

  assignChangedField(emailPatch, 'enabled', Boolean(dEmail.enabled), Boolean(baseEmail.enabled), 'Email Enabled', changedSummary)
  assignChangedField(emailPatch, 'provider', String(dEmail.provider || 'Smtp'), String(baseEmail.provider || 'Smtp'), 'Email Provider', changedSummary)
  assignChangedField(emailPatch, 'fromEmail', String(dEmail.fromEmail ?? ''), String(baseEmail.fromEmail ?? ''), 'Email From Email', changedSummary)
  assignChangedField(emailPatch, 'fromName', String(dEmail.fromName ?? ''), String(baseEmail.fromName ?? ''), 'Email From Name', changedSummary)
  assignChangedField(emailPatch, 'replyToEmail', String(dEmail.replyToEmail ?? ''), String(baseEmail.replyToEmail ?? ''), 'Email Reply-To', changedSummary)
  assignChangedField(emailPatch, 'redirectAllTo', String(dEmail.redirectAllTo ?? ''), String(baseEmail.redirectAllTo ?? ''), 'Email Redirect All To', changedSummary)
  assignChangedField(emailPatch, 'allowedRecipients', String(dEmail.allowedRecipients ?? ''), String(baseEmail.allowedRecipients ?? ''), 'Email Allowed Recipients', changedSummary)
  assignChangedField(emailPatch, 'allowManualRecipientOverride', Boolean(dEmail.allowManualRecipientOverride), Boolean(baseEmail.allowManualRecipientOverride), 'Email Manual Popup Override', changedSummary)
  assignChangedField(emailPatch, 'subjectPrefix', String(dEmail.subjectPrefix ?? ''), String(baseEmail.subjectPrefix ?? ''), 'Email Subject Prefix', changedSummary)
  assignChangedField(emailPatch, 'requireActiveActor', Boolean(dEmail.requireActiveActor), baseEmail.requireActiveActor !== false, 'Email Require Active Actor', changedSummary)
  assignChangedField(emailPatch, 'timeoutSeconds', Number(dEmail.timeoutSeconds), Number(baseEmail.timeoutSeconds ?? 30), 'Email Timeout', changedSummary)

  const smtpPatch = {}
  const baseSmtp = baseEmail.smtp || {}
  const dSmtp = dEmail.smtp || {}
  assignChangedField(smtpPatch, 'host', String(dSmtp.host ?? ''), String(baseSmtp.host ?? ''), 'SMTP Host', changedSummary)
  assignChangedField(smtpPatch, 'port', Number(dSmtp.port), Number(baseSmtp.port ?? 587), 'SMTP Port', changedSummary)
  assignChangedField(smtpPatch, 'useSsl', Boolean(dSmtp.useSsl), baseSmtp.useSsl !== false, 'SMTP Use SSL', changedSummary)
  assignChangedField(smtpPatch, 'username', String(dSmtp.username ?? ''), String(baseSmtp.username ?? ''), 'SMTP Username', changedSummary)
  assignSecretChange(smtpPatch, 'password', dSmtp.password, 'SMTP Password', changedSummary)
  if (Object.keys(smtpPatch).length > 0) emailPatch.smtp = smtpPatch

  const azurePatch = {}
  const baseAzure = baseEmail.azure || {}
  const dAzure = dEmail.azure || {}
  assignChangedField(azurePatch, 'senderAddress', String(dAzure.senderAddress ?? ''), String(baseAzure.senderAddress ?? ''), 'Azure Sender Address', changedSummary)
  assignChangedField(azurePatch, 'waitForCompletion', Boolean(dAzure.waitForCompletion), baseAzure.waitForCompletion !== false, 'Azure Wait for Completion', changedSummary)
  assignSecretChange(azurePatch, 'connectionString', dAzure.connectionString, 'Azure Connection String', changedSummary)
  if (Object.keys(azurePatch).length > 0) emailPatch.azure = azurePatch

  const resendPatch = {}
  const baseResend = baseEmail.resend || {}
  const dResend = dEmail.resend || {}
  assignChangedField(resendPatch, 'baseUrl', String(dResend.baseUrl ?? ''), String(baseResend.baseUrl ?? ''), 'Resend Base URL', changedSummary)
  assignChangedField(resendPatch, 'fromEmail', String(dResend.fromEmail ?? ''), String(baseResend.fromEmail ?? ''), 'Resend From Email', changedSummary)
  assignChangedField(resendPatch, 'fromName', String(dResend.fromName ?? ''), String(baseResend.fromName ?? ''), 'Resend From Name', changedSummary)
  assignChangedField(resendPatch, 'timeoutSeconds', Number(dResend.timeoutSeconds), Number(baseResend.timeoutSeconds ?? 10), 'Resend Timeout', changedSummary)
  assignSecretChange(resendPatch, 'apiKey', dResend.apiKey, 'Resend API Key', changedSummary)
  if (Object.keys(resendPatch).length > 0) emailPatch.resend = resendPatch

  if (Object.keys(emailPatch).length > 0) {
    payload.email = emailPatch
  }

  const baseSms = state.sms || {}
  const dSms = draft.sms || {}
  const smsPatch = {}

  assignChangedField(smsPatch, 'enabled', Boolean(dSms.enabled), Boolean(baseSms.enabled), 'SMS Enabled', changedSummary)
  assignChangedField(smsPatch, 'provider', String(dSms.provider || 'DryRun'), String(baseSms.provider || 'DryRun'), 'SMS Provider', changedSummary)
  assignChangedField(smsPatch, 'dryRun', Boolean(dSms.dryRun), baseSms.dryRun !== false, 'SMS Dry-Run Mode', changedSummary)
  assignChangedField(smsPatch, 'senderName', String(dSms.senderName ?? ''), String(baseSms.senderName ?? ''), 'SMS Sender Name', changedSummary)
  assignChangedField(smsPatch, 'redirectAllTo', String(dSms.redirectAllTo ?? ''), String(baseSms.redirectAllTo ?? ''), 'SMS Redirect All To', changedSummary)
  assignChangedField(smsPatch, 'messagePrefix', String(dSms.messagePrefix ?? ''), String(baseSms.messagePrefix ?? ''), 'SMS Message Prefix', changedSummary)
  assignChangedField(smsPatch, 'requireActiveActor', Boolean(dSms.requireActiveActor), baseSms.requireActiveActor !== false, 'SMS Require Active Actor', changedSummary)
  assignChangedField(smsPatch, 'timeoutSeconds', Number(dSms.timeoutSeconds), Number(baseSms.timeoutSeconds ?? 20), 'SMS Timeout', changedSummary)
  assignChangedField(smsPatch, 'maxMessageLength', Number(dSms.maxMessageLength), Number(baseSms.maxMessageLength ?? 640), 'SMS Max Length', changedSummary)
  assignChangedField(smsPatch, 'duplicateCooldownSeconds', Number(dSms.duplicateCooldownSeconds), Number(baseSms.duplicateCooldownSeconds ?? 300), 'SMS Duplicate Cooldown', changedSummary)
  assignChangedField(smsPatch, 'perRecipientHourlyLimit', Number(dSms.perRecipientHourlyLimit), Number(baseSms.perRecipientHourlyLimit ?? 5), 'SMS Hourly Limit', changedSummary)
  assignChangedField(smsPatch, 'dailyGlobalLimit', Number(dSms.dailyGlobalLimit), Number(baseSms.dailyGlobalLimit ?? 500), 'SMS Daily Limit', changedSummary)
  assignChangedField(smsPatch, 'balanceCacheSeconds', Number(dSms.balanceCacheSeconds), Number(baseSms.balanceCacheSeconds ?? 120), 'SMS Balance Cache TTL', changedSummary)
  assignSecretChange(smsPatch, 'internalApiKey', dSms.internalApiKey, 'SMS Internal API Key', changedSummary)
  assignSecretChange(smsPatch, 'm360WebhookSecret', dSms.m360WebhookSecret, 'M360 Webhook Secret', changedSummary)

  const itexmoPatch = {}
  const baseItexmo = baseSms.itexmo || {}
  const dItexmo = dSms.itexmo || {}
  assignChangedField(itexmoPatch, 'baseUrl', String(dItexmo.baseUrl ?? ''), String(baseItexmo.baseUrl ?? ''), 'iTexMo Base URL', changedSummary)
  assignChangedField(itexmoPatch, 'email', String(dItexmo.email ?? ''), String(baseItexmo.email ?? ''), 'iTexMo Account Email', changedSummary)
  assignChangedField(itexmoPatch, 'senderId', String(dItexmo.senderId ?? ''), String(baseItexmo.senderId ?? ''), 'iTexMo Sender ID', changedSummary)
  assignSecretChange(itexmoPatch, 'password', dItexmo.password, 'iTexMo Password', changedSummary)
  assignSecretChange(itexmoPatch, 'apiCode', dItexmo.apiCode, 'iTexMo API Code', changedSummary)
  if (Object.keys(itexmoPatch).length > 0) smsPatch.itexmo = itexmoPatch

  const semPatch = {}
  const baseSem = baseSms.semaphore || {}
  const dSem = dSms.semaphore || {}
  assignChangedField(semPatch, 'baseUrl', String(dSem.baseUrl ?? ''), String(baseSem.baseUrl ?? ''), 'Semaphore Base URL', changedSummary)
  assignChangedField(semPatch, 'senderName', String(dSem.senderName ?? ''), String(baseSem.senderName ?? ''), 'Semaphore Sender Name', changedSummary)
  assignChangedField(semPatch, 'usePriorityEndpoint', Boolean(dSem.usePriorityEndpoint), Boolean(baseSem.usePriorityEndpoint), 'Semaphore Priority Endpoint', changedSummary)
  assignSecretChange(semPatch, 'apiKey', dSem.apiKey, 'Semaphore API Key', changedSummary)
  if (Object.keys(semPatch).length > 0) smsPatch.semaphore = semPatch

  const m360Patch = {}
  const baseM360 = baseSms.m360 || {}
  const dM360 = dSms.m360 || {}
  assignChangedField(m360Patch, 'baseUrl', String(dM360.baseUrl ?? ''), String(baseM360.baseUrl ?? ''), 'M360 Base URL', changedSummary)
  assignChangedField(m360Patch, 'shortcodeMask', String(dM360.shortcodeMask ?? ''), String(baseM360.shortcodeMask ?? ''), 'M360 Shortcode Mask', changedSummary)
  assignChangedField(m360Patch, 'isIntl', Boolean(dM360.isIntl), Boolean(baseM360.isIntl), 'M360 International Mode', changedSummary)
  assignSecretChange(m360Patch, 'appKey', dM360.appKey, 'M360 App Key', changedSummary)
  assignSecretChange(m360Patch, 'appSecret', dM360.appSecret, 'M360 App Secret', changedSummary)
  if (Object.keys(m360Patch).length > 0) smsPatch.m360 = m360Patch

  if (Object.keys(smsPatch).length > 0) {
    payload.sms = smsPatch
  }

  if (emailPatch.provider !== undefined) {
    confirmationReasons.push(`Switch active Email provider from ${baseEmail.provider} to ${emailPatch.provider}`)
  }
  if (emailPatch.enabled === false) {
    confirmationReasons.push('Disable outbound Email sending')
  }
  if (smsPatch.provider !== undefined) {
    confirmationReasons.push(`Switch active SMS provider from ${baseSms.provider} to ${smsPatch.provider}`)
  }
  if (smsPatch.enabled === false) {
    confirmationReasons.push('Disable outbound SMS sending')
  }
  if (smsPatch.dryRun === false) {
    confirmationReasons.push('Disable SMS Dry-Run mode (live carrier credits will be used)')
  }

  return {
    isDirty: changedSummary.length > 0,
    changeCount: changedSummary.length,
    changedSummary,
    requiresConfirmation: confirmationReasons.length > 0,
    confirmationReasons,
    payload
  }
}

export function buildProviderDraftTestOverrides(state, draft, category, provider) {
  const cat = String(category || '').toUpperCase()
  const prov = String(provider || '')
  const draftSettings = {}
  const draftSecrets = {}

  if (!state || !draft) {
    return { draftSettings, draftSecrets, hasOverrides: false }
  }

  const addIfChanged = (target, key, nextVal, prevVal) => {
    if (String(nextVal ?? '') !== String(prevVal ?? '')) {
      target[key] = nextVal === undefined || nextVal === null ? '' : String(nextVal)
    }
  }

  const addSecretIfTyped = (key, secretDraft) => {
    const trimmed = String(secretDraft?.value ?? '').trim()
    if (trimmed) {
      draftSecrets[key] = trimmed
    }
  }

  if (cat === 'EMAIL') {
    const baseEmail = state.email || {}
    const dEmail = draft.email || {}
    addIfChanged(draftSettings, 'FromEmail', dEmail.fromEmail, baseEmail.fromEmail)

    if (prov === 'Smtp') {
      const b = baseEmail.smtp || {}
      const d = dEmail.smtp || {}
      addIfChanged(draftSettings, 'Host', d.host, b.host)
      addIfChanged(draftSettings, 'Port', d.port, b.port)
      addIfChanged(draftSettings, 'UseSsl', Boolean(d.useSsl), Boolean(b.useSsl))
      addIfChanged(draftSettings, 'Username', d.username, b.username)
      addIfChanged(draftSettings, 'TimeoutSeconds', dEmail.timeoutSeconds, baseEmail.timeoutSeconds)
      addSecretIfTyped('Password', d.password)
    } else if (prov === 'AzureEmail') {
      const b = baseEmail.azure || {}
      const d = dEmail.azure || {}
      addIfChanged(draftSettings, 'SenderAddress', d.senderAddress, b.senderAddress)
      addIfChanged(draftSettings, 'WaitForCompletion', Boolean(d.waitForCompletion), Boolean(b.waitForCompletion))
      addIfChanged(draftSettings, 'TimeoutSeconds', dEmail.timeoutSeconds, baseEmail.timeoutSeconds)
      addSecretIfTyped('ConnectionString', d.connectionString)
    } else if (prov === 'Resend') {
      const b = baseEmail.resend || {}
      const d = dEmail.resend || {}
      addIfChanged(draftSettings, 'BaseUrl', d.baseUrl, b.baseUrl)
      addIfChanged(draftSettings, 'FromEmail', d.fromEmail, b.fromEmail)
      addIfChanged(draftSettings, 'FromName', d.fromName, b.fromName)
      addIfChanged(draftSettings, 'TimeoutSeconds', d.timeoutSeconds, b.timeoutSeconds)
      addSecretIfTyped('ApiKey', d.apiKey)
    }
  } else if (cat === 'SMS') {
    const baseSms = state.sms || {}
    const dSms = draft.sms || {}
    addIfChanged(draftSettings, 'SenderName', dSms.senderName, baseSms.senderName)
    addIfChanged(draftSettings, 'TimeoutSeconds', dSms.timeoutSeconds, baseSms.timeoutSeconds)

    if (prov === 'Itexmo') {
      const b = baseSms.itexmo || {}
      const d = dSms.itexmo || {}
      addIfChanged(draftSettings, 'BaseUrl', d.baseUrl, b.baseUrl)
      addIfChanged(draftSettings, 'Email', d.email, b.email)
      addIfChanged(draftSettings, 'SenderId', d.senderId, b.senderId)
      addSecretIfTyped('Password', d.password)
      addSecretIfTyped('ApiCode', d.apiCode)
    } else if (prov === 'Semaphore') {
      const b = baseSms.semaphore || {}
      const d = dSms.semaphore || {}
      addIfChanged(draftSettings, 'BaseUrl', d.baseUrl, b.baseUrl)
      addIfChanged(draftSettings, 'SenderName', d.senderName, b.senderName)
      addIfChanged(draftSettings, 'UsePriorityEndpoint', Boolean(d.usePriorityEndpoint), Boolean(b.usePriorityEndpoint))
      addSecretIfTyped('ApiKey', d.apiKey)
    } else if (prov === 'M360') {
      const b = baseSms.m360 || {}
      const d = dSms.m360 || {}
      addIfChanged(draftSettings, 'BaseUrl', d.baseUrl, b.baseUrl)
      addIfChanged(draftSettings, 'ShortcodeMask', d.shortcodeMask, b.shortcodeMask)
      addIfChanged(draftSettings, 'IsIntl', Boolean(d.isIntl), Boolean(b.isIntl))
      addSecretIfTyped('AppKey', d.appKey)
      addSecretIfTyped('AppSecret', d.appSecret)
    }
  }

  const hasOverrides = Object.keys(draftSettings).length > 0 || Object.keys(draftSecrets).length > 0
  return { draftSettings, draftSecrets, hasOverrides }
}
