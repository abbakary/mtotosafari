import { NextRequest, NextResponse } from 'next/server'
import { signParentToken } from '@/lib/server/auth'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!identifier || !password) {
    return NextResponse.json(
      { error: 'Email or phone number and password are required.' },
      { status: 400 },
    )
  }

  const result = goDropStore.authenticateParent(identifier, password)
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 401 })
  }

  const token = signParentToken(result.parent.id, result.parent.schoolId)
  return NextResponse.json({
    token,
    parent: result.parent,
    mustChangePassword: result.mustChangePassword,
  })
}
