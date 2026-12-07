import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = goDropStore.getRawState()
  return NextResponse.json({
    geofences: state.geofences,
    events: state.geofenceEvents,
  })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  if (!body?.id) {
    return NextResponse.json({ error: 'Geofence id is required.' }, { status: 400 })
  }
  const updated = goDropStore.updateGeofence(body.id, body)
  if (!updated) {
    return NextResponse.json({ error: 'Geofence not found.' }, { status: 404 })
  }
  return NextResponse.json({ geofence: updated })
}
