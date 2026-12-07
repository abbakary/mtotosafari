import { NextRequest, NextResponse } from 'next/server'
import { extractBearerToken, verifyParentToken } from '@/lib/server/auth'
import { goDropStore } from '@/lib/server/store'
import type { UserRole } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const roleParam = (searchParams.get('role') || 'admin') as UserRole
  const bearer = extractBearerToken(request.headers.get('authorization'))
  const parentSession = bearer ? verifyParentToken(bearer) : null

  if (bearer && !parentSession) {
    return NextResponse.json({ error: 'Invalid session token.' }, { status: 401 })
  }

  const effectiveRole: UserRole = parentSession ? 'parent' : roleParam
  const parentId = parentSession
    ? parentSession.sub
    : searchParams.get('parentId') || undefined
  const vehicleId = searchParams.get('vehicleId') || undefined

  const snapshot = goDropStore.getWorkspaceSnapshot(effectiveRole, {
    parentId,
    vehicleId,
  })
  return NextResponse.json(snapshot)
}

