import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') || '').trim()
  if (!q) {
    return NextResponse.json({ results: [] })
  }

  const state = goDropStore.getRawState()
  const lower = q.toLowerCase()

  // 1. Search central geographic database (campuses + stations) first
  const localMatches = [
    ...state.campuses
      .filter(c => c.name.toLowerCase().includes(lower) || c.address.toLowerCase().includes(lower))
      .map(c => ({
        id: `local_campus_${c.id}`,
        name: `${c.name} — ${c.address}`,
        longitude: c.longitude,
        latitude: c.latitude,
        source: 'central-db',
      })),
    ...state.stations
      .filter(s => s.name.toLowerCase().includes(lower) || s.code.toLowerCase().includes(lower) || s.address.toLowerCase().includes(lower))
      .map(s => ({
        id: `local_station_${s.id}`,
        name: `${s.name} (${s.code}) — ${s.address || 'Registered Station'}`,
        longitude: s.longitude,
        latitude: s.latitude,
        source: 'central-db',
      })),
  ]

  // 2. Query Mapbox Geocoding v6 if token is configured
  const token =
    process.env.MAPBOX_SERVER_ACCESS_TOKEN ||
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    ''

  let mapboxMatches: { id: string; name: string; longitude: number; latitude: number; source: string }[] = []
  if (token) {
    try {
      const url = new URL('https://api.mapbox.com/search/geocode/v6/forward')
      url.searchParams.set('q', q)
      url.searchParams.set('access_token', token)
      url.searchParams.set('limit', '5')
      url.searchParams.set('proximity', '39.2583,-6.7732') // Dar es Salaam bias

      const res = await fetch(url.toString())
      if (res.ok) {
        goDropStore.recordMapboxCall('geocoding')
        const body = await res.json()
        mapboxMatches = (body.features || []).map(
          (feature: {
            id: string
            geometry: { coordinates: [number, number] }
            properties: { full_address?: string; name?: string; place_formatted?: string }
          }) => ({
            id: feature.id,
            name:
              feature.properties.full_address ||
              [feature.properties.name, feature.properties.place_formatted]
                .filter(Boolean)
                .join(', '),
            longitude: feature.geometry.coordinates[0],
            latitude: feature.geometry.coordinates[1],
            source: 'mapbox-geocoding-v6',
          }),
        )
      }
    } catch (err) {
      console.warn('[GoDrop] Mapbox Geocoding failed, returning local matches:', err)
    }
  }

  return NextResponse.json({
    results: [...localMatches, ...mapboxMatches].slice(0, 8),
  })
}
