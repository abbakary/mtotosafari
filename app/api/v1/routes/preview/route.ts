import { NextRequest, NextResponse } from 'next/server'
import { buildFallbackLineString } from '@/lib/geo'
import { goDropStore } from '@/lib/server/store'
import type { GeoLineString, RouteDirection } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json()
  const stationIds: string[] = Array.isArray(body?.orderedStationIds) ? body.orderedStationIds : []
  const campusId: string = body?.campusId || ''
  const direction: RouteDirection = body?.direction === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING'

  const state = goDropStore.getRawState()
  const stations = stationIds
    .map(id => state.stations.find(s => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
  const campus = state.campuses.find(c => c.id === campusId)

  const waypoints =
    direction === 'MORNING'
      ? [...stations, ...(campus ? [campus] : [])]
      : [...(campus ? [campus] : []), ...stations]

  if (waypoints.length < 2) {
    return NextResponse.json(
      { error: 'Select at least one station and a school campus to preview a route.' },
      { status: 400 },
    )
  }

  const token =
    process.env.MAPBOX_SERVER_ACCESS_TOKEN ||
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    ''

  // Call Mapbox Directions API v5 ONLY when creating/previewing/editing routes — never per GPS tick
  if (token && waypoints.length <= 25) {
    try {
      const coordsParam = waypoints.map(w => `${w.longitude},${w.latitude}`).join(';')
      const url = new URL(
        `https://api.mapbox.com/directions/v5/mapbox/driving/${coordsParam}`,
      )
      url.searchParams.set('geometries', 'geojson')
      url.searchParams.set('overview', 'full')
      url.searchParams.set('alternatives', 'true')
      url.searchParams.set('access_token', token)

      const res = await fetch(url.toString())
      if (res.ok) {
        const json = await res.json()
        const primary = json?.routes?.[0]
        if (primary?.geometry?.coordinates?.length) {
          goDropStore.recordMapboxCall('directions')
          const alternatives = (json.routes || []).slice(1).map(
            (alt: {
              geometry: GeoLineString
              distance: number
              duration: number
            }) => ({
              geometry: alt.geometry,
              estimatedDistanceMeters: Math.round(alt.distance),
              estimatedDurationSeconds: Math.round(alt.duration),
            }),
          )
          return NextResponse.json({
            source: 'mapbox-directions-v5',
            geometry: primary.geometry as GeoLineString,
            estimatedDistanceMeters: Math.round(primary.distance),
            estimatedDurationSeconds: Math.round(primary.duration),
            alternatives,
          })
        }
      }
    } catch (err) {
      console.warn('[GoDrop] Mapbox Directions fallback activated:', err)
    }
  }

  const fallback = buildFallbackLineString(waypoints)
  return NextResponse.json({
    source: 'local-road-estimator',
    geometry: fallback.geometry,
    estimatedDistanceMeters: fallback.estimatedDistanceMeters,
    estimatedDurationSeconds: fallback.estimatedDurationSeconds,
    alternatives: [],
  })
}
