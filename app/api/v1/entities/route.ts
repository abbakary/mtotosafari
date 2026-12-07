import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json()
  const type = body?.entityType as string

  if (type === 'student') {
    if (!body?.record?.name) {
      return NextResponse.json({ error: 'Student name is required.' }, { status: 400 })
    }
    const student = goDropStore.upsertStudent(body.record, body.parent)
    return NextResponse.json({ student }, { status: 201 })
  }

  if (type === 'parent') {
    if (!body?.record?.name) {
      return NextResponse.json({ error: 'Parent name is required.' }, { status: 400 })
    }
    const parent = goDropStore.upsertParent(body.record)
    return NextResponse.json({ parent }, { status: 201 })
  }

  if (type === 'staff') {
    if (!body?.record?.name) {
      return NextResponse.json({ error: 'Staff name is required.' }, { status: 400 })
    }
    const staff = goDropStore.upsertStaff(body.record)
    return NextResponse.json({ staff }, { status: 201 })
  }

  if (type === 'vehicle') {
    if (!body?.record?.registrationNumber) {
      return NextResponse.json({ error: 'Vehicle registration number is required.' }, { status: 400 })
    }
    const vehicle = goDropStore.upsertVehicle(body.record)
    return NextResponse.json({ vehicle }, { status: 201 })
  }

  if (type === 'students_import' && Array.isArray(body?.rows)) {
    const created = body.rows.map((r: { record: Record<string, unknown>; parent?: Record<string, unknown> }) =>
      goDropStore.upsertStudent(
        r.record as Parameters<typeof goDropStore.upsertStudent>[0],
        r.parent as Parameters<typeof goDropStore.upsertStudent>[1],
      ),
    )
    return NextResponse.json({ importedCount: created.length }, { status: 201 })
  }

  return NextResponse.json({ error: 'Unsupported entityType.' }, { status: 400 })
}
