import { NextRequest, NextResponse } from 'next/server'
import { extractBearerToken, verifyParentToken } from '@/lib/server/auth'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('authorization'))
  const session = verifyParentToken(token)
  if (!session) {
    return NextResponse.json(
      { error: 'Parent authentication required.' },
      { status: 401 },
    )
  }

  const snapshot = goDropStore.getWorkspaceSnapshot('parent', {
    parentId: session.sub,
  })
  return NextResponse.json(snapshot)
}

export async function PATCH(request: NextRequest) {
  const token = extractBearerToken(request.headers.get('authorization'))
  const session = verifyParentToken(token)
  if (!session) {
    return NextResponse.json(
      { error: 'Parent authentication required.' },
      { status: 401 },
    )
  }

  const body = await request.json().catch(() => null)
  const result = goDropStore.updateParentAccountPreferences(session.sub, {
    smsEnabled: typeof body?.smsEnabled === 'boolean' ? body.smsEnabled : undefined,
    emailEnabled: typeof body?.emailEnabled === 'boolean' ? body.emailEnabled : undefined,
    newPassword: typeof body?.newPassword === 'string' && body.newPassword.trim() ? body.newPassword : undefined,
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  return NextResponse.json(result)
}
