'use client'

import { useEffect, useState } from 'react'
import {
  BusFront,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDuration } from '@/lib/geo'
import type { WorkspaceSnapshot } from '@/lib/types'

export function ParentPortal({
  allParents,
}: {
  allParents: { id: string; name: string }[]
}) {
  const [parentId, setParentId] = useState(allParents[0]?.id || 'p1')
  const [scopedData, setScopedData] = useState<WorkspaceSnapshot | null>(null)
  const [selectedStudentId, setSelectedStudentId] = useState('')

  useEffect(() => {
    let active = true
    void fetch(`/api/v1/workspace?role=parent&parentId=${encodeURIComponent(parentId)}`, {
      cache: 'no-store',
    })
      .then(async r => {
        if (!r.ok) throw new Error('Failed to load parent workspace')
        return (await r.json()) as WorkspaceSnapshot
      })
      .then(json => {
        if (!active) return
        setScopedData(json)
        setSelectedStudentId(prev =>
          json.students.some(s => s.id === prev) ? prev : json.students[0]?.id || '',
        )
      })
      .catch(err => {
        console.warn('[GoDrop] Parent portal load error:', err)
      })
    return () => {
      active = false
    }
  }, [parentId])

  if (!scopedData) {
    return (
      <section className="panel detail-panel">
        <p>Loading parent journey feed…</p>
      </section>
    )
  }

  const student =
    scopedData.students.find(s => s.id === selectedStudentId) ||
    scopedData.students[0]
  const journey = scopedData.journeys.find(j => j.studentId === student?.id)
  const liveVehicle = scopedData.liveVehicles.find(
    lv => lv.vehicle.id === (journey?.currentVehicleId || student?.vehicleId),
  )
  const pickupStation = scopedData.stations.find(
    s => s.id === (journey?.pickupStationId || student?.pickupStationId),
  )
  const campus = scopedData.campuses.find(
    c => c.id === (journey?.destinationCampusId || student?.campusId),
  )
  const route = scopedData.routes.find(r => r.id === student?.routeId)

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PARENT TRACKING PORTAL · ROLE-SCOPED
          </div>
          <h1>Your child&apos;s journey</h1>
          <p>
            Displays only your authorised children, their assigned vehicle, pickup station, and verified journey milestones.
          </p>
        </div>
        <div className="heading-button-group">
          <select
            aria-label="Switch parent account"
            className="outline-select"
            value={parentId}
            onChange={e => setParentId(e.target.value)}
          >
            {allParents.map(p => (
              <option key={p.id} value={p.id}>Parent: {p.name}</option>
            ))}
          </select>
        </div>
      </div>

      {scopedData.students.length > 1 && (
        <div className="child-switcher" role="tablist" aria-label="Linked children">
          {scopedData.students.map(ch => {
            const chJourney = scopedData.journeys.find(j => j.studentId === ch.id)
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={student?.id === ch.id}
                className={`child-tab ${student?.id === ch.id ? 'active' : ''}`}
                onClick={() => setSelectedStudentId(ch.id)}
              >
                <strong>{ch.name}</strong>
                <span>{chJourney?.journeyStatus || 'Scheduled'}</span>
              </button>
            )
          })}
        </div>
      )}

      {student ? (
        <div className="parent-layout">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">ASSIGNED BUS &amp; ROUTE</div>
                <h2>
                  <BusFront size={17} /> {liveVehicle?.vehicle.registrationNumber || 'Vehicle assigned'} · {journey?.journeyStatus || 'Scheduled'}
                </h2>
                <p>{liveVehicle?.freshness.label || 'Awaiting GPS update'}</p>
              </div>
              {liveVehicle?.etaSeconds != null && (
                <span className="form-badge">
                  <Clock size={12} /> ETA {formatDuration(liveVehicle.etaSeconds)}
                </span>
              )}
            </div>
            <div className="map-in-panel">
              <GoDropMap
                mode="parent"
                heightClass="tall-map"
                campuses={campus ? [campus] : []}
                stations={pickupStation ? [pickupStation] : []}
                routes={route ? [route] : []}
                selectedRouteId={route?.id}
                liveVehicles={liveVehicle ? [liveVehicle] : []}
              />
            </div>
            <div className="parent-summary-bar">
              <div>
                <small>Pickup station</small>
                <strong><MapPin size={13} /> {pickupStation?.name || '—'}</strong>
              </div>
              <div>
                <small>Destination</small>
                <strong>{campus?.name || '—'}</strong>
              </div>
              <div>
                <small>Next stop</small>
                <strong>{liveVehicle?.nextStation?.name || campus?.name || '—'}</strong>
              </div>
              <div>
                <small>Authorised contacts</small>
                <strong>
                  <Phone size={13} /> {liveVehicle?.matron?.name || 'Matron'} ({liveVehicle?.matron?.phone || '—'})
                </strong>
              </div>
            </div>
          </section>

          <section className="panel side-panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">INDIVIDUAL STUDENT JOURNEY</div>
                <h2>{student.name}</h2>
                <p>{student.grade} · {student.admission}</p>
              </div>
              <ShieldCheck size={20} />
            </div>
            <div className="side-panel-body">
              <ul className="timeline-list">
                {(journey?.milestones || []).map((m, idx) => (
                  <li key={idx}>
                    <CheckCircle2 size={15} />
                    <div>
                      <strong>{m.status}</strong>
                      <small>
                        {m.actor} · {new Date(m.timestamp).toLocaleTimeString()}
                      </small>
                      {m.note && <p className="timeline-note">{m.note}</p>}
                    </div>
                  </li>
                ))}
              </ul>

              {journey && journey.transfers.length > 0 && (
                <div className="transfer-history-box">
                  <strong>Vehicle transfer recorded</strong>
                  {journey.transfers.map(tr => (
                    <p key={tr.id}>
                      Transferred to replacement vehicle ({tr.reason}) by {tr.authorisedBy}.
                    </p>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="panel list-empty">
          <h3>No linked students</h3>
          <p>Select a parent with linked students to preview the parent tracking experience.</p>
        </section>
      )}
    </>
  )
}
