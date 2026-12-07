import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ stations: goDropStore.getRawState().stations })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.name || typeof body.name !== 'string') {
    return NextResponse.json({ error: 'Station name is required.' }, { status: 400 })
  }
  const station = goDropStore.upsertStation(body)
  return NextResponse.json({ station }, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  if (!body?.id || !body?.name) {
    return NextResponse.json({ error: 'Station id and name are required.' }, { status: 400 })
  }
  const station = goDropStore.upsertStation(body)
  return NextResponse.json({ station })
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const id = searchParams.get('id')
  if (!id) {
    return NextResponse.json({ error: 'Station id is required.' }, { status: 400 })
  }
  const deleted = goDropStore.deleteStation(id)
  return NextResponse.json({ deleted })
}
