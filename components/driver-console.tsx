'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  Compass,
  Navigation,
  ShieldAlert,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDistance, formatDuration, haversineDistanceMeters } from '@/lib/geo'
import type { WorkspaceSnapshot } from '@/lib/types'

export function DriverConsole({
  workspace,
  onRefresh,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
}) {
  const activeTrips = workspace.trips.filter(t => t.status === 'In progress')
  const [selectedTripId, setSelectedTripId] = useState(
    activeTrips[0]?.id || workspace.trips[0]?.id || '',
  )
  const [safelyParked, setSafelyParked] = useState(true)
  const [sending, setSending] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const trip = workspace.trips.find(t => t.id === selectedTripId) || activeTrips[0]
  const liveVehicle = workspace.liveVehicles.find(lv => lv.vehicle.id === trip?.vehicleId)
  const route = workspace.routes.find(r => r.id === trip?.routeId)
  const driver = workspace.staff.find(s => s.id === trip?.driverId)
  const campus = workspace.campuses.find(c => c.id === route?.destinationCampusId)

  const orderedStations = (trip?.orderedStationIdsSnapshot || [])
    .map(id => workspace.stations.find(s => s.id === id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))

  const nextStation = liveVehicle?.nextStation || campus
  const distToNext =
    liveVehicle?.latestLocation && nextStation
      ? haversineDistanceMeters(
          liveVehicle.latestLocation.latitude,
          liveVehicle.latestLocation.longitude,
          nextStation.latitude,
          nextStation.longitude,
        )
      : null

  async function sendNextRouteGps() {
    if (!trip) return
    setSending(true)
    setStatusMessage('')
    try {
      const res = await fetch('/api/v1/gps/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: trip.vehicleId,
          simulateStep: true,
          stepDelta: 2,
        }),
      })
      if (res.ok) {
        setStatusMessage('GPS location transmitted to Go Drop backend & pushed via live stream.')
        await onRefresh()
      }
    } finally {
      setSending(false)
    }
  }

  async function sendBrowserDeviceGps() {
    if (!trip || !navigator.geolocation) {
      setStatusMessage('Device geolocation is unavailable in this browser.')
      return
    }
    setSending(true)
    navigator.geolocation.getCurrentPosition(
      async pos => {
        try {
          await fetch('/api/v1/gps/locations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              vehicleId: trip.vehicleId,
              tripId: trip.id,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              speedKmh: Math.round((pos.coords.speed || 0) * 3.6),
              heading: Math.round(pos.coords.heading || 0),
              accuracyMeters: Math.round(pos.coords.accuracy || 10),
              source: 'DRIVER_PHONE',
            }),
          })
          setStatusMessage('Real device GPS coordinates recorded.')
          await onRefresh()
        } finally {
          setSending(false)
        }
      },
      () => {
        setSending(false)
        setStatusMessage('Location permission denied or unavailable.')
      },
    )
  }

  async function triggerEmergency() {
    if (!trip || !safelyParked) return
    setSending(true)
    try {
      await fetch('/api/v1/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: trip.id,
          vehicleId: trip.vehicleId,
          title: `Driver emergency alert on ${liveVehicle?.vehicle.registrationNumber || trip.vehicleId}`,
          incidentType: 'Breakdown',
          severity: 'High',
          description: 'Reported from Driver Console while safely parked.',
          reportedBy: driver?.name || 'Driver',
          latitude: liveVehicle?.latestLocation?.latitude,
          longitude: liveVehicle?.latestLocation?.longitude,
        }),
      })
      setStatusMessage('Emergency alert sent to School Command Centre with last known coordinates.')
      await onRefresh()
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> DRIVER OPERATIONAL VIEW
          </div>
          <h1>Driver route &amp; GPS console</h1>
          <p>
            Safety-focused route view. Manual operational controls are locked unless the vehicle is marked safely parked.
          </p>
        </div>
        <div className="heading-button-group">
          <select
            aria-label="Select driver trip"
            className="outline-select"
            value={trip?.id || ''}
            onChange={e => setSelectedTripId(e.target.value)}
          >
            {workspace.trips
              .filter(t => t.status !== 'Completed')
              .map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
          </select>
          <button
            type="button"
            className={safelyParked ? 'primary-button' : 'outline-button'}
            onClick={() => setSafelyParked(v => !v)}
          >
            {safelyParked ? 'Safely parked (Controls unlocked)' : 'Driving (Controls locked)'}
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top"><span>Next stop</span><Navigation size={17} /></div>
          <div className="stat-value stat-value-sm">{nextStation?.name || 'Campus'}</div>
          <div className="stat-detail">
            {distToNext != null ? `${formatDistance(distToNext)} away` : '—'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Estimated arrival</span><Compass size={17} /></div>
          <div className="stat-value stat-value-sm">
            {liveVehicle?.etaSeconds != null ? formatDuration(liveVehicle.etaSeconds) : '—'}
          </div>
          <div className="stat-detail">Calculated via backend</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>GPS status</span><CheckCircle2 size={17} /></div>
          <div className="stat-value stat-value-sm">{liveVehicle?.freshness.status || 'UNKNOWN'}</div>
          <div className="stat-detail">{liveVehicle?.freshness.label}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Route alignment</span><ShieldAlert size={17} /></div>
          <div className="stat-value stat-value-sm">{trip?.deviationStatus || 'On route'}</div>
          <div className="stat-detail">{formatDistance(trip?.deviationDistanceMeters || 0)} offset</div>
        </div>
      </div>

      {statusMessage && <p className="map-feedback" role="status">{statusMessage}</p>}

      <div className="driver-layout">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">ASSIGNED ROUTE</div>
              <h2>{route?.name || 'Assigned Route'}</h2>
              <p>Vehicle {liveVehicle?.vehicle.registrationNumber} · Driver: {driver?.name}</p>
            </div>
            <div className="heading-button-group">
              <button
                type="button"
                className="primary-button"
                disabled={sending}
                onClick={() => void sendNextRouteGps()}
              >
                Advance route GPS
              </button>
              <button
                type="button"
                className="outline-button"
                disabled={sending || !safelyParked}
                onClick={() => void sendBrowserDeviceGps()}
              >
                Send real device GPS
              </button>
              <button
                type="button"
                className="danger-button"
                disabled={sending || !safelyParked}
                onClick={() => void triggerEmergency()}
              >
                <ShieldAlert size={15} /> Emergency alert
              </button>
            </div>
          </div>
          <div className="map-in-panel">
            <GoDropMap
              mode="driver"
              heightClass="tall-map"
              campuses={campus ? [campus] : []}
              stations={orderedStations}
              routes={route ? [route] : []}
              selectedRouteId={route?.id}
              liveVehicles={liveVehicle ? [liveVehicle] : []}
            />
          </div>
        </section>

        <section className="panel side-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">STATION PROGRESS</div>
              <h2>Stops ({orderedStations.length})</h2>
            </div>
          </div>
          <div className="side-panel-body">
            <ol className="driver-stop-list">
              {orderedStations.map((st, idx) => {
                const currentIdx = trip?.currentStationIndex ?? 0
                const state =
                  idx < currentIdx ? 'Completed' : idx === currentIdx ? 'Next / Current' : 'Upcoming'
                return (
                  <li key={st.id} className={state === 'Next / Current' ? 'is-next' : ''}>
                    <span className="stop-index">{idx + 1}</span>
                    <div>
                      <strong>{st.name}</strong>
                      <small>{state}</small>
                    </div>
                  </li>
                )
              })}
              {campus && (
                <li>
                  <span className="stop-index">★</span>
                  <div>
                    <strong>{campus.name}</strong>
                    <small>Final destination</small>
                  </div>
                </li>
              )}
            </ol>
          </div>
        </section>
      </div>
    </>
  )
}
