'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  BusFront,
  Compass,
  MapPin,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Radio,
  RefreshCw,
  ShieldAlert,
  Square,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDistance } from '@/lib/geo'
import type { WorkspaceSnapshot } from '@/lib/types'

export function LiveCommandCentre({
  workspace,
  onRefresh,
  onNavigateTrip,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
  onNavigateTrip?: () => void
}) {
  const [campusFilter, setCampusFilter] = useState('')
  const [routeFilter, setRouteFilter] = useState('')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [driverFilter, setDriverFilter] = useState('')
  const [matronFilter, setMatronFilter] = useState('')
  const [directionFilter, setDirectionFilter] = useState('')
  const [safetyFilter, setSafetyFilter] = useState('')
  const [showBusesLive, setShowBusesLive] = useState(true)
  const [followBuses, setFollowBuses] = useState(false)
  const [showOverlayCard, setShowOverlayCard] = useState(true)
  const [fitBoundsSignal, setFitBoundsSignal] = useState(0)
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    workspace.liveVehicles.find(v => v.trip)?.vehicle.id || '',
  )
  const [selectedStationId, setSelectedStationId] = useState<string>('')
  const [autoStream, setAutoStream] = useState(false)
  const [stepping, setStepping] = useState(false)

  const filteredVehicles = useMemo(() => {
    return workspace.liveVehicles.filter(lv => {
      if (campusFilter && lv.route?.campusId !== campusFilter) return false
      if (routeFilter && lv.route?.id !== routeFilter) return false
      if (vehicleFilter && lv.vehicle.id !== vehicleFilter) return false
      if (driverFilter && lv.driver?.id !== driverFilter) return false
      if (matronFilter && lv.matron?.id !== matronFilter) return false
      if (directionFilter && lv.trip?.direction !== directionFilter) return false
      if (safetyFilter === 'INCIDENT' && !lv.activeIncident) return false
      if (safetyFilter === 'DELAYED' && lv.freshness.status === 'LIVE') return false
      if (safetyFilter === 'DEVIATION' && lv.trip?.deviationStatus === 'On route') return false
      return true
    })
  }, [
    workspace.liveVehicles,
    campusFilter,
    routeFilter,
    vehicleFilter,
    driverFilter,
    matronFilter,
    directionFilter,
    safetyFilter,
  ])

  const selectedVehicle = useMemo(
    () =>
      filteredVehicles.find(v => v.vehicle.id === selectedVehicleId) ||
      filteredVehicles[0],
    [filteredVehicles, selectedVehicleId],
  )

  const activeRoute = useMemo(() => {
    const id = routeFilter || selectedVehicle?.route?.id
    return workspace.routes.find(r => r.id === id)
  }, [workspace.routes, routeFilter, selectedVehicle?.route?.id])

  const visibleStations = useMemo(() => {
    if (!routeFilter || !activeRoute) return workspace.stations
    return workspace.stations.filter(s => activeRoute.orderedStationIds.includes(s.id))
  }, [workspace.stations, routeFilter, activeRoute])

  const selectedStation = useMemo(
    () => workspace.stations.find(s => s.id === selectedStationId),
    [workspace.stations, selectedStationId],
  )

  const stationExpectedJourneys = useMemo(() => {
    if (!selectedStation) return []
    return workspace.journeys.filter(j => j.pickupStationId === selectedStation.id)
  }, [workspace.journeys, selectedStation])

  async function simulateTick() {
    setStepping(true)
    try {
      const activeTrips = workspace.trips.filter(t => t.status === 'In progress')
      await Promise.all(
        activeTrips.map(t =>
          fetch('/api/v1/gps/locations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vehicleId: t.vehicleId, simulateStep: true, stepDelta: 2 }),
          }),
        ),
      )
      await onRefresh()
    } finally {
      setStepping(false)
    }
  }

  useEffect(() => {
    if (!autoStream) return
    const timer = setInterval(() => {
      void simulateTick()
    }, 5000)
    return () => clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStream, workspace.trips])

  const schoolOnboardWarnings = useMemo(() => {
    return workspace.journeys.filter(
      j => j.journeyStatus === 'School geofence reached',
    )
  }, [workspace.journeys])

  const busesOnRoadCount = filteredVehicles.filter(v => v.trip?.status === 'In progress').length

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> TRANSPORT COMMAND CENTRE
          </div>
          <h1>Live tracking &amp; fleet map</h1>
          <p>
            Real-time GPS updates via backend &amp; SSE stream — Mapbox Directions is never called per GPS tick.
          </p>
        </div>
        <div className="heading-button-group">
          <button
            type="button"
            className="outline-button"
            onClick={() => void simulateTick()}
            disabled={stepping}
          >
            <RefreshCw size={15} /> {stepping ? 'Updating…' : 'Send GPS ping'}
          </button>
          <button
            type="button"
            className={autoStream ? 'primary-button' : 'outline-button'}
            onClick={() => setAutoStream(v => !v)}
          >
            {autoStream ? <Square size={14} /> : <Play size={14} />}
            {autoStream ? 'Stop auto-drive' : 'Auto-drive fleet'}
          </button>
          {onNavigateTrip && (
            <button
              type="button"
              className="outline-button"
              onClick={onNavigateTrip}
            >
              Trip management
            </button>
          )}
        </div>
      </div>

      {schoolOnboardWarnings.length > 0 && (
        <div className="setup-notice alert-notice">
          <span className="setup-symbol">
            <ShieldAlert size={18} />
          </span>
          <div>
            <strong>
              {schoolOnboardWarnings.length}{' '}
              {schoolOnboardWarnings.length === 1 ? 'student is' : 'students are'} still on board inside school geofence
            </strong>
            <p>
              Vehicle arrival at school never auto-completes student delivery. A matron must confirm disembarking and handover separately.
            </p>
          </div>
        </div>
      )}

      <section className="panel live-map-hero-panel">
        <div
          className={`live-tracking-stage ${showOverlayCard ? 'live-overlay-open' : 'live-overlay-hidden'}`}
        >
          {showOverlayCard && (
            <aside className="live-overlay-panel" aria-label="Live tracking controls">
              <div className="live-overlay-card">
                <div className="live-overlay-head">
                  <h2>Live tracking</h2>
                  <button
                    type="button"
                    className="outline-button trip-mini-btn"
                    aria-label="Hide live tracking card"
                    onClick={() => setShowOverlayCard(false)}
                  >
                    <PanelLeftClose size={13} /> Hide
                  </button>
                </div>
                <div className="live-overlay-btns">
                  <button
                    type="button"
                    className="outline-button trip-mini-btn"
                    onClick={() => void onRefresh()}
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                  <button
                    type="button"
                    className="outline-button trip-mini-btn"
                    onClick={() => setFitBoundsSignal(s => s + 1)}
                  >
                    <Compass size={13} /> Fit map
                  </button>
                </div>
                <p className="live-overlay-status">
                  <BusFront size={13} />{' '}
                  {busesOnRoadCount > 0
                    ? `${busesOnRoadCount} ${busesOnRoadCount === 1 ? 'bus' : 'buses'} on the road`
                    : 'No buses on the road right now'}{' '}
                  · updated {new Date(workspace.serverTime).toLocaleTimeString()}
                </p>

                <label className="live-toggle-row">
                  <div>
                    <strong>Show buses live</strong>
                    <small>Live. Buses move as they report in.</small>
                  </div>
                  <input
                    type="checkbox"
                    className="switch-input"
                    checked={showBusesLive}
                    onChange={e => setShowBusesLive(e.target.checked)}
                  />
                </label>

                <label className="live-toggle-row">
                  <div>
                    <strong>Follow the buses</strong>
                    <small>Keeps the map centred on the buses. Turn off to look around freely.</small>
                  </div>
                  <input
                    type="checkbox"
                    className="switch-input"
                    checked={followBuses}
                    onChange={e => setFollowBuses(e.target.checked)}
                  />
                </label>
              </div>

              <div className="live-overlay-card">
                <label className="live-route-select-label">
                  <span>Route</span>
                  <select
                    value={routeFilter}
                    onChange={e => {
                      setRouteFilter(e.target.value)
                      setFitBoundsSignal(s => s + 1)
                    }}
                  >
                    <option value="">All routes ({workspace.routes.length})</option>
                    {workspace.routes.map(r => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.direction})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="live-overlay-card">
                <strong className="live-legend-title">Legend</strong>
                <div className="live-legend-grid">
                  <span><i className="legend-swatch pickup" /> Pickup</span>
                  <span><i className="legend-swatch station" /> Drop-off</span>
                  <span><i className="legend-swatch both" /> Both</span>
                  <span><i className="legend-swatch other" /> Other</span>
                  <span><i className="legend-swatch live" /> Active trip</span>
                  <span><i className="legend-swatch campus" /> School geofence</span>
                </div>
                <small className="live-legend-note">
                  Stop markers show order; P / D / B indicate pickup, drop-off, or both.
                </small>
              </div>
            </aside>
          )}

          <div className="live-map-canvas-wrap">
            <GoDropMap
              mode="command"
              heightClass="command-hero-map"
              campuses={workspace.campuses}
              stations={visibleStations}
              routes={workspace.routes}
              selectedRouteId={activeRoute?.id}
              orderedStopIds={activeRoute?.orderedStationIds}
              geofences={workspace.geofences}
              liveVehicles={filteredVehicles}
              selectedVehicleId={selectedVehicle?.vehicle.id}
              showVehicles={showBusesLive}
              followBuses={followBuses}
              fitBoundsSignal={fitBoundsSignal}
              fitLeftPadding={showOverlayCard ? 350 : 48}
              topBarLeft={
                !showOverlayCard ? (
                  <button
                    type="button"
                    className="live-overlay-restore"
                    aria-label="Show live tracking controls"
                    onClick={() => setShowOverlayCard(true)}
                  >
                    <PanelLeftOpen size={14} /> Show controls ({busesOnRoadCount} live)
                  </button>
                ) : null
              }
              onSelectVehicle={id => {
                setSelectedVehicleId(id)
                setSelectedStationId('')
              }}
              onSelectStation={id => setSelectedStationId(id)}
              incidents={workspace.incidents}
            />
          </div>
        </div>
      </section>

      <section className="panel filter-panel">
        <div className="command-filters">
          <label>
            Campus
            <select value={campusFilter} onChange={e => setCampusFilter(e.target.value)}>
              <option value="">All campuses</option>
              {workspace.campuses.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label>
            Vehicle
            <select value={vehicleFilter} onChange={e => setVehicleFilter(e.target.value)}>
              <option value="">All vehicles</option>
              {workspace.vehicles.map(v => (
                <option key={v.id} value={v.id}>{v.registrationNumber}</option>
              ))}
            </select>
          </label>
          <label>
            Driver
            <select value={driverFilter} onChange={e => setDriverFilter(e.target.value)}>
              <option value="">All drivers</option>
              {workspace.staff.filter(s => s.role === 'Driver').map(d => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </label>
          <label>
            Matron / Patron
            <select value={matronFilter} onChange={e => setMatronFilter(e.target.value)}>
              <option value="">All matrons</option>
              {workspace.staff.filter(s => s.role === 'Matron' || s.role === 'Patron').map(m => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
          <label>
            Direction
            <select value={directionFilter} onChange={e => setDirectionFilter(e.target.value)}>
              <option value="">All directions</option>
              <option value="MORNING">Morning</option>
              <option value="AFTERNOON">Afternoon</option>
            </select>
          </label>
          <label>
            Safety status
            <select value={safetyFilter} onChange={e => setSafetyFilter(e.target.value)}>
              <option value="">All statuses</option>
              <option value="DELAYED">Delayed / Offline GPS</option>
              <option value="DEVIATION">Route deviation</option>
              <option value="INCIDENT">Active incident</option>
            </select>
          </label>
        </div>
      </section>

      <div className="bottom-grid">
        <section className="panel side-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">VEHICLES IN SERVICE</div>
              <h2>Fleet Telemetry</h2>
            </div>
            <span className="live-stream-pill">
              <Radio size={13} /> {filteredVehicles.filter(v => v.freshness.status === 'LIVE').length} LIVE
            </span>
          </div>
          <div className="fleet-list">
            {filteredVehicles.map(lv => (
              <button
                type="button"
                key={lv.vehicle.id}
                className={`fleet-item ${selectedVehicle?.vehicle.id === lv.vehicle.id ? 'selected' : ''}`}
                onClick={() => setSelectedVehicleId(lv.vehicle.id)}
              >
                <div className="fleet-item-top">
                  <strong>
                    <BusFront size={15} /> {lv.vehicle.registrationNumber}
                  </strong>
                  <span className={`freshness-tag ${lv.freshness.status.toLowerCase()}`}>
                    {lv.freshness.status}
                  </span>
                </div>
                <p>{lv.trip?.name || 'Standby · No active trip'}</p>
                <div className="fleet-item-meta">
                  <span>{lv.freshness.label}</span>
                  <span>{lv.onBoardCount}/{lv.assignedCount} onboard</span>
                </div>
                {lv.trip && lv.trip.deviationStatus !== 'On route' && (
                  <div className="fleet-item-warn">
                    <Navigation size={12} /> {lv.trip.deviationStatus} ({formatDistance(lv.trip.deviationDistanceMeters)})
                  </div>
                )}
              </button>
            ))}
          </div>
        </section>

        <div className="command-side">
          {selectedStation && (
            <section className="panel side-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">SELECTED STATION</div>
                  <h2>
                    <MapPin size={16} /> {selectedStation.name} ({selectedStation.code})
                  </h2>
                  <p>{selectedStation.safetyInstructions || selectedStation.address}</p>
                </div>
              </div>
              <div className="side-panel-body">
                <p className="muted-caption">
                  Expected students at this station ({stationExpectedJourneys.length}):
                </p>
                <ul className="mini-student-list">
                  {stationExpectedJourneys.map(j => {
                    const st = workspace.students.find(s => s.id === j.studentId)
                    return (
                      <li key={j.id}>
                        <strong>{st?.name || j.studentId}</strong>
                        <span>{j.journeyStatus}</span>
                      </li>
                    )
                  })}
                  {!stationExpectedJourneys.length && (
                    <li className="muted-caption">No students assigned to this station on active trips.</li>
                  )}
                </ul>
              </div>
            </section>
          )}

          <section className="panel side-panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">BACKEND GEOFENCE LOG</div>
                <h2>Recent Arrivals &amp; Exits</h2>
              </div>
              {onNavigateTrip && (
                <button type="button" className="text-button" onClick={onNavigateTrip}>
                  Trip management
                </button>
              )}
            </div>
            <div className="side-panel-body">
              <ul className="geofence-event-list">
                {workspace.geofenceEvents.slice(0, 8).map(ev => {
                  const veh = workspace.vehicles.find(v => v.id === ev.vehicleId)
                  return (
                    <li key={ev.id}>
                      <Activity size={14} />
                      <div>
                        <strong>
                          {veh?.registrationNumber || ev.vehicleId} {ev.eventType === 'ENTER' ? 'entered' : 'exited'} {ev.targetName}
                        </strong>
                        <small>{new Date(ev.occurredAt).toLocaleTimeString()}</small>
                      </div>
                    </li>
                  )
                })}
                {!workspace.geofenceEvents.length && (
                  <li className="muted-caption">No geofence events recorded yet.</li>
                )}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
