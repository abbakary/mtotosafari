import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json({ incidents: goDropStore.getRawState().incidents })
}

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.title || !body?.vehicleId) {
    return NextResponse.json(
      { error: 'Incident title and vehicleId are required.' },
      { status: 400 },
    )
  }
  const incident = goDropStore.reportIncident({
    tripId: body.tripId || '',
    vehicleId: body.vehicleId,
    title: body.title,
    incidentType: body.incidentType || 'Other',
    severity: body.severity || 'Medium',
    description: body.description || '',
    reportedBy: body.reportedBy || 'Transport Staff',
    latitude: body.latitude,
    longitude: body.longitude,
  })
  return NextResponse.json({ incident }, { status: 201 })
}
