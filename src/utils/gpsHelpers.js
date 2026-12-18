import { escapeHtml } from './leafletMapHelpers.js'

export const GPS_STATUS_META = Object.freeze({
  MOVING: {
    key: 'MOVING',
    label: 'Moving',
    color: '#10b981',
    icon: 'pi-directions',
    badgeClass: 'bg-success bg-opacity-10 text-success border border-success border-opacity-25'
  },
  ON_SITE: {
    key: 'ON_SITE',
    label: 'On Site',
    color: '#2563eb',
    icon: 'pi-wrench',
    badgeClass: 'bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25'
  },
  IDLE: {
    key: 'IDLE',
    label: 'Idle',
    color: '#f59e0b',
    icon: 'pi-pause-circle',
    badgeClass: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-25'
  },
  OFFLINE: {
    key: 'OFFLINE',
    label: 'Offline',
    color: '#6b7280',
    icon: 'pi-circle-off',
    badgeClass: 'bg-secondary bg-opacity-10 text-secondary border border-secondary border-opacity-25'
  }
})

export function getGpsStatusMeta(status, isMocked = false) {
  const key = String(status || 'OFFLINE').trim().toUpperCase()
  const base = GPS_STATUS_META[key] || GPS_STATUS_META.OFFLINE
  return {
    ...base,
    isMocked: Boolean(isMocked),
    ringColor: isMocked ? '#dc2626' : '#ffffff'
  }
}

export function decodeEncodedPolyline(encoded) {
  if (!encoded || typeof encoded !== 'string') return []

  const coords = []
  let index = 0
  let lat = 0
  let lng = 0
  const len = encoded.length

  while (index < len) {
    let shift = 0
    let result = 0
    let b = 0

    do {
      if (index >= len) return coords
      b = encoded.charCodeAt(index++) - 63
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)

    const dLat = (result & 1) !== 0 ? ~(result >> 1) : (result >> 1)
    lat += dLat

    shift = 0
    result = 0
    do {
      if (index >= len) return coords
      b = encoded.charCodeAt(index++) - 63
      result |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)

    const dLng = (result & 1) !== 0 ? ~(result >> 1) : (result >> 1)
    lng += dLng

    coords.push([lat / 1e5, lng / 1e5])
  }

  return coords
}

export function formatDistanceKm(km) {
  const num = Number(km)
  if (!Number.isFinite(num) || num < 0) return '0.0 km'
  return `${num.toFixed(1)} km`
}

export function formatSpeedKmh(speed) {
  const num = Number(speed)
  if (!Number.isFinite(num) || num < 0) return '0 km/h'
  return `${Math.round(num)} km/h`
}

export function formatStaleAge(staleSeconds) {
  const secs = Number(staleSeconds)
  if (!Number.isFinite(secs) || secs < 0) return 'Unknown'
  if (secs < 60) return `${Math.max(1, Math.round(secs))}s ago`
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`
  const days = Math.floor(hrs / 24)
  return `${days}d ago`
}

export function formatBatteryLevel(pct) {
  if (pct === null || pct === undefined || pct === '') return '-'
  const num = Number(pct)
  if (!Number.isFinite(num)) return '-'
  return `${Math.max(0, Math.min(100, Math.round(num)))}%`
}

export function getTodayManilaDate() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(new Date())
  } catch {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
  }
}

export function getTechInitials(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'T'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function buildTechMarkerHtml(tech) {
  const status = getGpsStatusMeta(tech?.connectionStatus, tech?.isMocked)
  const initials = escapeHtml(getTechInitials(tech?.fullName))
  const bg = escapeHtml(status.color)
  const ring = escapeHtml(status.ringColor)
  const pulse = tech?.connectionStatus === 'MOVING'
    ? '<span class="sfa-gps-marker-pulse"></span>'
    : ''
  const mockDot = tech?.isMocked
    ? '<span class="sfa-gps-mock-dot" title="Mock GPS flagged">!</span>'
    : ''

  return `<div class="sfa-gps-marker" style="--gps-color:${bg};--gps-ring:${ring};">${pulse}<span class="sfa-gps-marker-badge">${initials}</span>${mockDot}</div>`
}
