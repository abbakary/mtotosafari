import { NextRequest, NextResponse } from 'next/server'
import { buildFallbackLineString, haversineDistanceMeters } from '@/lib/geo'
import { goDropStore } from '@/lib/server/store'
import type { GeoLineString, RouteDirection, Station } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json()
  const stationIds: string[] = Array.isArray(body?.orderedStationIds) ? body.orderedStationIds : []
  const campusId: string = body?.campusId || ''
  const direction: RouteDirection = body?.direction === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING'

  const state = goDropStore.getRawState()
  const stations = stationIds
    .map(id => state.stations.find(s => s.id === id))
    .filter((s): s is Station => Boolean(s))
  const campus = state.campuses.find(c => c.id === campusId)

  if (stations.length < 2 || !campus) {
    return NextResponse.json(
      { error: 'Select a campus and at least 2 stations to propose an optimised order.' },
      { status: 400 },
    )
  }

  const currentWaypoints =
    direction === 'MORNING' ? [...stations, campus] : [campus, ...stations]
  const currentEstimate = buildFallbackLineString(currentWaypoints)

  const token =
    process.env.MAPBOX_SERVER_ACCESS_TOKEN ||
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    ''

  // Try Mapbox Optimization API v1 when token is present (for <= 12 coordinates)
  if (token && currentWaypoints.length <= 12) {
    try {
      const coordsParam = currentWaypoints.map(w => `${w.longitude},${w.latitude}`).join(';')
      const url = new URL(
        `https://api.mapbox.com/optimized-trips/v1/mapbox/driving/${coordsParam}`,
      )
      url.searchParams.set('roundtrip', 'false')
      url.searchParams.set('source', direction === 'AFTERNOON' ? 'first' : 'any')
      url.searchParams.set('destination', direction === 'MORNING' ? 'last' : 'any')
      url.searchParams.set('geometries', 'geojson')
      url.searchParams.set('overview', 'full')
      url.searchParams.set('access_token', token)

      const res = await fetch(url.toString())
      if (res.ok) {
        const json = await res.json()
        const trip = json?.trips?.[0]
        if (trip?.geometry?.coordinates?.length && Array.isArray(json.waypoints)) {
          goDropStore.recordMapboxCall('matrix')
          // Map waypoint_index back to station IDs
          const indexedStations = stations
            .map((st, origIdx) => {
              const wpIdx = direction === 'MORNING' ? origIdx : origIdx + 1
              return {
                station: st,
                order: json.waypoints[wpIdx]?.waypoint_index ?? origIdx,
              }
            })
            .sort((a, b) => a.order - b.order)

          return NextResponse.json({
            source: 'mapbox-optimization-v1',
            requiresManagerApproval: true,
            proposedStationIds: indexedStations.map(i => i.station.id),
            proposedGeometry: trip.geometry as GeoLineString,
            proposedDistanceMeters: Math.round(trip.distance),
            proposedDurationSeconds: Math.round(trip.duration),
            currentDistanceMeters: currentEstimate.estimatedDistanceMeters,
            currentDurationSeconds: currentEstimate.estimatedDurationSeconds,
            distanceSavedMeters: Math.max(
              0,
              currentEstimate.estimatedDistanceMeters - Math.round(trip.distance),
            ),
          })
        }
      }
    } catch (err) {
      console.warn('[GoDrop] Mapbox Optimization fallback activated:', err)
    }
  }

  // Deterministic geodesic nearest-neighbor optimization ending/starting at campus
  const remaining = [...stations]
  const ordered: Station[] = []
  if (direction === 'MORNING') {
    // Work backwards from campus so final stop is closest to school, then reverse
    let anchor: { latitude: number; longitude: number } = campus
    while (remaining.length > 0) {
      let bestIdx = 0
      let bestDist = Infinity
      remaining.forEach((st, i) => {
        const d = haversineDistanceMeters(anchor.latitude, anchor.longitude, st.latitude, st.longitude)
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      })
      const [chosen] = remaining.splice(bestIdx, 1)
      ordered.unshift(chosen)
      anchor = chosen
    }
  } else {
    let anchor: { latitude: number; longitude: number } = campus
    while (remaining.length > 0) {
      let bestIdx = 0
      let bestDist = Infinity
      remaining.forEach((st, i) => {
        const d = haversineDistanceMeters(anchor.latitude, anchor.longitude, st.latitude, st.longitude)
        if (d < bestDist) {
          bestDist = d
          bestIdx = i
        }
      })
      const [chosen] = remaining.splice(bestIdx, 1)
      ordered.push(chosen)
      anchor = chosen
    }
  }

  const proposedWaypoints =
    direction === 'MORNING' ? [...ordered, campus] : [campus, ...ordered]
  const proposedEstimate = buildFallbackLineString(proposedWaypoints)

  return NextResponse.json({
    source: 'geodesic-matrix-heuristic',
    requiresManagerApproval: true,
    proposedStationIds: ordered.map(s => s.id),
    proposedGeometry: proposedEstimate.geometry,
    proposedDistanceMeters: proposedEstimate.estimatedDistanceMeters,
    proposedDurationSeconds: proposedEstimate.estimatedDurationSeconds,
    currentDistanceMeters: currentEstimate.estimatedDistanceMeters,
    currentDurationSeconds: currentEstimate.estimatedDurationSeconds,
    distanceSavedMeters: Math.max(
      0,
      currentEstimate.estimatedDistanceMeters - proposedEstimate.estimatedDistanceMeters,
    ),
  })
}
