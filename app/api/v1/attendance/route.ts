import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = goDropStore.getRawState()
  return NextResponse.json({ journeys: state.journeys })
}

export async function POST(request: NextRequest) {
  const body = await request.json()

  // Support batch offline-sync payloads
  const items = Array.isArray(body?.events) ? body.events : [body]
  const results = []

  for (const item of items) {
    if (!item?.studentJourneyId || !item?.eventType) {
      return NextResponse.json(
        { error: 'studentJourneyId and eventType are required.' },
        { status: 400 },
      )
    }
    const res = goDropStore.recordAttendanceEvent({
      studentJourneyId: item.studentJourneyId,
      eventType: item.eventType,
      stationId: item.stationId || '',
      recordedBy: item.recordedBy || 'Matron',
      recordedRole: item.recordedRole || 'Matron',
      verificationMethod: item.verificationMethod || 'MATRON_CONFIRMED',
      note: item.note,
      latitude: item.latitude,
      longitude: item.longitude,
      recordedAt: item.recordedAt,
      clientEventId: item.clientEventId,
    })
    if (res) results.push(res)
  }

  return NextResponse.json({ processed: results.length, results }, { status: 201 })
}
