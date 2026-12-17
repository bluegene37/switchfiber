export const SERVICE_CATEGORY_OPTIONS = Object.freeze([
  { value: 'ALL', label: 'All Services' },
  { value: 'CORE_API', label: 'Core APIs' },
  { value: 'IN_PROCESS_WORKER', label: 'In-Process Workers' },
  { value: 'BACKGROUND_WORKER', label: 'Background Workers' },
  { value: 'OFFLINE_SYNC', label: 'Offline Sync' },
  { value: 'INFRASTRUCTURE', label: 'Infrastructure' }
])

const LIVE_STATUS_META = Object.freeze({
  RUNNING: {
    label: 'Running',
    icon: 'pi-play-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25'
  },
  PAUSED: {
    label: 'Paused',
    icon: 'pi-pause-circle',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
  },
  STOPPED: {
    label: 'Stopped',
    icon: 'pi-stop-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25'
  },
  DEGRADED: {
    label: 'Degraded',
    icon: 'pi-exclamation-triangle',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
  },
  NOT_INSTALLED: {
    label: 'Not Installed',
    icon: 'pi-minus-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25'
  },
  UNKNOWN: {
    label: 'Unknown',
    icon: 'pi-question-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25'
  }
})

const HEALTH_STATUS_META = Object.freeze({
  HEALTHY: {
    label: 'Healthy',
    icon: 'pi-check-circle',
    badgeClass: 'bg-success bg-opacity-10 text-success'
  },
  WARNING: {
    label: 'Warning',
    icon: 'pi-exclamation-triangle',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis'
  },
  UNHEALTHY: {
    label: 'Unhealthy',
    icon: 'pi-times-circle',
    badgeClass: 'bg-danger bg-opacity-10 text-danger'
  },
  OFFLINE: {
    label: 'Offline',
    icon: 'pi-power-off',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary'
  },
  UNKNOWN: {
    label: 'Unknown',
    icon: 'pi-question-circle',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary'
  }
})

const RUNTIME_KIND_LABELS = Object.freeze({
  IN_PROCESS: 'In-Process Worker',
  WINDOWS_SERVICE: 'Windows Service',
  DOCKER: 'Docker Container',
  IIS_SITE: 'IIS Web Service',
  SCHEDULED_TASK: 'Scheduled Task'
})

const SECRET_KEY_RE = /(password|passwd|pwd|secret|apikey|api_key|token|private|credential|clientsecret|connectionstring|defaultconnection)/i

export function getServiceLiveStatusMeta(liveStatus) {
  const key = String(liveStatus || 'UNKNOWN').trim().toUpperCase()
  return LIVE_STATUS_META[key] || LIVE_STATUS_META.UNKNOWN
}

export function getServiceHealthMeta(healthStatus) {
  const key = String(healthStatus || 'UNKNOWN').trim().toUpperCase()
  return HEALTH_STATUS_META[key] || HEALTH_STATUS_META.UNKNOWN
}

export function getRuntimeKindLabel(runtimeKind) {
  const key = String(runtimeKind || '').trim().toUpperCase()
  return RUNTIME_KIND_LABELS[key] || runtimeKind || 'Service'
}

export function formatConfigJsonPretty(value) {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return ''
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2)
    } catch {
      return trimmed
    }
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function findForbiddenSecretKey(node) {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findForbiddenSecretKey(item)
      if (hit) return hit
    }
    return null
  }

  for (const [k, v] of Object.entries(node)) {
    if (SECRET_KEY_RE.test(k)) return k
    const nested = findForbiddenSecretKey(v)
    if (nested) return nested
  }
  return null
}

export function validateSafeConfigJsonText(rawText) {
  const text = String(rawText ?? '').trim()
  if (!text) {
    return { valid: true, normalized: '', error: '' }
  }

  if (text.length > 16384) {
    return { valid: false, normalized: '', error: 'Config JSON must not exceed 16 KB.' }
  }

  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    return { valid: false, normalized: '', error: `Invalid JSON syntax: ${err?.message || 'parse error'}` }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, normalized: '', error: 'Config JSON must be a JSON object ({ ... }).' }
  }

  const secretKey = findForbiddenSecretKey(parsed)
  if (secretKey) {
    return {
      valid: false,
      normalized: '',
      error: `Secret-like key "${secretKey}" is not allowed in managed service config JSON.`
    }
  }

  return {
    valid: true,
    normalized: JSON.stringify(parsed, null, 2),
    error: ''
  }
}
