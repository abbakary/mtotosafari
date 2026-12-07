'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  MapPin,
  RefreshCw,
  UserCheck,
  Wifi,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import type { AttendanceEventType, WorkspaceSnapshot } from '@/lib/types'

interface PendingOfflineEvent {
  clientEventId: string
  studentJourneyId: string
  studentName: string
  eventType: AttendanceEventType
  stationId: string
  recordedBy: string
  recordedRole: string
  recordedAt: string
  note?: string
}

const OFFLINE_QUEUE_KEY = 'godrop_matron_offline_queue_v1'

export function MatronConsole({
  workspace,
  offlineMode,
  onToggleOffline,
  onRefresh,
}: {
  workspace: WorkspaceSnapshot
  offlineMode: boolean
  onToggleOffline: (next: boolean) => void
  onRefresh: () => Promise<void>
}) {
  const activeTrips = workspace.trips.filter(t => t.status === 'In progress')
  const [selectedTripId, setSelectedTripId] = useState(
    activeTrips[0]?.id || workspace.trips[0]?.id || '',
  )
  const [stationFilterMode, setStationFilterMode] = useState<'auto' | 'all'>('auto')
  const [pendingQueue, setPendingQueue] = useState<PendingOfflineEvent[]>([])
  const [syncMessage, setSyncMessage] = useState('')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY)
      if (raw) setPendingQueue(JSON.parse(raw))
    } catch {
      // Ignore storage read errors
    }
  }, [])

  function persistQueue(next: PendingOfflineEvent[]) {
    setPendingQueue(next)
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next))
    } catch {
      // Ignore storage write errors
    }
  }

  const trip = workspace.trips.find(t => t.id === selectedTripId) || activeTrips[0]
  const liveVehicle = workspace.liveVehicles.find(lv => lv.vehicle.id === trip?.vehicleId)
  const route = workspace.routes.find(r => r.id === trip?.routeId)
  const matron = workspace.staff.find(s => s.id === trip?.matronId)

  // Determine current geofence station or campus from backend geofence membership
  const insideStationId = useMemo(() => {
    if (!liveVehicle) return ''
    for (const gfId of liveVehicle.insideGeofenceIds) {
      const gf = workspace.geofences.find(g => g.id === gfId && g.targetType === 'STATION')
      if (gf) return gf.targetId
    }
    return ''
  }, [liveVehicle, workspace.geofences])

  const insideCampusId = useMemo(() => {
    if (!liveVehicle) return ''
    for (const gfId of liveVehicle.insideGeofenceIds) {
      const gf = workspace.geofences.find(g => g.id === gfId && g.targetType === 'CAMPUS')
      if (gf) return gf.targetId
    }
    return ''
  }, [liveVehicle, workspace.geofences])

  const currentStation =
    workspace.stations.find(s => s.id === insideStationId) ||
    liveVehicle?.nextStation

  const tripJourneys = useMemo(
    () => workspace.journeys.filter(j => j.tripId === trip?.id),
    [workspace.journeys, trip?.id],
  )

  const filteredJourneys = useMemo(() => {
    if (stationFilterMode === 'all') return tripJourneys
    if (insideCampusId) {
      // At school: show all students still on board or awaiting handover first
      return tripJourneys.filter(j =>
        ['Student boarded', 'In transit', 'School geofence reached', 'Student disembarked'].includes(
          j.journeyStatus,
        ),
      )
    }
    if (insideStationId) {
      return tripJourneys.filter(j => j.pickupStationId === insideStationId)
    }
    return tripJourneys
  }, [tripJourneys, stationFilterMode, insideStationId, insideCampusId])

  const counts = useMemo(() => {
    const boarded = tripJourneys.filter(j =>
      ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
    ).length
    const waiting = tripJourneys.filter(j =>
      ['Pickup scheduled', 'Bus approaching'].includes(j.journeyStatus),
    ).length
    const absent = tripJourneys.filter(j => j.journeyStatus === 'Absent').length
    const handedOver = tripJourneys.filter(j =>
      ['Student disembarked', 'School handover confirmed', 'Journey completed'].includes(
        j.journeyStatus,
      ),
    ).length
    return { expected: tripJourneys.length, boarded, waiting, absent, handedOver }
  }, [tripJourneys])

  async function submitAttendance(
    studentJourneyId: string,
    studentName: string,
    eventType: AttendanceEventType,
    stationId: string,
  ) {
    const clientEventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    const payload: PendingOfflineEvent = {
      clientEventId,
      studentJourneyId,
      studentName,
      eventType,
      stationId,
      recordedBy: matron?.name || 'Amina K.',
      recordedRole: matron?.role || 'Matron',
      recordedAt: new Date().toISOString(),
    }

    if (offlineMode) {
      persistQueue([...pendingQueue, payload])
      setSyncMessage(`Saved offline: ${studentName} (${eventType}). Will sync when online.`)
      return
    }

    setBusyId(studentJourneyId)
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          latitude: liveVehicle?.latestLocation?.latitude,
          longitude: liveVehicle?.latestLocation?.longitude,
          verificationMethod: 'MATRON_CONFIRMED',
        }),
      })
      if (res.ok) {
        setSyncMessage(`Confirmed ${eventType.toLowerCase().replace('_', ' ')} for ${studentName}.`)
        await onRefresh()
      }
    } finally {
      setBusyId('')
    }
  }

  async function syncOfflineQueue() {
    if (!pendingQueue.length || offlineMode) return
    setBusyId('sync')
    try {
      const res = await fetch('/api/v1/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          events: pendingQueue.map(item => ({
            ...item,
            verificationMethod: 'OFFLINE_SYNCED',
          })),
        }),
      })
      if (res.ok) {
        const json = await res.json()
        persistQueue([])
        setSyncMessage(`Synchronised ${json.processed} offline attendance events without duplicates.`)
        await onRefresh()
      }
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> MATRON / PATRON OPERATIONS
          </div>
          <h1>Location-aware attendance</h1>
          <p>
            Automatically filters expected students when the vehicle enters a station geofence. Geofences assist arrival detection — matrons always confirm actual boarding &amp; handover.
          </p>
        </div>
        <div className="heading-button-group">
          <select
            aria-label="Select assigned trip"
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
            className={offlineMode ? 'primary-button' : 'outline-button'}
            onClick={() => onToggleOffline(!offlineMode)}
          >
            {offlineMode ? <CloudOff size={15} /> : <Wifi size={15} />}
            {offlineMode ? 'Offline mode active' : 'Simulate offline'}
          </button>
          {pendingQueue.length > 0 && (
            <button
              type="button"
              className="primary-button"
              disabled={offlineMode || busyId === 'sync'}
              onClick={() => void syncOfflineQueue()}
            >
              <RefreshCw size={15} /> Sync {pendingQueue.length} queued
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top"><span>Expected on trip</span><UserCheck size={17} /></div>
          <div className="stat-value">{counts.expected}</div>
          <div className="stat-detail">Trip manifest total</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Currently on board</span><CheckCircle2 size={17} /></div>
          <div className="stat-value">{counts.boarded}</div>
          <div className="stat-detail">Requires disembark check</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Waiting / Approaching</span><MapPin size={17} /></div>
          <div className="stat-value">{counts.waiting}</div>
          <div className="stat-detail">Absent: {counts.absent}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Disembarked / Handed over</span><CheckCircle2 size={17} /></div>
          <div className="stat-value">{counts.handedOver}</div>
          <div className="stat-detail">Verified by matron</div>
        </div>
      </div>

      {insideCampusId && counts.boarded > 0 && (
        <div className="setup-notice alert-notice">
          <AlertTriangle size={18} />
          <div>
            <strong>Bus is inside school campus geofence — {counts.boarded} students still on board!</strong>
            <p>Confirm disembarking and school handover individually for each child below.</p>
          </div>
        </div>
      )}

      {syncMessage && (
        <p className="map-feedback" role="status">{syncMessage}</p>
      )}

      <div className="matron-layout">
        <section className="panel list-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">
                {insideCampusId
                  ? 'AT SCHOOL CAMPUS GEOFENCE'
                  : insideStationId
                    ? `GEOFENCE MATCH · ${currentStation?.name?.toUpperCase()}`
                    : 'ALL TRIP STUDENTS'}
              </div>
              <h2>
                {stationFilterMode === 'auto' && insideStationId
                  ? `Students expected at ${currentStation?.name}`
                  : stationFilterMode === 'auto' && insideCampusId
                    ? 'Students on board awaiting school handover'
                    : 'Full trip manifest'}
              </h2>
              <p>
                Vehicle {liveVehicle?.vehicle.registrationNumber} · Matron: {matron?.name || 'Assigned matron'}
              </p>
            </div>
            <div className="map-style-group">
              <button
                type="button"
                className={stationFilterMode === 'auto' ? 'active' : ''}
                onClick={() => setStationFilterMode('auto')}
              >
                Location-aware ({filteredJourneys.length})
              </button>
              <button
                type="button"
                className={stationFilterMode === 'all' ? 'active' : ''}
                onClick={() => setStationFilterMode('all')}
              >
                All ({tripJourneys.length})
              </button>
            </div>
          </div>

          <div className="matron-student-cards">
            {filteredJourneys.map(j => {
              const student = workspace.students.find(s => s.id === j.studentId)
              const station = workspace.stations.find(s => s.id === j.pickupStationId)
              const pendingForStudent = pendingQueue.filter(q => q.studentJourneyId === j.id)
              return (
                <div className="matron-student-card" key={j.id}>
                  <div className="matron-student-head">
                    <div>
                      <strong>{student?.name || j.studentId}</strong>
                      <small>
                        {student?.admission} · {student?.grade} · Station: {station?.name || '—'}
                      </small>
                    </div>
                    <span className="form-badge">{j.journeyStatus}</span>
                  </div>
                  {student?.notes && (
                    <p className="matron-note">Safety note: {student.notes}</p>
                  )}
                  {pendingForStudent.length > 0 && (
                    <p className="matron-offline-tag">
                      Queued offline: {pendingForStudent.map(p => p.eventType).join(', ')}
                    </p>
                  )}
                  <div className="matron-actions">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'BOARDING', j.pickupStationId)
                      }
                    >
                      Confirm Boarding
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'ABSENCE', j.pickupStationId)
                      }
                    >
                      Absent
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'DISEMBARKING', j.pickupStationId)
                      }
                    >
                      Disembarked
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'HANDOVER', j.pickupStationId)
                      }
                    >
                      Handover
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'WRONG_STATION', j.pickupStationId)
                      }
                    >
                      Wrong Station
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      disabled={busyId === j.id}
                      onClick={() =>
                        void submitAttendance(j.id, student?.name || '', 'WRONG_BUS', j.pickupStationId)
                      }
                    >
                      Wrong Bus
                    </button>
                  </div>
                </div>
              )
            })}
            {!filteredJourneys.length && (
              <div className="list-empty">
                <h3>No students match this station filter</h3>
                <p>Switch to “All” to inspect the full trip manifest or advance the bus to the next station.</p>
              </div>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">ASSIGNED VEHICLE &amp; ROUTE</div>
              <h2>{liveVehicle?.vehicle.registrationNumber || 'Vehicle Map'}</h2>
              <p>{liveVehicle?.freshness.label}</p>
            </div>
          </div>
          <div className="map-in-panel">
            <GoDropMap
              mode="matron"
              campuses={workspace.campuses}
              stations={workspace.stations.filter(s =>
                trip?.orderedStationIdsSnapshot.includes(s.id),
              )}
              routes={route ? [route] : []}
              selectedRouteId={route?.id}
              geofences={workspace.geofences}
              liveVehicles={liveVehicle ? [liveVehicle] : []}
            />
          </div>
        </section>
      </div>
    </>
  )
}
