import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ routes: goDropStore.getRawState().routes })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.name || !Array.isArray(body?.orderedStationIds) || !body.orderedStationIds.length) {
    return NextResponse.json(
      { error: 'Route name and at least one station are required.' },
      { status: 400 },
    )
  }
  const route = goDropStore.saveRoute(body)
  return NextResponse.json({ route }, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  if (!body?.id || !body?.name) {
    return NextResponse.json({ error: 'Route id and name are required.' }, { status: 400 })
  }
  const route = goDropStore.saveRoute(body)
  return NextResponse.json({ route })
}
