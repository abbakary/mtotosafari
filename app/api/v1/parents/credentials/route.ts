import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const parentId = typeof body?.parentId === 'string' ? body.parentId.trim() : ''
  if (!parentId) {
    return NextResponse.json({ error: 'parentId is required.' }, { status: 400 })
  }

  const customPassword =
    typeof body?.customPassword === 'string' && body.customPassword.trim()
      ? body.customPassword.trim()
      : undefined

  const result = await goDropStore.issueParentCredentials(parentId, {
    customPassword,
    sendInvite: body?.sendInvite !== false,
    actor: typeof body?.actor === 'string' ? body.actor : 'School Admin',
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  return NextResponse.json(result, { status: 201 })
}
