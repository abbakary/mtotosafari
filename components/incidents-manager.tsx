'use client'

import { useState } from 'react'
import { ArrowRightLeft, Plus, ShieldAlert } from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import type { SafetyIncident, WorkspaceSnapshot } from '@/lib/types'

export function IncidentsManager({
  workspace,
  onRefresh,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
}) {
  const [showReportForm, setShowReportForm] = useState(false)
  const [title, setTitle] = useState('')
  const [incidentType, setIncidentType] =
    useState<SafetyIncident['incidentType']>('Breakdown')
  const [severity, setSeverity] = useState<SafetyIncident['severity']>('High')
  const [tripId, setTripId] = useState(workspace.trips[0]?.id || '')
  const [vehicleId, setVehicleId] = useState(workspace.vehicles[0]?.id || '')
  const [description, setDescription] = useState('')

  const [transferIncident, setTransferIncident] = useState<SafetyIncident | null>(null)
  const [replacementVehicleId, setReplacementVehicleId] = useState(
    workspace.vehicles.find(v => v.id === 'v3')?.id || '',
  )
  const [transferReason, setTransferReason] = useState('Mechanical breakdown transfer')
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)

  async function submitIncident(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !vehicleId) return
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/incidents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          incidentType,
          severity,
          tripId,
          vehicleId,
          description,
          reportedBy: 'Transport Officer',
        }),
      })
      if (res.ok) {
        setTitle('')
        setDescription('')
        setShowReportForm(false)
        setFeedback('Incident recorded with last known coordinates; management & affected parents notified.')
        await onRefresh()
      }
    } finally {
      setBusy(false)
    }
  }

  async function executeTransfer(e: React.FormEvent) {
    e.preventDefault()
    if (!transferIncident || !replacementVehicleId) return
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/incidents/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          incidentId: transferIncident.id,
          originalVehicleId: transferIncident.vehicleId,
          replacementVehicleId,
          tripId: transferIncident.tripId,
          authorisedBy: 'Transport Officer',
          reason: transferReason,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Transfer failed.')
      setTransferIncident(null)
      setFeedback(
        `Emergency transfer complete: ${json.transferredCount} student journeys moved to replacement bus while preserving original journey IDs.`,
      )
      await onRefresh()
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Transfer failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> EMERGENCY &amp; INCIDENT MANAGEMENT
          </div>
          <h1>Safety incidents &amp; vehicle transfers</h1>
          <p>
            Capture last known vehicle coordinates, inspect affected student manifests, and transfer journeys to a replacement bus without losing journey history.
          </p>
        </div>
        <div className="heading-button-group">
          <button
            type="button"
            className="primary-button"
            onClick={() => setShowReportForm(v => !v)}
          >
            <Plus size={16} /> {showReportForm ? 'Close form' : 'Report incident'}
          </button>
        </div>
      </div>

      {feedback && <p className="map-feedback" role="status">{feedback}</p>}

      {showReportForm && (
        <form className="panel form-section" onSubmit={submitIncident}>
          <div className="form-section-title">
            <div>
              <h2>Report emergency or delay</h2>
              <p>Automatically attaches the vehicle&apos;s last known GPS coordinates and timestamp.</p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              <span>Incident title <span className="required">*</span></span>
              <input
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g. Engine warning near Mwenge"
              />
            </label>
            <label>
              Incident type
              <select
                value={incidentType}
                onChange={e =>
                  setIncidentType(e.target.value as SafetyIncident['incidentType'])
                }
              >
                <option value="Breakdown">Breakdown</option>
                <option value="Road accident">Road accident</option>
                <option value="Fuel shortage">Fuel shortage</option>
                <option value="Medical">Student medical emergency</option>
                <option value="Unexpected stop">Unexpected stop</option>
                <option value="Route deviation">Route deviation</option>
                <option value="Lost communication">Lost communication</option>
                <option value="Delay">Delay</option>
              </select>
            </label>
            <label>
              Severity
              <select
                value={severity}
                onChange={e => setSeverity(e.target.value as SafetyIncident['severity'])}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
            <label>
              Affected vehicle
              <select value={vehicleId} onChange={e => setVehicleId(e.target.value)}>
                {workspace.vehicles.map(v => (
                  <option key={v.id} value={v.id}>{v.registrationNumber} ({v.vehicleName})</option>
                ))}
              </select>
            </label>
            <label>
              Trip
              <select value={tripId} onChange={e => setTripId(e.target.value)}>
                {workspace.trips.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label>
              Description
              <input
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Details for transport officers and parents"
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="primary-button" disabled={busy}>
              Submit incident
            </button>
          </div>
        </form>
      )}

      {transferIncident && (
        <form className="panel form-section" onSubmit={executeTransfer}>
          <div className="form-section-title">
            <div>
              <h2>Emergency vehicle transfer — {transferIncident.title}</h2>
              <p>
                Replacement vehicle capacity is verified automatically against affected students. Both vehicle segments stay in each student&apos;s journey history.
              </p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              Replacement vehicle
              <select
                value={replacementVehicleId}
                onChange={e => setReplacementVehicleId(e.target.value)}
              >
                {workspace.vehicles
                  .filter(v => v.id !== transferIncident.vehicleId)
                  .map(v => (
                    <option key={v.id} value={v.id}>
                      {v.registrationNumber} — {v.vehicleName} ({v.seatingCapacity} seats)
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Transfer reason
              <input
                required
                value={transferReason}
                onChange={e => setTransferReason(e.target.value)}
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="outline-button"
              onClick={() => setTransferIncident(null)}
            >
              Cancel
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              <ArrowRightLeft size={15} /> Confirm student transfer
            </button>
          </div>
        </form>
      )}

      <div className="command-layout">
        <section className="panel list-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">INCIDENT REGISTRY</div>
              <h2>Reported Incidents ({workspace.incidents.length})</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Incident</th>
                  <th>Severity</th>
                  <th>Vehicle / Manifest</th>
                  <th>Last known GPS</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {workspace.incidents.map(inc => {
                  const veh = workspace.vehicles.find(v => v.id === inc.vehicleId)
                  const affected = workspace.journeys.filter(
                    j => j.tripId === inc.tripId && j.currentVehicleId === inc.vehicleId,
                  ).length
                  return (
                    <tr key={inc.id}>
                      <td>
                        <strong>{inc.title}</strong>
                        <small>{inc.incidentType} · {inc.status}</small>
                      </td>
                      <td><span className="form-badge">{inc.severity}</span></td>
                      <td>
                        {veh?.registrationNumber || inc.vehicleId}
                        <small>{affected} students on manifest</small>
                      </td>
                      <td>
                        {inc.latitude && inc.longitude
                          ? `${inc.latitude.toFixed(4)}, ${inc.longitude.toFixed(4)}`
                          : 'Unavailable'}
                        <small>
                          {inc.locationTimestamp
                            ? new Date(inc.locationTimestamp).toLocaleTimeString()
                            : 'No GPS'}
                        </small>
                      </td>
                      <td>
                        {inc.status !== 'Resolved' && inc.tripId && (
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => setTransferIncident(inc)}
                          >
                            <ShieldAlert size={14} /> Transfer bus
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">EMERGENCY LOCATION MAP</div>
              <h2>Incident &amp; Fleet Positions</h2>
            </div>
          </div>
          <div className="map-in-panel">
            <GoDropMap
              compact
              campuses={workspace.campuses}
              stations={workspace.stations}
              routes={workspace.routes}
              liveVehicles={workspace.liveVehicles}
              incidents={workspace.incidents}
            />
          </div>
        </section>
      </div>
    </>
  )
}
