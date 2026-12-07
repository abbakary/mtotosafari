import { NextRequest, NextResponse } from 'next/server'
import { goDropStore } from '@/lib/server/store'
import type { UserRole } from '@/lib/types'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const roleParam = (searchParams.get('role') || 'admin') as UserRole
  const parentId = searchParams.get('parentId') || undefined
  const vehicleId = searchParams.get('vehicleId') || undefined

  const snapshot = goDropStore.getWorkspaceSnapshot(roleParam, {
    parentId,
    vehicleId,
  })
  return NextResponse.json(snapshot)
}
