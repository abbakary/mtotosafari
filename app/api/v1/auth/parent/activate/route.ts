import { NextRequest, NextResponse } from 'next/server'
import { signParentToken } from '@/lib/server/auth'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : ''
  const admissionNumber =
    typeof body?.admissionNumber === 'string' ? body.admissionNumber.trim() : ''
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''

  if (!identifier || !admissionNumber || !newPassword) {
    return NextResponse.json(
      { error: 'Email or phone number, student admission ID, and a new password are required.' },
      { status: 400 },
    )
  }

  const result = await goDropStore.activateParentAccount({
    identifier,
    admissionNumber,
    newPassword,
  })
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  const token = signParentToken(result.parent.id, result.parent.schoolId)
  return NextResponse.json({
    token,
    parent: result.parent,
    mustChangePassword: false,
  })
}
