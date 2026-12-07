import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params
  const state = goDropStore.getRawState()
  const trip = state.trips.find(t => t.id === id)
  if (!trip) {
    return NextResponse.json({ error: 'Trip not found.' }, { status: 404 })
  }

  const locations = state.vehicleLocations.filter(l => l.tripId === trip.id)
  const geofenceEvents = state.geofenceEvents.filter(g => g.tripId === trip.id)
  const journeys = state.journeys.filter(j => j.tripId === trip.id)
  const attendanceEvents = journeys.flatMap(j => j.attendanceEvents)
  const incidents = state.incidents.filter(i => i.tripId === trip.id)
  const stations = trip.orderedStationIdsSnapshot
    .map(sid => state.stations.find(s => s.id === sid))
    .filter(Boolean)
  const route = state.routes.find(r => r.id === trip.routeId)
  const campus = route
    ? state.campuses.find(c => c.id === route.destinationCampusId)
    : state.campuses[0]

  return NextResponse.json({
    trip,
    route,
    campus,
    stations,
    locations,
    geofenceEvents,
    attendanceEvents,
    incidents,
    journeys,
  })
}
