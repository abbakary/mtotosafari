import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ trips: goDropStore.getRawState().trips })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.name || !body?.routeId || !body?.vehicleId) {
    return NextResponse.json(
      { error: 'Trip name, routeId, and vehicleId are required.' },
      { status: 400 },
    )
  }
  const trip = goDropStore.upsertTrip(body)
  return NextResponse.json({ trip }, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  if (!body?.id) {
    return NextResponse.json({ error: 'Trip id is required.' }, { status: 400 })
  }
  const trip = goDropStore.upsertTrip(body)
  return NextResponse.json({ trip })
}
