'use client'

import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BusFront,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  GraduationCap,
  History,
  LayoutDashboard,
  MapPin,
  Menu,
  Navigation,
  Radar,
  Route,
  School,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { ManagementPage } from './transport-management'
import { GoDropMap } from './maps/go-drop-map'
import type { UserRole, WorkspaceSnapshot } from '@/lib/types'

export type Section =
  | 'Overview'
  | 'Live tracking'
  | 'Trip management'
  | 'Student journeys'
  | 'Trip playback'
  | 'Matron & attendance'
  | 'Driver console'
  | 'Parent portal'
  | 'Students'
  | 'Parents & guardians'
  | 'Staff'
  | 'Vehicles'
  | 'Routes'
  | 'Stations'
  | 'Schools & campuses'
  | 'Geofences'
  | 'Safety & incidents'
  | 'Reports'
  | 'Settings'

type NavItem = { name: Section; icon: typeof Navigation }
const groups: { label: string; items: NavItem[] }[] = [
  {
    label: 'WORKSPACE',
    items: [
      { name: 'Overview', icon: LayoutDashboard },
      { name: 'Live tracking', icon: Navigation },
      { name: 'Trip management', icon: ClipboardList },
      { name: 'Student journeys', icon: Activity },
      { name: 'Trip playback', icon: History },
    ],
  },
  {
    label: 'ROLE PORTALS',
    items: [
      { name: 'Matron & attendance', icon: ClipboardCheck },
      { name: 'Driver console', icon: Compass },
      { name: 'Parent portal', icon: UserCheck },
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { name: 'Students', icon: GraduationCap },
      { name: 'Parents & guardians', icon: Users },
      { name: 'Staff', icon: Users },
      { name: 'Vehicles', icon: BusFront },
      { name: 'Routes', icon: Route },
      { name: 'Stations', icon: MapPin },
      { name: 'Schools & campuses', icon: School },
      { name: 'Geofences', icon: Radar },
    ],
  },
  {
    label: 'SAFETY & INSIGHTS',
    items: [
      { name: 'Safety & incidents', icon: ShieldAlert },
      { name: 'Reports', icon: CalendarDays },
    ],
  },
]

function Sidebar({
  current,
  onNavigate,
  open,
  onClose,
}: {
  current: Section
  onNavigate: (section: Section) => void
  open: boolean
  onClose: () => void
}) {
  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="brand">
        <div className="brand-mark">
          <Navigation size={22} fill="currentColor" />
        </div>
        <div>
          <strong>
            go<span>drop</span>
            <i>.</i>
          </strong>
          <small>EVERY CHILD. EVERY STEP.</small>
        </div>
        <button
          type="button"
          className="mobile-close icon-button"
          onClick={onClose}
          aria-label="Close navigation"
        >
          <X size={19} />
        </button>
      </div>
      <div className="workspace">
        <div className="workspace-icon">
          <School size={19} />
        </div>
        <div>
          <strong>Greenfield Academy</strong>
          <small>Go Drop 2.0 · Mapbox</small>
        </div>
        <ChevronDown size={15} className="workspace-chevron" />
      </div>
      <nav aria-label="Main navigation" className="nav-groups">
        {groups.map(group => (
          <div key={group.label} className="nav-group">
            <p>{group.label}</p>
            {group.items.map(({ name, icon: Icon }) => (
              <button
                type="button"
                key={name}
                className={`nav-item ${current === name ? 'active' : ''}`}
                onClick={() => {
                  onNavigate(name)
                  onClose()
                }}
                aria-current={current === name ? 'page' : undefined}
              >
                <Icon size={18} />
                <span>{name}</span>
                {current === name && <span className="nav-dot" />}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button
          type="button"
          className={`nav-item ${current === 'Settings' ? 'active' : ''}`}
          onClick={() => {
            onNavigate('Settings')
            onClose()
          }}
        >
          <Settings size={18} /> Settings
        </button>
        <div className="sidebar-note">
          <div className="sidebar-note-icon">
            <ShieldCheck size={18} />
          </div>
          <div>
            <strong>Every journey matters.</strong>
            <span>GPS ≠ Student handover.</span>
          </div>
        </div>
      </div>
    </aside>
  )
}

function Overview({
  navigate,
  workspace,
  onRefresh,
}: {
  navigate: (section: Section) => void
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
}) {
  const [selectedRouteId, setSelectedRouteId] = useState('')
  const [followBuses, setFollowBuses] = useState(false)
  const [fitSignal, setFitSignal] = useState(0)
  const [pinging, setPinging] = useState(false)

  const activeTrips = workspace.trips.filter(t => t.status === 'In progress').length
  const onboardCount = workspace.journeys.filter(j =>
    ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
  ).length
  const stats = [
    { label: 'Students', value: workspace.students.length, icon: Users },
    { label: 'Vehicles', value: workspace.vehicles.length, icon: BusFront },
    { label: 'Active trips', value: activeTrips, icon: Route },
    { label: 'On board now', value: onboardCount, icon: ShieldCheck },
  ]

  const focusedRoute = workspace.routes.find(r => r.id === selectedRouteId)

  async function sendOverviewPing() {
    setPinging(true)
    try {
      const active = workspace.trips.filter(t => t.status === 'In progress')
      await Promise.all(
        active.map(t =>
          fetch('/api/v1/gps/locations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vehicleId: t.vehicleId, simulateStep: true, stepDelta: 2 }),
          }),
        ),
      )
      await onRefresh()
    } finally {
      setPinging(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> TRANSPORT COMMAND CENTRE
          </div>
          <h1>Good to see you here.</h1>
          <p>Everything you need to keep every child&apos;s journey safe, verified, and connected.</p>
        </div>
        <div className="heading-actions">
          <span className="date-chip">
            <CalendarDays size={16} /> {workspace.stations.length} central stations ·{' '}
            {workspace.routes.length} routes
          </span>
        </div>
      </div>

      <div className="setup-notice">
        <span className="setup-symbol">
          <ShieldCheck size={18} />
        </span>
        <div>
          <strong>Central Mapbox &amp; Student Journey Engine Active</strong>
          <p>
            Stations, routes, geofences, live GPS pings, matron verifications, and parent tracking share one central backend database.
          </p>
        </div>
      </div>

      <div className="stats-grid">
        {stats.map(({ label, value, icon: Icon }) => (
          <div className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <div className="stat-icon">
                <Icon size={18} />
              </div>
            </div>
            <div className="stat-value">{value}</div>
            <div className="stat-detail">
              <span className="status-dot live" /> Central backend
            </div>
          </div>
        ))}
      </div>

      <div className="overview-grid-expanded">
        <section className="panel map-panel">
          <div className="panel-heading overview-map-head">
            <div>
              <div className="section-kicker">YOUR FLEET AT A GLANCE</div>
              <h2>Live Transport Overview</h2>
              <p>Click any bus or station for live occupancy, ETA, and stop order.</p>
            </div>
            <div className="overview-map-controls">
              <select
                aria-label="Highlight route on overview map"
                className="outline-select"
                value={selectedRouteId}
                onChange={e => {
                  setSelectedRouteId(e.target.value)
                  setFitSignal(s => s + 1)
                }}
              >
                <option value="">All routes ({workspace.routes.length})</option>
                {workspace.routes.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
              <button
                type="button"
                className={followBuses ? 'primary-button trip-mini-btn' : 'outline-button trip-mini-btn'}
                onClick={() => setFollowBuses(v => !v)}
              >
                <Compass size={14} /> {followBuses ? 'Following buses' : 'Follow buses'}
              </button>
              <button
                type="button"
                className="outline-button trip-mini-btn"
                onClick={() => setFitSignal(s => s + 1)}
              >
                Fit map
              </button>
              <button
                type="button"
                className="outline-button trip-mini-btn"
                disabled={pinging}
                onClick={() => void sendOverviewPing()}
              >
                {pinging ? 'Updating…' : 'Send GPS ping'}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => navigate('Live tracking')}
              >
                Full live tracking <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <div className="map-in-panel">
            <GoDropMap
              mode="command"
              heightClass="overview-map"
              campuses={workspace.campuses}
              stations={
                focusedRoute
                  ? workspace.stations.filter(s => focusedRoute.orderedStationIds.includes(s.id))
                  : workspace.stations
              }
              routes={workspace.routes}
              selectedRouteId={focusedRoute?.id}
              orderedStopIds={focusedRoute?.orderedStationIds}
              geofences={workspace.geofences}
              liveVehicles={workspace.liveVehicles}
              followBuses={followBuses}
              fitBoundsSignal={fitSignal}
              incidents={workspace.incidents}
            />
          </div>
        </section>

        <section className="panel activity-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">STUDENT JOURNEYS</div>
              <h2>Live Verification Feed</h2>
              <p>Confirmed separately from vehicle GPS.</p>
            </div>
          </div>
          <div className="overview-journey-feed">
            {workspace.journeys.slice(0, 5).map(j => {
              const st = workspace.students.find(s => s.id === j.studentId)
              const station = workspace.stations.find(s => s.id === j.pickupStationId)
              return (
                <div className="overview-journey-row" key={j.id}>
                  <div>
                    <strong>{st?.name || j.studentId}</strong>
                    <small>{station?.name || 'Station'}</small>
                  </div>
                  <span className="form-badge">{j.journeyStatus}</span>
                </div>
              )
            })}
          </div>
          <div className="activity-footer">
            <button
              type="button"
              className="text-button"
              onClick={() => navigate('Student journeys')}
            >
              View student journeys <ArrowRight size={16} />
            </button>
          </div>
        </section>
      </div>

      <div className="bottom-grid">
        <section className="panel quick-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">OPERATIONAL WORKFLOWS</div>
              <h2>Role &amp; Map Portals</h2>
              <p>Test the complete Go Drop 2.0 loop across all connected users.</p>
            </div>
          </div>
          <div className="quick-links">
            <button type="button" onClick={() => navigate('Matron & attendance')}>
              <span className="quick-icon">
                <ClipboardCheck size={19} />
              </span>
              <span>
                <strong>Matron location-aware attendance</strong>
                <small>Auto-filters expected students at approaching stations &amp; offline sync</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button type="button" onClick={() => navigate('Parent portal')}>
              <span className="quick-icon">
                <UserCheck size={19} />
              </span>
              <span>
                <strong>Parent child-focused tracking</strong>
                <small>Role-scoped child bus location, ETA, and journey timeline</small>
              </span>
              <ChevronRight size={18} />
            </button>
            <button type="button" onClick={() => navigate('Routes')}>
              <span className="quick-icon">
                <Route size={19} />
              </span>
              <span>
                <strong>Visual Mapbox route builder</strong>
                <small>Directions preview, Matrix optimisation proposal &amp; route versioning</small>
              </span>
              <ChevronRight size={18} />
            </button>
          </div>
        </section>

        <section className="safety-card">
          <div>
            <span className="safety-icon">
              <ShieldCheck size={21} />
            </span>
            <p className="safety-kicker">SAFETY FIRST, ALWAYS</p>
            <h2>
              Every child.
              <br />
              Every journey.
              <br />
              <em>Every step.</em>
            </h2>
            <p className="safety-copy">
              A bus entering the school gate never marks a child delivered — human verification completes every step.
            </p>
          </div>
          <span className="safety-bottom">
            GO DROP 2.0 <ArrowRight size={16} />
          </span>
        </section>
      </div>

      <footer className="footer">
        <span>© Go Drop 2.0 · FJB&apos;s Softech Limited</span>
        <span>Powered by Mapbox</span>
      </footer>
    </>
  )
}

class SectionErrorBoundary extends Component<
  { sectionName: string; onReset: () => void; children: ReactNode },
  { errorMessage: string }
> {
  state = { errorMessage: '' }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error.message || 'Unable to render this section.' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[GoDrop] Section render error:', error, info)
  }

  componentDidUpdate(prevProps: { sectionName: string }) {
    if (prevProps.sectionName !== this.props.sectionName && this.state.errorMessage) {
      this.setState({ errorMessage: '' })
    }
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <section className="panel detail-panel" role="alert">
          <h2>Unable to load {this.props.sectionName}</h2>
          <p>{this.state.errorMessage}</p>
          <div className="form-actions">
            <button type="button" className="primary-button" onClick={this.props.onReset}>
              Return to overview
            </button>
          </div>
        </section>
      )
    }
    return this.props.children
  }
}

export function TransportDashboard({
  initialWorkspace,
}: {
  initialWorkspace?: WorkspaceSnapshot
}) {
  const [section, setSection] = useState<Section>('Overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [role, setRole] = useState<UserRole>('admin')
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(
    initialWorkspace || null,
  )
  const [sseConnected, setSseConnected] = useState(false)
  const [offlineMode, setOfflineMode] = useState(false)

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/workspace?role=admin', { cache: 'no-store' })
      if (res.ok) {
        const json = (await res.json()) as WorkspaceSnapshot
        setWorkspace(json)
      }
    } catch (err) {
      console.warn('[GoDrop] Failed to fetch workspace:', err)
    }
  }, [])

  useEffect(() => {
    if (!initialWorkspace) {
      void refreshWorkspace()
    }
  }, [initialWorkspace, refreshWorkspace])

  // Subscribe to Server-Sent Events (/api/v1/stream) for real-time updates
  useEffect(() => {
    if (offlineMode || typeof EventSource === 'undefined') {
      setSseConnected(false)
      return
    }
    let source: EventSource | null = null
    try {
      source = new EventSource('/api/v1/stream')
      source.addEventListener('connected', () => setSseConnected(true))
      const handleSync = () => {
        void refreshWorkspace()
      }
      source.addEventListener('gps_update', handleSync)
      source.addEventListener('attendance_event', handleSync)
      source.addEventListener('incident_event', handleSync)
      source.addEventListener('workspace_sync', handleSync)
      source.onerror = () => setSseConnected(false)
    } catch {
      setSseConnected(false)
    }

    return () => {
      source?.close()
      setSseConnected(false)
    }
  }, [offlineMode, refreshWorkspace])

  function navigate(next: Section) {
    setSection(next)
    window.scrollTo({ top: 0 })
  }

  function handleRoleSwitch(nextRole: UserRole) {
    setRole(nextRole)
    if (nextRole === 'matron') navigate('Matron & attendance')
    else if (nextRole === 'driver') navigate('Driver console')
    else if (nextRole === 'parent') navigate('Parent portal')
    else navigate('Overview')
  }

  return (
    <div className="app-shell">
      <Sidebar
        current={section}
        onNavigate={navigate}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-button icon-button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb-muted">Workspace</span>
            <ChevronRight size={15} />
            <strong>{section}</strong>
          </div>
          <div className="topbar-right">
            <select
              aria-label="Switch user role view"
              className="role-select"
              value={role}
              onChange={e => handleRoleSwitch(e.target.value as UserRole)}
            >
              <option value="admin">Role: School Admin</option>
              <option value="officer">Role: Transport Officer</option>
              <option value="matron">Role: Matron / Patron</option>
              <option value="driver">Role: Driver</option>
              <option value="parent">Role: Parent</option>
            </select>
            <span className="connection">
              <span className={sseConnected ? 'live-dot' : ''} />
              {offlineMode ? 'Offline mode' : sseConnected ? 'Live stream' : 'Connecting…'}
            </span>
            <div className="avatar">GD</div>
          </div>
        </header>
        <main className="main-content">
          {!workspace ? (
            <section className="panel detail-panel">
              <p>Loading Go Drop 2.0 central transport workspace…</p>
            </section>
          ) : section === 'Overview' ? (
            <Overview navigate={navigate} workspace={workspace} onRefresh={refreshWorkspace} />
          ) : (
            <SectionErrorBoundary sectionName={section} onReset={() => navigate('Overview')}>
              <ManagementPage
                key={section}
                section={section}
                workspace={workspace}
                offlineMode={offlineMode}
                onToggleOffline={setOfflineMode}
                onRefresh={refreshWorkspace}
                navigate={navigate}
              />
            </SectionErrorBoundary>
          )}
        </main>
      </div>
    </div>
  )
}
