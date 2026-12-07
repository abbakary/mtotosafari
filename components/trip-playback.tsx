'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import type {
  AttendanceEvent,
  GeofenceEvent,
  SafetyIncident,
  SchoolCampus,
  Station,
  TransportRoute,
  Trip,
  VehicleLocationEvent,
  WorkspaceSnapshot,
} from '@/lib/types'

interface JourneyHistoryPayload {
  trip: Trip
  route?: TransportRoute
  campus?: SchoolCampus
  stations: Station[]
  locations: VehicleLocationEvent[]
  geofenceEvents: GeofenceEvent[]
  attendanceEvents: AttendanceEvent[]
  incidents: SafetyIncident[]
}

export function TripPlayback({ workspace }: { workspace: WorkspaceSnapshot }) {
  const defaultTrip =
    workspace.trips.find(t => t.status === 'Completed') || workspace.trips[0]
  const [selectedTripId, setSelectedTripId] = useState(defaultTrip?.id || '')
  const [history, setHistory] = useState<JourneyHistoryPayload | null>(null)
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<1 | 2 | 4>(1)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!selectedTripId) return
    let active = true
    setLoading(true)
    setPlaying(false)
    setCursor(0)
    void fetch(`/api/v1/trips/${encodeURIComponent(selectedTripId)}/journey-history`, {
      cache: 'no-store',
    })
      .then(async r => {
        if (!r.ok) return null
        return (await r.json()) as JourneyHistoryPayload
      })
      .then(json => {
        if (active && json?.trip) {
          setHistory(json)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedTripId])

  const maxIdx = Math.max(0, (history?.locations.length || 1) - 1)

  useEffect(() => {
    if (!playing || !history?.locations.length) return
    const timer = setInterval(() => {
      setCursor(prev => {
        if (prev >= maxIdx) {
          setPlaying(false)
          return prev
        }
        return prev + 1
      })
    }, 900 / speed)
    return () => clearInterval(timer)
  }, [playing, speed, maxIdx, history?.locations.length])

  const currentPing = history?.locations[cursor] || null
  const traceCoords: [number, number][] = useMemo(() => {
    if (!history?.locations.length) return []
    return history.locations
      .slice(0, cursor + 1)
      .map(l => [l.longitude, l.latitude])
  }, [history?.locations, cursor])

  const timelineEvents = useMemo(() => {
    if (!history) return []
    const items = [
      ...history.geofenceEvents.map(g => ({
        time: g.occurredAt,
        kind: 'Geofence',
        text: `${g.eventType} ${g.targetName}`,
      })),
      ...history.attendanceEvents.map(a => {
        const st = workspace.students.find(s => s.id === a.studentId)
        return {
          time: a.recordedAt,
          kind: 'Attendance',
          text: `${st?.name || a.studentId}: ${a.eventType} confirmed by ${a.recordedBy}`,
        }
      }),
      ...history.incidents.map(i => ({
        time: i.reportedAt,
        kind: 'Incident',
        text: `${i.severity} ${i.incidentType}: ${i.title}`,
      })),
    ]
    return items.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  }, [history, workspace.students])

  const vehicle = workspace.vehicles.find(v => v.id === history?.trip.vehicleId)

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> HISTORICAL ROUTE &amp; JOURNEY PLAYBACK
          </div>
          <h1>Trip playback &amp; audit trail</h1>
          <p>
            Replay stored GPS records alongside original route snapshots, geofence arrivals, attendance confirmations, and incidents.
          </p>
        </div>
        <div className="heading-button-group">
          <select
            aria-label="Select historical or active trip"
            className="outline-select"
            value={selectedTripId}
            onChange={e => setSelectedTripId(e.target.value)}
          >
            {workspace.trips.map(t => (
              <option key={t.id} value={t.id}>
                {t.date} · {t.name} ({t.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="playback-layout">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">STORED GPS TRACE · ROUTE SNAPSHOT v{history?.trip?.routeVersionNumber || 1}</div>
              <h2>{history?.trip?.name || 'Select a trip'}</h2>
              <p>
                {vehicle?.registrationNumber} · {history?.locations?.length || 0} stored GPS points
              </p>
            </div>
            <span className="form-badge">{history?.trip?.status || '—'}</span>
          </div>

          <div className="map-in-panel">
            <GoDropMap
              mode="playback"
              heightClass="tall-map"
              campuses={history?.campus ? [history.campus] : []}
              stations={history?.stations || []}
              previewGeometry={history?.trip.routeGeometrySnapshot || null}
              playbackTrace={traceCoords}
              playbackPosition={
                currentPing
                  ? {
                      latitude: currentPing.latitude,
                      longitude: currentPing.longitude,
                      heading: currentPing.heading,
                      label: vehicle?.registrationNumber || 'Vehicle',
                    }
                  : null
              }
              incidents={history?.incidents || []}
            />
          </div>

          <div className="playback-controls">
            <div className="heading-button-group">
              <button
                type="button"
                className="outline-button"
                disabled={cursor <= 0 || loading}
                onClick={() => setCursor(c => Math.max(0, c - 1))}
              >
                <SkipBack size={15} /> Prev
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={!history?.locations.length || loading}
                onClick={() => setPlaying(p => !p)}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="outline-button"
                disabled={loading}
                onClick={() => {
                  setPlaying(false)
                  setCursor(0)
                }}
              >
                <Square size={14} /> Stop
              </button>
              <button
                type="button"
                className="outline-button"
                disabled={cursor >= maxIdx || loading}
                onClick={() => setCursor(c => Math.min(maxIdx, c + 1))}
              >
                Next <SkipForward size={15} />
              </button>
            </div>

            <div className="playback-slider-wrap">
              <input
                type="range"
                aria-label="Trip playback timeline"
                min={0}
                max={maxIdx}
                value={cursor}
                onChange={e => {
                  setPlaying(false)
                  setCursor(Number(e.target.value))
                }}
              />
              <span>
                Point {history?.locations.length ? cursor + 1 : 0}/{history?.locations.length || 0}
                {currentPing
                  ? ` · ${new Date(currentPing.deviceTimestamp).toLocaleTimeString()} · ${currentPing.speedKmh} km/h`
                  : ''}
              </span>
            </div>

            <div className="map-style-group">
              {([1, 2, 4] as const).map(s => (
                <button
                  key={s}
                  type="button"
                  className={speed === s ? 'active' : ''}
                  onClick={() => setSpeed(s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel side-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">RECORDED TRIP TIMELINE</div>
              <h2>Events &amp; Confirmations</h2>
            </div>
          </div>
          <div className="side-panel-body">
            <ul className="timeline-list">
              {timelineEvents.map((ev, i) => (
                <li key={i}>
                  <span className="form-badge">{ev.kind}</span>
                  <div>
                    <strong>{ev.text}</strong>
                    <small>{new Date(ev.time).toLocaleString()}</small>
                  </div>
                </li>
              ))}
              {!timelineEvents.length && (
                <li className="muted-caption">No recorded events for this trip yet.</li>
              )}
            </ul>
          </div>
        </section>
      </div>
    </>
  )
}
