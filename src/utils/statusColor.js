// Gene - Dec, 13, 2026: color parsing, validation and badge styles for Status.color (v2)
// Pure helpers only, no Vue or network calls, so node --test can import this.

export const STATUS_COLOR_MAX_LENGTH = 50

// Preset swatches shown in the Status color picker
export const STATUS_COLOR_PRESETS = Object.freeze([
  { label: 'Red', value: '#EF4444' },
  { label: 'Orange', value: '#F97316' },
  { label: 'Amber', value: '#F59E0B' },
  { label: 'Yellow', value: '#EAB308' },
  { label: 'Lime', value: '#84CC16' },
  { label: 'Green', value: '#22C55E' },
  { label: 'Emerald', value: '#10B981' },
  { label: 'Teal', value: '#14B8A6' },
  { label: 'Cyan', value: '#06B6D4' },
  { label: 'Sky', value: '#0EA5E9' },
  { label: 'Blue', value: '#3B82F6' },
  { label: 'Indigo', value: '#6366F1' },
  { label: 'Violet', value: '#8B5CF6' },
  { label: 'Purple', value: '#A855F7' },
  { label: 'Pink', value: '#EC4899' },
  { label: 'Rose', value: '#F43F5E' },
  { label: 'Slate', value: '#64748B' },
  { label: 'Gray', value: '#6B7280' }
])

// Gene - Dec, 13, 2026: preset font colors and storage constants for status text styles
export const STATUS_FONT_COLOR_PRESETS = Object.freeze([
  { label: 'White', value: '#FFFFFF' },
  { label: 'Dark', value: '#111827' },
  { label: 'Slate', value: '#475569' },
  { label: 'Red', value: '#DC2626' },
  { label: 'Orange', value: '#EA580C' },
  { label: 'Amber', value: '#B45309' },
  { label: 'Green', value: '#15803D' },
  { label: 'Blue', value: '#1D4ED8' },
  { label: 'Indigo', value: '#4338CA' },
  { label: 'Purple', value: '#7C3AED' },
  { label: 'Yellow', value: '#FEF08A' },
  { label: 'Black', value: '#000000' }
])

export const STATUS_TEXT_STYLE_CONFIG_PREFIX = 'STATUS_STYLE'
export const STATUS_TEXT_STYLE_STORAGE_KEY = 'sfa_status_text_styles_v1'
const STATUS_STYLE_CONFIG_RE = /^STATUS_STYLE(\d+)$/i

export function normalizeIsBold(value) {
  if (value === true || value === 1) return true
  if (value === false || value === 0) return false
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase()
    if (s === '1' || s === 'true' || s === 'bold') return true
    if (s === '0' || s === 'false' || s === 'normal') return false
  }
  return null
}

export function normalizeStatusTextStyle(raw = {}) {
  if (!raw || typeof raw !== 'object') return { fontColor: null, isBold: null }
  const fcRaw = raw.fontColor ?? raw.c
  const fcTrimmed = fcRaw !== null && fcRaw !== undefined ? String(fcRaw).trim() : ''
  return {
    fontColor: fcTrimmed || null,
    isBold: normalizeIsBold(raw.isBold ?? raw.b)
  }
}

export function hasCustomStatusTextStyle(style) {
  return Boolean(style && (style.fontColor || (style.isBold !== null && style.isBold !== undefined)))
}

export function hasCustomStatusBackground(color) {
  return Boolean(resolveStatusColor(color))
}

const mergeParsedStyleObject = (target, obj) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return
  for (const [rawKey, rawVal] of Object.entries(obj)) {
    const key = String(rawKey || '').trim()
    if (!key) continue
    const normalized = normalizeStatusTextStyle(rawVal)
    if (hasCustomStatusTextStyle(normalized)) {
      target[key] = normalized
    }
  }
}

export function parseStatusTextStyles(raw) {
  const out = {}
  if (!raw) return out
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed) return out
    try {
      mergeParsedStyleObject(out, JSON.parse(trimmed))
    } catch {
      return out
    }
    return out
  }
  if (Array.isArray(raw)) {
    const chunks = []
    for (const row of raw) {
      if (!row || typeof row !== 'object' || row.isEnable === false) continue
      const name = String(row.name || '').trim().toUpperCase()
      const match = name.match(STATUS_STYLE_CONFIG_RE)
      if (!match) continue
      chunks.push({ index: Number(match[1]), value: row.value })
    }
    chunks.sort((a, b) => a.index - b.index)
    for (const chunk of chunks) {
      if (typeof chunk.value !== 'string' || !chunk.value.trim()) continue
      try {
        mergeParsedStyleObject(out, JSON.parse(chunk.value))
      } catch {
        // ignore broken chunk json
      }
    }
    return out
  }
  if (typeof raw === 'object') {
    mergeParsedStyleObject(out, raw)
  }
  return out
}

export function packStatusTextStyleChunks(styleMap = {}, maxChunkLen = 220) {
  const entries = []
  if (styleMap && typeof styleMap === 'object') {
    for (const [rawKey, rawVal] of Object.entries(styleMap)) {
      const key = String(rawKey || '').trim()
      if (!key) continue
      const normalized = normalizeStatusTextStyle(rawVal)
      if (!hasCustomStatusTextStyle(normalized)) continue
      const compact = {}
      if (normalized.fontColor) compact.c = normalized.fontColor
      if (typeof normalized.isBold === 'boolean') compact.b = normalized.isBold ? 1 : 0
      entries.push([key, compact])
    }
  }
  if (entries.length === 0) {
    return [{ name: `${STATUS_TEXT_STYLE_CONFIG_PREFIX}1`, value: '{}' }]
  }

  const chunks = []
  let currentObj = {}
  let currentCount = 0

  for (const [key, compact] of entries) {
    const candidate = { ...currentObj, [key]: compact }
    const serialized = JSON.stringify(candidate)
    if (serialized.length > maxChunkLen && currentCount > 0) {
      chunks.push({
        name: `${STATUS_TEXT_STYLE_CONFIG_PREFIX}${chunks.length + 1}`,
        value: JSON.stringify(currentObj)
      })
      currentObj = { [key]: compact }
      currentCount = 1
    } else {
      currentObj = candidate
      currentCount += 1
    }
  }

  if (currentCount > 0) {
    chunks.push({
      name: `${STATUS_TEXT_STYLE_CONFIG_PREFIX}${chunks.length + 1}`,
      value: JSON.stringify(currentObj)
    })
  }
  return chunks
}

// Tailwind 500 shades. Other shades (red-100, red-700...) are mixed toward white/black.
const TAILWIND_BASE = {
  slate: '#64748b', gray: '#6b7280', zinc: '#71717a', neutral: '#737373', stone: '#78716c',
  red: '#ef4444', orange: '#f97316', amber: '#f59e0b', yellow: '#eab308', lime: '#84cc16',
  green: '#22c55e', emerald: '#10b981', teal: '#14b8a6', cyan: '#06b6d4', sky: '#0ea5e9',
  blue: '#3b82f6', indigo: '#6366f1', violet: '#8b5cf6', purple: '#a855f7', fuchsia: '#d946ef',
  pink: '#ec4899', rose: '#f43f5e'
}

// Small set of plain CSS names people actually type. Anything else falls back to CSS.supports.
const CSS_NAMED = {
  black: '#000000', white: '#ffffff', silver: '#c0c0c0', maroon: '#800000', navy: '#000080',
  olive: '#808000', aqua: '#00ffff', magenta: '#ff00ff', brown: '#a52a2a', gold: '#ffd700',
  crimson: '#dc143c', coral: '#ff7f50', tomato: '#ff6347', salmon: '#fa8072', khaki: '#f0e68c',
  turquoise: '#40e0d0', tan: '#d2b48c', beige: '#f5f5dc', lavender: '#e6e6fa', grey: '#808080'
}

const clamp255 = (n) => Math.max(0, Math.min(255, Math.round(n)))

const hexToRgb = (hex) => {
  let h = String(hex).replace('#', '').trim()
  if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('')
  if (h.length !== 6 && h.length !== 8) return null
  const n = parseInt(h.slice(0, 6), 16)
  if (Number.isNaN(n)) return null
  const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a }
}

const rgbToHex = ({ r, g, b }) =>
  '#' + [r, g, b].map(v => clamp255(v).toString(16).padStart(2, '0')).join('').toUpperCase()

const mix = (rgb, target, weight) => ({
  r: rgb.r + (target.r - rgb.r) * weight,
  g: rgb.g + (target.g - rgb.g) * weight,
  b: rgb.b + (target.b - rgb.b) * weight,
  a: rgb.a ?? 1
})

const hslToRgb = (h, s, l) => {
  const sat = s / 100
  const lig = l / 100
  const k = (n) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 }
}

const parseAlpha = (raw) => {
  if (raw === undefined || raw === null || raw === '') return 1
  const s = String(raw).trim()
  const v = s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s)
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1
}

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i
const RGB_RE = /^rgba?\(\s*(\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(\d{1,3}(?:\.\d+)?)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/i
const HSL_RE = /^hsla?\(\s*(-?\d+(?:\.\d+)?)(?:deg)?\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/i
const TOKEN_RE = /^([a-z]+)(?:-(\d{2,3}))?$/i

/**
 * Turn a stored Status.color into { css, rgb }. rgb is null when we can only
 * hand the raw string to the browser (unknown named color). Returns null for
 * blank or unparseable input.
 */
export function resolveStatusColor(value) {
  if (value === null || value === undefined) return null
  const raw = String(value).trim()
  if (!raw) return null

  if (HEX_RE.test(raw)) {
    const rgb = hexToRgb(raw)
    return rgb ? { css: raw, rgb } : null
  }

  let m = raw.match(RGB_RE)
  if (m) {
    const rgb = { r: clamp255(+m[1]), g: clamp255(+m[2]), b: clamp255(+m[3]), a: parseAlpha(m[4]) }
    return { css: raw, rgb }
  }

  m = raw.match(HSL_RE)
  if (m) {
    const base = hslToRgb(((+m[1] % 360) + 360) % 360, Math.min(100, +m[2]), Math.min(100, +m[3]))
    return { css: raw, rgb: { ...base, a: parseAlpha(m[4]) } }
  }

  m = raw.match(TOKEN_RE)
  if (m) {
    const name = m[1].toLowerCase()
    const shade = m[2] ? Number(m[2]) : 500
    if (TAILWIND_BASE[name]) {
      let rgb = hexToRgb(TAILWIND_BASE[name])
      if (shade < 500) rgb = mix(rgb, { r: 255, g: 255, b: 255 }, Math.min(0.92, (500 - shade) / 500))
      if (shade > 500) rgb = mix(rgb, { r: 0, g: 0, b: 0 }, Math.min(0.75, (shade - 500) / 600))
      return { css: rgbToHex(rgb), rgb }
    }
    if (!m[2] && CSS_NAMED[name]) {
      return { css: CSS_NAMED[name], rgb: hexToRgb(CSS_NAMED[name]) }
    }
    if (!m[2] && typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', name)) {
      return { css: name, rgb: null }
    }
  }
  return null
}

/** Client-side check that mirrors what the API accepts for Status.color. Blank is valid (clears). */
export function validateStatusColor(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  if (raw.length > STATUS_COLOR_MAX_LENGTH) return `Color must be ${STATUS_COLOR_MAX_LENGTH} characters or less.`
  if (HEX_RE.test(raw) || RGB_RE.test(raw) || HSL_RE.test(raw) || TOKEN_RE.test(raw)) return ''
  return 'Use a hex (#22C55E), rgb(), hsl(), or a color name like emerald or red-500.'
}

/** Best #RRGGBB guess for a native <input type="color">. Falls back to a neutral gray. */
export function toPickerHex(value, fallback = '#64748B') {
  const resolved = resolveStatusColor(value)
  return resolved?.rgb ? rgbToHex(resolved.rgb) : fallback
}

const relativeLuminance = ({ r, g, b }) => {
  const ch = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}

/** Black or white text, whichever reads better on the given background. */
export function getReadableTextColor(rgb) {
  if (!rgb) return '#FFFFFF'
  const lum = relativeLuminance(rgb)
  // contrast vs white = 1.05 / (lum + .05), vs black = (lum + .05) / .05
  return (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.05) ? '#FFFFFF' : '#111827'
}

/**
 * Inline style for a status badge with a configured color, or null when the
 * status has no usable color (caller keeps its default badge class).
 * Solid fill + auto text color so it stays readable in light and dark mode.
 * !important is needed because Bootstrap bg/text utilities use it too.
 */
// export function buildStatusBadgeStyle(color) {
//   const resolved = resolveStatusColor(color)
//   if (!resolved) return null
//   const text = getReadableTextColor(resolved.rgb)
//   return {
//     backgroundColor: `${resolved.css} !important`,
//     borderColor: `${resolved.css} !important`,
//     color: `${text} !important`
//   }
// }
// Gene - Dec, 13, 2026: support custom fontColor and isBold overrides alongside Status.color
export function buildStatusBadgeStyle(color, options = {}) {
  const bg = resolveStatusColor(color)
  const fg = resolveStatusColor(options?.fontColor)
  const isBold = normalizeIsBold(options?.isBold)
  const fontWeight = isBold === true ? '700 !important' : (isBold === false ? '400 !important' : '')

  if (bg) {
    return {
      backgroundColor: `${bg.css} !important`,
      borderColor: `${bg.css} !important`,
      color: `${fg ? fg.css : getReadableTextColor(bg.rgb)} !important`,
      ...(fontWeight ? { fontWeight } : {})
    }
  }

  if (fg || fontWeight) {
    return {
      ...(fg ? { color: `${fg.css} !important` } : {}),
      ...(fontWeight ? { fontWeight } : {})
    }
  }

  return null
}

/** CSS color string for a small swatch/dot, or '' when not set. */
export function getStatusSwatchColor(color) {
  return resolveStatusColor(color)?.css || ''
}

// Gene - Dec, 13, 2026: shared semantic pill classes when a status has no configured color
export function getFallbackStatusBadgeClass(val) {
  if (val === null || val === undefined || String(val).trim() === '') {
    return 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25'
  }
  const lower = String(val).trim().toLowerCase()
  if (
    lower === 'rescheduled' ||
    lower === 'reschedule' ||
    lower === 're-scheduled' ||
    lower === 're-schedule'
  ) {
    return 'sfa-status-rescheduled badge-purple text-purple border-purple'
  }
  if (
    lower === 'done' ||
    lower === 'completed' ||
    lower === 'paid' ||
    lower === 'approved' ||
    lower === 'confirmed' ||
    lower === 'resolved' ||
    lower === 'active' ||
    lower === 'activated' ||
    lower === 'installed' ||
    lower === 'delivered'
  ) {
    return 'bg-success bg-opacity-10 text-success border-success border-opacity-25'
  }
  if (
    lower === 'pending' ||
    lower === 'for confirmation' ||
    lower === 'for visit' ||
    lower === 'in progress' ||
    lower === 'inprogress' ||
    lower === 'waiting' ||
    lower === 'onsite pending' ||
    lower === 'schedule' ||
    lower === 'applied' ||
    lower === 'processing'
  ) {
    return 'bg-warning bg-opacity-15 text-warning-emphasis border-warning border-opacity-25'
  }
  if (
    lower === 'unbilled' ||
    lower === 'draft' ||
    lower === 'inactive' ||
    lower === 'unassigned'
  ) {
    return 'bg-secondary bg-opacity-10 text-secondary border-secondary border-opacity-25'
  }
  if (
    lower === 'failed' ||
    lower === 'rejected' ||
    lower === 'cancelled' ||
    lower === 'canceled' ||
    lower === 'denied' ||
    lower === 'duplicate' ||
    lower === 'overdue' ||
    lower === 'no slot' ||
    lower === 'noslot' ||
    lower === 'no facility' ||
    lower === 'nofacility'
  ) {
    return 'bg-danger bg-opacity-10 text-danger border-danger border-opacity-25'
  }
  return 'bg-info bg-opacity-10 text-info border-info border-opacity-25'
}

export function isLightStatusColor(color) {
  const resolved = resolveStatusColor(color)
  return Boolean(resolved?.rgb && getReadableTextColor(resolved.rgb) === '#111827')
}

// export function buildStatusTabStyle(color, isActive) {
//   return isActive ? buildStatusBadgeStyle(color) : null
// }
// Gene - Dec, 13, 2026: apply bold weight on all tabs and keep custom fontColor limited to active filled tabs
export function buildStatusTabStyle(color, isActive, options = {}) {
  if (isActive) return buildStatusBadgeStyle(color, options)
  const isBold = normalizeIsBold(options?.isBold)
  return isBold !== null ? { fontWeight: isBold ? '700 !important' : '400 !important' } : null
}

export function getStatusTabCountClass(color, isActive) {
  if (!isActive) return 'bg-secondary bg-opacity-10 text-secondary'
  if (isLightStatusColor(color)) return 'bg-dark bg-opacity-15 text-dark'
  return 'bg-white bg-opacity-25 text-white'
}
