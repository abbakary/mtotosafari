import { TransportDashboard } from '@/components/transport-dashboard'
import { goDropStore } from '@/lib/server/store'

export const dynamic = 'force-dynamic'

export default function Page() {
  const initialWorkspace = goDropStore.getWorkspaceSnapshot('admin')
  return <TransportDashboard initialWorkspace={initialWorkspace} />
}
