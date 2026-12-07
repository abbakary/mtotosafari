import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ campuses: goDropStore.getRawState().campuses })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.name || typeof body.name !== 'string') {
    return NextResponse.json({ error: 'Campus name is required.' }, { status: 400 })
  }
  const campus = goDropStore.upsertCampus(body)
  return NextResponse.json({ campus }, { status: 201 })
}

export async function PUT(request: NextRequest) {
  const body = await request.json()
  if (!body?.id || !body?.name) {
    return NextResponse.json({ error: 'Campus id and name are required.' }, { status: 400 })
  }
  const campus = goDropStore.upsertCampus(body)
  return NextResponse.json({ campus })
}
