// Gene - Nov, 29, 2026: Environment detection and title formatting helpers for staging/non-production UI guardrails

export const NON_PRODUCTION_ENVS = new Set(['staging', 'uat', 'qa', 'preview'])

/**
 * Normalize an explicit environment string (trim + lowercase).
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeAppEnv(raw) {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

/**
 * Detect whether a hostname represents a staging deployment host.
 * @param {unknown} hostname
 * @returns {boolean}
 */
export function isStagingHostname(hostname) {
  if (typeof hostname !== 'string') return false
  const host = hostname.trim().toLowerCase()
  if (!host) return false
  return /(^|\.)staging[.-]|-staging(\.|$)/i.test(host)
}

/**
 * Resolve normalized environment metadata from explicit env flag and hostname.
 * @param {{ explicitEnv?: unknown, hostname?: unknown }} [options]
 * @returns {{ env: string, label: string, isStaging: boolean, isNonProduction: boolean, isProduction: boolean }}
 */
export function resolveAppEnvironment({ explicitEnv, hostname } = {}) {
  const explicit = normalizeAppEnv(explicitEnv)

  if (isStagingHostname(hostname)) {
    const env = NON_PRODUCTION_ENVS.has(explicit) ? explicit : 'staging'
    return {
      env,
      label: env.toUpperCase(),
      isStaging: !NON_PRODUCTION_ENVS.has(explicit) || explicit === 'staging',
      isNonProduction: true,
      isProduction: false
    }
  }

  if (NON_PRODUCTION_ENVS.has(explicit)) {
    return {
      env: explicit,
      label: explicit.toUpperCase(),
      isStaging: explicit === 'staging',
      isNonProduction: true,
      isProduction: false
    }
  }

  return {
    env: 'production',
    label: '',
    isStaging: false,
    isNonProduction: false,
    isProduction: true
  }
}

/**
 * Resolve current browser/build app environment safely across browser and Node test contexts.
 * @returns {{ env: string, label: string, isStaging: boolean, isNonProduction: boolean, isProduction: boolean }}
 */
export function getAppEnvironment() {
  const explicitEnv =
    typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_APP_ENV : ''
  const hostname =
    typeof window !== 'undefined' && window.location ? window.location.hostname : ''
  return resolveAppEnvironment({ explicitEnv, hostname })
}

/**
 * Prefix a browser document title with [ENV] on non-production environments without double-prefixing.
 * @param {string} baseTitle
 * @param {{ label?: string, isNonProduction?: boolean }} [envInfo]
 * @returns {string}
 */
export function formatEnvironmentTitle(baseTitle, envInfo = getAppEnvironment()) {
  if (!baseTitle || !envInfo?.isNonProduction || !envInfo?.label) {
    return baseTitle
  }
  const title = String(baseTitle)
  const prefix = `[${envInfo.label}] `
  if (title.startsWith(prefix)) {
    return title
  }
  return `${prefix}${title}`
}
