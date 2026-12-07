import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json()
  if (!body?.incidentId || !body?.originalVehicleId || !body?.replacementVehicleId || !body?.tripId) {
    return NextResponse.json(
      { error: 'incidentId, tripId, originalVehicleId, and replacementVehicleId are required.' },
      { status: 400 },
    )
  }

  const result = goDropStore.executeVehicleTransfer({
    incidentId: body.incidentId,
    originalVehicleId: body.originalVehicleId,
    replacementVehicleId: body.replacementVehicleId,
    tripId: body.tripId,
    authorisedBy: body.authorisedBy || 'Transport Officer',
    reason: body.reason || 'Vehicle breakdown transfer',
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }
  return NextResponse.json(result, { status: 201 })
}
