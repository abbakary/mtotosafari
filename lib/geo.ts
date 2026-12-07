import type { GeoLineString, LocationFreshness } from './types'

const EARTH_RADIUS_M = 6371000

const toRad = (deg: number) => (deg * Math.PI) / 180

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function bearingDegrees(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const y = Math.sin(toRad(lng2 - lng1)) * Math.cos(toRad(lat2))
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(toRad(lng2 - lng1))
  const brng = (Math.atan2(y, x) * 180) / Math.PI
  return (brng + 360) % 360
}

/**
 * Computes minimum approximate distance (meters) from a point to a GeoJSON LineString.
 * Used by the backend deviation engine without calling any external routing API.
 */
export function distancePointToLineStringMeters(
  lat: number,
  lng: number,
  coordinates: [number, number][],
): number {
  if (!coordinates.length) return 0
  if (coordinates.length === 1) {
    return haversineDistanceMeters(lat, lng, coordinates[0][1], coordinates[0][0])
  }

  const cosLat = Math.cos(toRad(lat))
  const toXY = (pLat: number, pLng: number) => ({
    x: toRad(pLng - lng) * cosLat * EARTH_RADIUS_M,
    y: toRad(pLat - lat) * EARTH_RADIUS_M,
  })

  let minDist = Infinity
  for (let i = 0; i < coordinates.length - 1; i++) {
    const a = toXY(coordinates[i][1], coordinates[i][0])
    const b = toXY(coordinates[i + 1][1], coordinates[i + 1][0])
    const abx = b.x - a.x
    const aby = b.y - a.y
    const lenSq = abx * abx + aby * aby
    let t = lenSq === 0 ? 0 : -(a.x * abx + a.y * aby) / lenSq
    t = Math.max(0, Math.min(1, t))
    const px = a.x + t * abx
    const py = a.y + t * aby
    const dist = Math.hypot(px, py)
    if (dist < minDist) minDist = dist
  }
  return Math.round(minDist)
}

export function computeFreshness(
  timestampIso?: string,
  nowMs: number = Date.now(),
): { status: LocationFreshness; ageSeconds: number | null; label: string } {
  if (!timestampIso) {
    return { status: 'UNKNOWN', ageSeconds: null, label: 'UNKNOWN · No GPS signal' }
  }
  const ts = Date.parse(timestampIso)
  if (!Number.isFinite(ts)) {
    return { status: 'UNKNOWN', ageSeconds: null, label: 'UNKNOWN · Invalid timestamp' }
  }
  const ageSeconds = Math.max(0, Math.round((nowMs - ts) / 1000))
  if (ageSeconds <= 20) {
    return {
      status: 'LIVE',
      ageSeconds,
      label: ageSeconds <= 2 ? 'LIVE · Just now' : `LIVE · Updated ${ageSeconds}s ago`,
    }
  }
  if (ageSeconds <= 120) {
    return {
      status: 'DELAYED',
      ageSeconds,
      label: `DELAYED · Last update ${ageSeconds}s ago`,
    }
  }
  const mins = Math.round(ageSeconds / 60)
  return {
    status: 'OFFLINE',
    ageSeconds,
    label: `OFFLINE · Last seen ${mins}m ago`,
  }
}

export function circlePolygonGeoJson(
  lat: number,
  lng: number,
  radiusMeters: number,
  steps = 40,
): { type: 'Polygon'; coordinates: [number, number][][] } {
  const coords: [number, number][] = []
  const latRad = toRad(lat)
  const dLat = (radiusMeters / EARTH_RADIUS_M) * (180 / Math.PI)
  const dLng = dLat / Math.cos(latRad)
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI
    coords.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)])
  }
  return { type: 'Polygon', coordinates: [coords] }
}

/**
 * Generates smooth interpolated road-like waypoints between stops when no
 * external Mapbox server token is configured or when offline.
 */
export function buildFallbackLineString(
  waypoints: { latitude: number; longitude: number }[],
): {
  geometry: GeoLineString
  estimatedDistanceMeters: number
  estimatedDurationSeconds: number
} {
  if (waypoints.length < 2) {
    const pt = waypoints[0] || { latitude: -6.7732, longitude: 39.2583 }
    return {
      geometry: {
        type: 'LineString',
        coordinates: [[pt.longitude, pt.latitude]],
      },
      estimatedDistanceMeters: 0,
      estimatedDurationSeconds: 0,
    }
  }

  const coordinates: [number, number][] = []
  let totalDistance = 0

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i]
    const b = waypoints[i + 1]
    const segDist = haversineDistanceMeters(a.latitude, a.longitude, b.latitude, b.longitude)
    totalDistance += segDist * 1.18 // urban road factor

    const steps = 6
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      // Slight gentle curve to visually distinguish segments
      const arc = Math.sin(t * Math.PI) * 0.0012
      const lat = a.latitude + (b.latitude - a.latitude) * t + arc
      const lng = a.longitude + (b.longitude - a.longitude) * t - arc * 0.6
      coordinates.push([Number(lng.toFixed(6)), Number(lat.toFixed(6))])
    }
  }
  const last = waypoints[waypoints.length - 1]
  coordinates.push([Number(last.longitude.toFixed(6)), Number(last.latitude.toFixed(6))])

  const estimatedDistanceMeters = Math.round(totalDistance)
  // Average urban school bus speed ~ 26 km/h (7.2 m/s) + 45s per intermediate stop
  const estimatedDurationSeconds = Math.round(
    estimatedDistanceMeters / 7.2 + Math.max(0, waypoints.length - 2) * 45,
  )

  return {
    geometry: { type: 'LineString', coordinates },
    estimatedDistanceMeters,
    estimatedDurationSeconds,
  }
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m'
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 min'
  const mins = Math.round(seconds / 60)
  if (mins < 60) return `${mins} min`
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return rem ? `${hrs}h ${rem}m` : `${hrs}h`
}
