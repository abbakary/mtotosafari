import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const vehicleId = searchParams.get('vehicleId')
  const state = goDropStore.getRawState()
  const locations = vehicleId
    ? state.vehicleLocations.filter(l => l.vehicleId === vehicleId)
    : state.vehicleLocations
  return NextResponse.json({ locations })
}

export async function POST(request: NextRequest) {
  const body = await request.json()

  // Simulator helper: advances active vehicle along its cached route geometry
  if (body?.simulateStep && body?.vehicleId) {
    const res = goDropStore.simulateVehicleStep(body.vehicleId, Number(body.stepDelta ?? 1))
    if (!res) {
      return NextResponse.json(
        { error: 'No active trip with route geometry found for this vehicle.' },
        { status: 400 },
      )
    }
    return NextResponse.json(res, { status: 201 })
  }

  const lat = Number(body?.latitude)
  const lng = Number(body?.longitude)
  if (
    !body?.vehicleId ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return NextResponse.json(
      { error: 'Valid vehicleId, latitude, and longitude are required.' },
      { status: 400 },
    )
  }

  const result = goDropStore.ingestGpsLocation({
    vehicleId: body.vehicleId,
    tripId: body.tripId,
    latitude: lat,
    longitude: lng,
    speedKmh: body.speedKmh,
    heading: body.heading,
    accuracyMeters: body.accuracyMeters,
    deviceTimestamp: body.deviceTimestamp,
    source: body.source,
  })
  return NextResponse.json(result, { status: 201 })
}
