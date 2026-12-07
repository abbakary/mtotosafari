'use client'

import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  History,
  Navigation,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  XCircle,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDistance, formatDuration } from '@/lib/geo'
import type { RouteDirection, Trip, WorkspaceSnapshot } from '@/lib/types'
import type { Section } from './transport-dashboard'

type TripStatusFilter =
  | 'ALL'
  | 'In progress'
  | 'Scheduled'
  | 'Did not run'
  | 'Completed'
  | 'Cancelled'

function formatTime12h(hhmm?: string): string {
  if (!hhmm) return '—'
  const parts = hhmm.split(':')
  const h = Number(parts[0])
  const m = Number(parts[1] || 0)
  if (!Number.isFinite(h)) return hhmm
  const period = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`
}

function formatDayLabel(dateStr: string): string {
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(Date.now() - 86400 * 1000).toISOString().slice(0, 10)
  if (dateStr === today) return 'Today'
  if (dateStr === yesterday) return 'Yesterday'
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
}

function getScheduledOverdueInfo(trip: Trip): { isLate: boolean; label: string } {
  if (trip.status !== 'Scheduled') return { isLate: false, label: '' }
  const scheduledIso = `${trip.date}T${trip.scheduledStart || '00:00'}:00`
  const scheduledMs = Date.parse(scheduledIso)
  if (Number.isNaN(scheduledMs)) return { isLate: false, label: '' }
  const diffMin = Math.floor((Date.now() - scheduledMs) / 60000)
  if (diffMin <= 0) return { isLate: false, label: '' }
  const hours = Math.floor(diffMin / 60)
  const mins = diffMin % 60
  const label = hours > 0 ? `${hours} h ${mins} min overdue` : `${mins} min overdue`
  return { isLate: true, label }
}

export function TripManagement({
  workspace,
  onRefresh,
  navigate,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
  navigate: (section: Section) => void
}) {
  const [statusFilter, setStatusFilter] = useState<TripStatusFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [typeFilter, setTypeFilter] = useState<'ALL' | RouteDirection>('ALL')

  const [mode, setMode] = useState<'list' | 'schedule' | 'view'>('list')
  const [selectedTripId, setSelectedTripId] = useState<string>('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')

  // Schedule form state
  const [tripName, setTripName] = useState('')
  const [direction, setDirection] = useState<RouteDirection>('MORNING')
  const [routeId, setRouteId] = useState(workspace.routes[0]?.id || '')
  const [vehicleId, setVehicleId] = useState(workspace.vehicles[0]?.id || '')
  const [driverId, setDriverId] = useState(
    workspace.staff.find(s => s.role === 'Driver')?.id || '',
  )
  const [matronId, setMatronId] = useState(
    workspace.staff.find(s => s.role === 'Matron' || s.role === 'Patron')?.id || '',
  )
  const [tripDate, setTripDate] = useState(new Date().toISOString().slice(0, 10))
  const [scheduledStart, setScheduledStart] = useState('07:00')
  const [scheduledEnd, setScheduledEnd] = useState('08:30')
  const [initialStatus, setInitialStatus] = useState<'Scheduled' | 'In progress'>('Scheduled')

  const counts = useMemo(() => {
    return {
      all: workspace.trips.length,
      onTheRoad: workspace.trips.filter(t => t.status === 'In progress').length,
      scheduled: workspace.trips.filter(t => t.status === 'Scheduled').length,
      didNotRun: workspace.trips.filter(t => t.status === 'Did not run').length,
      completed: workspace.trips.filter(t => t.status === 'Completed').length,
      cancelled: workspace.trips.filter(t => t.status === 'Cancelled').length,
    }
  }, [workspace.trips])

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...workspace.trips]
      .filter(t => {
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false
        if (typeFilter !== 'ALL' && t.direction !== typeFilter) return false
        if (fromDate && t.date < fromDate) return false
        if (toDate && t.date > toDate) return false
        if (q) {
          const route = workspace.routes.find(r => r.id === t.routeId)?.name || ''
          const veh = workspace.vehicles.find(v => v.id === t.vehicleId)?.registrationNumber || ''
          const drv = workspace.staff.find(s => s.id === t.driverId)?.name || ''
          const mat = workspace.staff.find(s => s.id === t.matronId)?.name || ''
          const hay = `${t.name} ${route} ${veh} ${drv} ${mat} ${t.status}`.toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .sort((a, b) => `${b.date}T${b.scheduledStart}`.localeCompare(`${a.date}T${a.scheduledStart}`))
  }, [
    workspace.trips,
    workspace.routes,
    workspace.vehicles,
    workspace.staff,
    statusFilter,
    typeFilter,
    fromDate,
    toDate,
    searchQuery,
  ])

  const selectedTrip = workspace.trips.find(t => t.id === selectedTripId) || null

  async function updateTripStatus(trip: Trip, nextStatus: Trip['status']) {
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/trips', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: trip.id,
          status: nextStatus,
        }),
      })
      if (!res.ok) throw new Error('Failed to update trip status.')
      setFeedback(`Trip "${trip.name}" updated to ${nextStatus}.`)
      await onRefresh()
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update trip.')
    } finally {
      setBusy(false)
    }
  }

  async function createScheduledTrip(e: React.FormEvent) {
    e.preventDefault()
    const selectedRoute = workspace.routes.find(r => r.id === routeId)
    const finalName =
      tripName.trim() ||
      `${selectedRoute?.name || 'School Route'} (${direction === 'MORNING' ? 'Pickup' : 'Drop-off'})`
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: finalName,
          direction,
          routeId,
          vehicleId,
          driverId,
          matronId,
          date: tripDate,
          scheduledStart,
          scheduledEnd,
          status: initialStatus,
        }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error || 'Could not schedule trip.')
      }
      setFeedback(`Trip "${finalName}" scheduled and manifest populated from route students.`)
      setTripName('')
      setMode('list')
      await onRefresh()
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error scheduling trip.')
    } finally {
      setBusy(false)
    }
  }

  function exportTripsCsv() {
    const header = [
      'ID',
      'Date',
      'Trip Name',
      'Type',
      'Route',
      'Vehicle',
      'Driver',
      'Matron',
      'Scheduled Start',
      'Scheduled End',
      'Status',
    ]
    const lines = filteredTrips.map(t => {
      const route = workspace.routes.find(r => r.id === t.routeId)?.name || ''
      const veh = workspace.vehicles.find(v => v.id === t.vehicleId)?.registrationNumber || ''
      const drv = workspace.staff.find(s => s.id === t.driverId)?.name || ''
      const mat = workspace.staff.find(s => s.id === t.matronId)?.name || ''
      return [
        t.id,
        t.date,
        t.name,
        t.direction === 'MORNING' ? 'Pickup' : 'Drop-off',
        route,
        veh,
        drv,
        mat,
        t.scheduledStart,
        t.scheduledEnd || '',
        t.status,
      ]
        .map(cell => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    })
    const csv = [header.join(','), ...lines].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `godrop-trips-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (mode === 'schedule') {
    return (
      <>
        <div className="form-breadcrumb">
          <button type="button" onClick={() => setMode('list')}>
            <ArrowLeft size={16} /> Back to trip management
          </button>
        </div>
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" /> SCHEDULE TRIP
            </div>
            <h1>Schedule a school trip</h1>
            <p>
              Locks the selected route&apos;s current Mapbox geometry &amp; station version onto the trip and populates student journeys automatically.
            </p>
          </div>
        </div>
        <form className="full-form" onSubmit={createScheduledTrip}>
          <section className="form-section">
            <div className="form-section-title">
              <div>
                <h2>Trip schedule &amp; dispatch assignment</h2>
                <p>Choose the route, direction, date window, vehicle, and assigned crew.</p>
              </div>
              <span className="form-badge">ROUTE SNAPSHOT</span>
            </div>
            <div className="form-grid">
              <label>
                <span>Trip name</span>
                <input
                  value={tripName}
                  onChange={e => setTripName(e.target.value)}
                  placeholder="Leave blank to auto-name from route"
                />
              </label>
              <label>
                <span>Type / Direction <span className="required">*</span></span>
                <select
                  value={direction}
                  onChange={e => setDirection(e.target.value as RouteDirection)}
                >
                  <option value="MORNING">Pickup (Morning · Stations → School)</option>
                  <option value="AFTERNOON">Drop-off (Afternoon · School → Stations)</option>
                </select>
              </label>
              <label>
                <span>Route <span className="required">*</span></span>
                <select required value={routeId} onChange={e => setRouteId(e.target.value)}>
                  {workspace.routes.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} (v{r.version} · {r.orderedStationIds.length} stops)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Vehicle <span className="required">*</span></span>
                <select required value={vehicleId} onChange={e => setVehicleId(e.target.value)}>
                  {workspace.vehicles.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.vehicleName} ({v.seatingCapacity} seats)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Driver</span>
                <select value={driverId} onChange={e => setDriverId(e.target.value)}>
                  <option value="">Unassigned</option>
                  {workspace.staff
                    .filter(s => s.role === 'Driver')
                    .map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                </select>
              </label>
              <label>
                <span>Matron / Chaperone</span>
                <select value={matronId} onChange={e => setMatronId(e.target.value)}>
                  <option value="">No matron assigned</option>
                  {workspace.staff
                    .filter(s => s.role === 'Matron' || s.role === 'Patron')
                    .map(m => (
                      <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                    ))}
                </select>
              </label>
              <label>
                <span>Trip date <span className="required">*</span></span>
                <input
                  type="date"
                  required
                  value={tripDate}
                  onChange={e => setTripDate(e.target.value)}
                />
              </label>
              <label>
                <span>Initial status</span>
                <select
                  value={initialStatus}
                  onChange={e => setInitialStatus(e.target.value as 'Scheduled' | 'In progress')}
                >
                  <option value="Scheduled">Scheduled (Upcoming)</option>
                  <option value="In progress">Start immediately (On the road)</option>
                </select>
              </label>
              <label>
                <span>Scheduled start <span className="required">*</span></span>
                <input
                  type="time"
                  required
                  value={scheduledStart}
                  onChange={e => setScheduledStart(e.target.value)}
                />
              </label>
              <label>
                <span>Scheduled end</span>
                <input
                  type="time"
                  value={scheduledEnd}
                  onChange={e => setScheduledEnd(e.target.value)}
                />
              </label>
            </div>
          </section>
          <div className="form-actions">
            <button type="button" className="outline-button" onClick={() => setMode('list')}>
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? 'Scheduling…' : 'Schedule trip'}
            </button>
          </div>
        </form>
      </>
    )
  }

  if (mode === 'view' && selectedTrip) {
    const route = workspace.routes.find(r => r.id === selectedTrip.routeId)
    const vehicle = workspace.vehicles.find(v => v.id === selectedTrip.vehicleId)
    const driver = workspace.staff.find(s => s.id === selectedTrip.driverId)
    const matron = workspace.staff.find(s => s.id === selectedTrip.matronId)
    const campus = workspace.campuses.find(c => c.id === route?.destinationCampusId)
    const tripStations = selectedTrip.orderedStationIdsSnapshot
      .map(id => workspace.stations.find(s => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
    const tripJourneys = workspace.journeys.filter(j => j.tripId === selectedTrip.id)
    const liveVehicle = workspace.liveVehicles.find(lv => lv.vehicle.id === selectedTrip.vehicleId)
    const overdue = getScheduledOverdueInfo(selectedTrip)

    return (
      <>
        <div className="form-breadcrumb">
          <button type="button" onClick={() => setMode('list')}>
            <ArrowLeft size={16} /> Back to trip management
          </button>
        </div>

        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" /> TRIP INSPECTOR · ROUTE v{selectedTrip.routeVersionNumber}
            </div>
            <h1>{selectedTrip.name}</h1>
            <p>
              {formatDayLabel(selectedTrip.date)} · {selectedTrip.direction === 'MORNING' ? 'Pickup' : 'Drop-off'} · {vehicle?.registrationNumber} · {driver?.name || 'No driver'} · {matron ? `1 chaperone (${matron.name})` : '0 chaperones'}
            </p>
          </div>
          <div className="heading-button-group">
            {selectedTrip.status === 'Scheduled' && (
              <>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void updateTripStatus(selectedTrip, 'In progress')}
                >
                  <Play size={15} /> Start trip
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy}
                  onClick={() => void updateTripStatus(selectedTrip, 'Did not run')}
                >
                  Mark did not run
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy}
                  onClick={() => void updateTripStatus(selectedTrip, 'Cancelled')}
                >
                  Cancel trip
                </button>
              </>
            )}
            {selectedTrip.status === 'In progress' && (
              <>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => navigate('Live tracking')}
                >
                  <Navigation size={15} /> Live tracking
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => navigate('Matron & attendance')}
                >
                  Matron attendance
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => void updateTripStatus(selectedTrip, 'Completed')}
                >
                  <Square size={14} /> Complete trip
                </button>
              </>
            )}
            {selectedTrip.status === 'Completed' && (
              <button
                type="button"
                className="primary-button"
                onClick={() => navigate('Trip playback')}
              >
                <History size={15} /> Replay in Trip Playback
              </button>
            )}
          </div>
        </div>

        {overdue.isLate && (
          <div className="setup-notice alert-notice">
            <AlertTriangle size={18} />
            <div>
              <strong>Late to start ({overdue.label})</strong>
              <p>
                Scheduled start was {formatTime12h(selectedTrip.scheduledStart)}. Start the trip or mark it as Did not run.
              </p>
            </div>
          </div>
        )}

        {feedback && <p className="map-feedback" role="status">{feedback}</p>}

        <div className="command-layout">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">IMMUTABLE ROUTE SNAPSHOT v{selectedTrip.routeVersionNumber}</div>
                <h2>Route Geometry &amp; Stops ({tripStations.length})</h2>
                <p>
                  {route ? `${formatDistance(route.estimatedDistanceMeters)} · ${formatDuration(route.estimatedDurationSeconds)}` : 'Snapshot preserved'}
                </p>
              </div>
              <span className="form-badge">
                {selectedTrip.status === 'In progress' ? 'On the road' : selectedTrip.status}
              </span>
            </div>
            <div className="map-in-panel">
              <GoDropMap
                mode="route"
                heightClass="tall-map"
                campuses={campus ? [campus] : []}
                stations={tripStations}
                orderedStopIds={selectedTrip.orderedStationIdsSnapshot}
                previewGeometry={selectedTrip.routeGeometrySnapshot}
                liveVehicles={
                  selectedTrip.status === 'In progress' && liveVehicle ? [liveVehicle] : []
                }
              />
            </div>
          </section>

          <section className="panel list-panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">TRIP MANIFEST</div>
                <h2>Assigned Students ({tripJourneys.length})</h2>
                <p>Individual verifications are confirmed separately from vehicle GPS.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Station</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tripJourneys.map(j => {
                    const st = workspace.students.find(s => s.id === j.studentId)
                    const station = workspace.stations.find(s => s.id === j.pickupStationId)
                    return (
                      <tr key={j.id}>
                        <td>
                          <strong>{st?.name || j.studentId}</strong>
                          <small>{st?.admission}</small>
                        </td>
                        <td>{station?.name || '—'}</td>
                        <td>
                          <span className="form-badge">{j.journeyStatus}</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!tripJourneys.length && (
                <div className="list-empty">
                  <h3>No student journeys linked</h3>
                  <p>Assign students to route {route?.name} to populate this manifest.</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </>
    )
  }

  const statusTabs: { key: TripStatusFilter; label: string; count: number }[] = [
    { key: 'ALL', label: 'All trips', count: counts.all },
    { key: 'In progress', label: 'On the road', count: counts.onTheRoad },
    { key: 'Scheduled', label: 'Scheduled', count: counts.scheduled },
    { key: 'Did not run', label: 'Did not run', count: counts.didNotRun },
    { key: 'Completed', label: 'Completed', count: counts.completed },
    { key: 'Cancelled', label: 'Cancelled', count: counts.cancelled },
  ]

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> TRIP MANAGEMENT
          </div>
          <div className="trip-title-row">
            <h1>Trip Management</h1>
            <span className="school-pill">
              {workspace.schoolName} ({workspace.schoolId})
            </span>
          </div>
          <p>
            Every trip for your school: what&apos;s on the road, what&apos;s coming up, and how past trips went.
          </p>
        </div>
        <div className="heading-button-group">
          <button type="button" className="outline-button" onClick={exportTripsCsv}>
            <Download size={15} /> Export
          </button>
          <button
            type="button"
            className="outline-button"
            onClick={() => navigate('Live tracking')}
          >
            <Navigation size={15} /> Live tracking
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => setMode('schedule')}
          >
            <Plus size={15} /> Schedule trip
          </button>
        </div>
      </div>

      {feedback && <p className="map-feedback" role="status">{feedback}</p>}

      <div className="trip-status-grid" role="tablist" aria-label="Filter trips by status">
        {statusTabs.map(tab => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.key}
            className={`trip-status-card ${statusFilter === tab.key ? 'active' : ''}`}
            onClick={() => setStatusFilter(tab.key)}
          >
            <span>{tab.label}</span>
            <strong>{tab.count}</strong>
          </button>
        ))}
      </div>

      <section className="panel filter-panel">
        <div className="trip-filter-bar">
          <label className="trip-filter-search">
            <span>Search</span>
            <div className="trip-input-icon">
              <Search size={15} />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Route, driver, vehicle or trip"
              />
            </div>
          </label>
          <label>
            <span>From</span>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
            />
          </label>
          <label>
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
            />
          </label>
          <label>
            <span>Type</span>
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as 'ALL' | RouteDirection)}
            >
              <option value="ALL">All types</option>
              <option value="MORNING">Pickup (Morning)</option>
              <option value="AFTERNOON">Drop-off (Afternoon)</option>
            </select>
          </label>
          <div className="trip-filter-actions">
            <button
              type="button"
              className="outline-button"
              onClick={() => {
                const today = new Date().toISOString().slice(0, 10)
                setFromDate(today)
                setToDate(today)
              }}
            >
              Today
            </button>
            {(fromDate || toDate || searchQuery || typeFilter !== 'ALL' || statusFilter !== 'ALL') && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setFromDate('')
                  setToDate('')
                  setSearchQuery('')
                  setTypeFilter('ALL')
                  setStatusFilter('ALL')
                }}
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="panel list-panel">
        <div className="panel-heading">
          <div>
            <div className="section-kicker">CENTRAL TRIP LOG</div>
            <h2>
              {statusTabs.find(t => t.key === statusFilter)?.label || 'All trips'}
            </h2>
            <p>
              {filteredTrips.length ? `1–${filteredTrips.length}` : '0'} of {workspace.trips.length} · most recent first
            </p>
          </div>
          <button
            type="button"
            className="outline-button"
            onClick={() => void onRefresh()}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th>Trip</th>
                <th>Status</th>
                <th>Timing</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredTrips.map(trip => {
                const vehicle = workspace.vehicles.find(v => v.id === trip.vehicleId)
                const driver = workspace.staff.find(s => s.id === trip.driverId)
                const matron = workspace.staff.find(s => s.id === trip.matronId)
                const overdue = getScheduledOverdueInfo(trip)
                const typeLabel = trip.direction === 'MORNING' ? 'Pickup' : 'Drop-off'
                const chaperoneText = matron ? '1 chaperone' : '0 chaperones'
                const manifestCount = workspace.journeys.filter(j => j.tripId === trip.id).length

                return (
                  <tr key={trip.id}>
                    <td>
                      <strong>{formatDayLabel(trip.date)}</strong>
                      <small>{formatTime12h(trip.scheduledStart)}</small>
                    </td>
                    <td>
                      <strong>{trip.name}</strong>
                      <small>
                        {typeLabel} · {vehicle?.registrationNumber || 'No vehicle'} ·{' '}
                        {driver?.name || 'Unassigned driver'} · {chaperoneText} · {manifestCount} students
                      </small>
                    </td>
                    <td>
                      {trip.status === 'In progress' ? (
                        <span className="trip-status-pill is-live">
                          <span className="status-dot live" /> On the road
                        </span>
                      ) : overdue.isLate ? (
                        <span className="trip-status-pill is-late">
                          <AlertTriangle size={13} /> Late to start
                        </span>
                      ) : trip.status === 'Scheduled' ? (
                        <span className="trip-status-pill is-scheduled">
                          <Clock size={13} /> Scheduled
                        </span>
                      ) : trip.status === 'Completed' ? (
                        <span className="trip-status-pill is-completed">
                          <CheckCircle2 size={13} /> Completed
                        </span>
                      ) : (
                        <span className="trip-status-pill is-cancelled">
                          <XCircle size={13} /> {trip.status}
                        </span>
                      )}
                    </td>
                    <td>
                      {trip.status === 'In progress' ? (
                        <>
                          <strong>
                            Started{' '}
                            {trip.actualStart
                              ? new Date(trip.actualStart).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : formatTime12h(trip.scheduledStart)}
                          </strong>
                          <small>
                            Stop {Math.min(trip.currentStationIndex + 1, Math.max(1, trip.orderedStationIdsSnapshot.length))}/
                            {Math.max(1, trip.orderedStationIdsSnapshot.length)} · {trip.deviationStatus}
                          </small>
                        </>
                      ) : overdue.isLate ? (
                        <>
                          <strong>Due {formatTime12h(trip.scheduledStart)}</strong>
                          <small className="overdue-text">{overdue.label}</small>
                        </>
                      ) : trip.status === 'Completed' ? (
                        <>
                          <strong>
                            Completed{' '}
                            {trip.completedAt
                              ? new Date(trip.completedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : formatTime12h(trip.scheduledEnd)}
                          </strong>
                          <small>Route v{trip.routeVersionNumber} snapshot saved</small>
                        </>
                      ) : (
                        <>
                          <strong>
                            {formatTime12h(trip.scheduledStart)}
                            {trip.scheduledEnd ? `–${formatTime12h(trip.scheduledEnd)}` : ''}
                          </strong>
                          <small>{trip.status.toLowerCase()}</small>
                        </>
                      )}
                    </td>
                    <td>
                      <div className="trip-row-actions">
                        {trip.status === 'Scheduled' && (
                          <button
                            type="button"
                            className="outline-button trip-mini-btn"
                            disabled={busy}
                            onClick={() => void updateTripStatus(trip, 'In progress')}
                          >
                            Start
                          </button>
                        )}
                        <button
                          type="button"
                          className="outline-button trip-mini-btn"
                          onClick={() => {
                            setSelectedTripId(trip.id)
                            setMode('view')
                          }}
                        >
                          <Eye size={14} /> View
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {!filteredTrips.length && (
            <div className="list-empty">
              <h3>No trips match these filters</h3>
              <p>Clear your date or status filters, or schedule a new trip above.</p>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
