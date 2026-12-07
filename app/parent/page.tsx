import Link from 'next/link'
import { Navigation } from 'lucide-react'
import { ParentPortal } from '@/components/parent-portal'

export default function ParentPortalPage() {
  return (
    <div className="parent-page-root">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark">
            <Navigation size={18} fill="currentColor" />
          </div>
          <strong>Go Drop Parent Portal</strong>
        </div>
        <div className="topbar-right">
          <Link href="/" className="text-button">
            School management console
          </Link>
        </div>
      </header>
      <main className="main-content">
        <ParentPortal standalone />
      </main>
    </div>
  )
}
