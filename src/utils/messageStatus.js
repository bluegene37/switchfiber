const STATUS_META_MAP = Object.freeze({
  DELIVERED: Object.freeze({
    raw: 'DELIVERED',
    label: 'Delivered (Sent)',
    shortLabel: 'Sent',
    outcome: 'sent',
    icon: 'pi-check-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25',
    borderClass: 'border-success',
    summary: 'Delivered to recipient'
  }),
  SENT: Object.freeze({
    raw: 'SENT',
    label: 'Sent',
    shortLabel: 'Sent',
    outcome: 'sent',
    icon: 'pi-check-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25',
    borderClass: 'border-success',
    summary: 'Sent successfully'
  }),
  QUEUED: Object.freeze({
    raw: 'QUEUED',
    label: 'Not Sent (Queued)',
    shortLabel: 'Not Sent',
    outcome: 'not_sent',
    icon: 'pi-clock',
    badgeClass: 'bg-info bg-opacity-10 text-info-emphasis border border-info border-opacity-25',
    borderClass: 'border-info',
    summary: 'Queued for delivery — not confirmed sent yet'
  }),
  PENDING: Object.freeze({
    raw: 'PENDING',
    label: 'Not Sent (Queued)',
    shortLabel: 'Not Sent',
    outcome: 'not_sent',
    icon: 'pi-clock',
    badgeClass: 'bg-info bg-opacity-10 text-info-emphasis border border-info border-opacity-25',
    borderClass: 'border-info',
    summary: 'Queued for delivery — not confirmed sent yet'
  }),
  DRY_RUN: Object.freeze({
    raw: 'DRY_RUN',
    label: 'Not Sent (Dry Run)',
    shortLabel: 'Not Sent',
    outcome: 'not_sent',
    icon: 'pi-ban',
    badgeClass: 'bg-secondary bg-opacity-15 text-secondary-emphasis border border-secondary border-opacity-25',
    borderClass: 'border-secondary',
    summary: 'Test/dry-run mode — no real message was sent'
  }),
  SKIPPED: Object.freeze({
    raw: 'SKIPPED',
    label: 'Not Sent (Skipped)',
    shortLabel: 'Not Sent',
    outcome: 'not_sent',
    icon: 'pi-minus-circle',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25',
    borderClass: 'border-warning',
    summary: 'Skipped or blocked — not sent'
  }),
  FAILED: Object.freeze({
    raw: 'FAILED',
    label: 'Failed',
    shortLabel: 'Failed',
    outcome: 'failed',
    icon: 'pi-times-circle',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
    borderClass: 'border-danger',
    summary: 'Failed to send'
  }),
  REJECTED: Object.freeze({
    raw: 'REJECTED',
    label: 'Failed (Rejected)',
    shortLabel: 'Failed',
    outcome: 'failed',
    icon: 'pi-times-circle',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
    borderClass: 'border-danger',
    summary: 'Rejected by provider'
  }),
  EXPIRED: Object.freeze({
    raw: 'EXPIRED',
    label: 'Failed (Expired)',
    shortLabel: 'Failed',
    outcome: 'failed',
    icon: 'pi-times-circle',
    badgeClass: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
    borderClass: 'border-danger',
    summary: 'Expired before delivery'
  })
})

export const EMAIL_STATUS_FILTER_OPTIONS = Object.freeze([
  { value: 'SENT', label: 'Sent' },
  { value: 'SKIPPED', label: 'Not Sent (Skipped)' },
  { value: 'FAILED', label: 'Failed' }
])

export const SMS_STATUS_FILTER_OPTIONS = Object.freeze([
  { value: 'DELIVERED', label: 'Delivered (Sent)' },
  { value: 'SENT', label: 'Sent' },
  { value: 'QUEUED', label: 'Not Sent (Queued)' },
  { value: 'DRY_RUN', label: 'Not Sent (Dry Run)' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REJECTED', label: 'Failed (Rejected)' },
  { value: 'EXPIRED', label: 'Failed (Expired)' }
])

export function getDeliveryStatusMeta(status) {
  const raw = String(status ?? '').trim().toUpperCase()
  if (raw && STATUS_META_MAP[raw]) {
    return STATUS_META_MAP[raw]
  }
  return {
    raw,
    label: raw ? `Not Sent (${raw})` : 'Not Sent',
    shortLabel: 'Not Sent',
    outcome: 'not_sent',
    icon: 'pi-question-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25',
    borderClass: 'border-secondary',
    summary: raw ? `Status: ${raw}` : 'Not sent'
  }
}

export function summarizeMessageOutcomes(items = []) {
  const list = Array.isArray(items) ? items : []
  let sent = 0
  let notSent = 0
  let failed = 0

  for (const item of list) {
    const outcome = getDeliveryStatusMeta(item?.status).outcome
    if (outcome === 'sent') sent += 1
    else if (outcome === 'failed') failed += 1
    else notSent += 1
  }

  return {
    total: list.length,
    sent,
    notSent,
    failed
  }
}

export function formatMessageTimestamp(utcValue, { includeYear = true } = {}) {
  if (!utcValue) return ''
  const raw = String(utcValue).trim()
  if (!raw) return ''
  const parsed = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : `${raw}Z`)
  if (Number.isNaN(parsed.getTime())) return raw
  const opts = {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }
  if (includeYear) {
    opts.year = 'numeric'
  }
  return parsed.toLocaleString('en-PH', opts)
}

export function formatMessageEntityLabel(entityType) {
  switch (String(entityType || '').trim().toUpperCase()) {
    case 'SUBSCRIBER':
      return 'Subscriber'
    case 'JOB_ORDER':
      return 'Job Order'
    case 'SERVICE_ORDER':
      return 'Service Order'
    case 'GENERAL':
      return 'General'
    default:
      return String(entityType || '-')
  }
}
