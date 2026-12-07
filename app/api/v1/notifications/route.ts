import { NextRequest, NextResponse } from 'next/server'
import { getIntegrationStatus } from '@/lib/server/notifications'
import { goDropStore } from '@/lib/server/store'
import type { NotificationChannel } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = goDropStore.getRawState()
  return NextResponse.json({
    integrationStatus: getIntegrationStatus(),
    notifications: state.notifications,
  })
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  const subject = typeof body?.subject === 'string' ? body.subject.trim() : 'Go Drop Transport Update'

  if (!message) {
    return NextResponse.json({ error: 'Notification message is required.' }, { status: 400 })
  }

  const rawChannels: unknown[] = Array.isArray(body?.channels) ? body.channels : ['SMS', 'EMAIL']
  const channels = rawChannels.filter(
    (c): c is NotificationChannel => c === 'SMS' || c === 'EMAIL',
  )
  if (!channels.length) {
    return NextResponse.json(
      { error: 'At least one channel (SMS or EMAIL) is required.' },
      { status: 400 },
    )
  }

  const targetParentIds = Array.isArray(body?.targetParentIds)
    ? body.targetParentIds.filter((id: unknown): id is string => typeof id === 'string')
    : undefined
  const routeId = typeof body?.routeId === 'string' ? body.routeId : undefined

  const sent = await goDropStore.sendAdminBroadcast({
    targetParentIds,
    routeId,
    channels,
    subject,
    message,
    actor: typeof body?.actor === 'string' ? body.actor : 'School Admin',
  })

  return NextResponse.json({ sentCount: sent.length, notifications: sent }, { status: 201 })
}
