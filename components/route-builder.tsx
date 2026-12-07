'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  History,
  Plus,
  Route as RouteIcon,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDistance, formatDuration } from '@/lib/geo'
import type { GeoLineString, RouteDirection, TransportRoute, WorkspaceSnapshot } from '@/lib/types'

export function RouteBuilder({
  workspace,
  onSaved,
}: {
  workspace: WorkspaceSnapshot
  onSaved: () => Promise<void>
}) {
  const [editingRouteId, setEditingRouteId] = useState<string>('')
  const [name, setName] = useState('')
  const [campusId, setCampusId] = useState(workspace.campuses[0]?.id || '')
  const [direction, setDirection] = useState<RouteDirection>('MORNING')
  const [capacityRequirement, setCapacityRequirement] = useState('35')
  const [orderedStationIds, setOrderedStationIds] = useState<string[]>(
    workspace.stations.slice(0, 3).map(s => s.id),
  )
  const [stationToAdd, setStationToAdd] = useState('')

  const [previewGeometry, setPreviewGeometry] = useState<GeoLineString | null>(null)
  const [previewDistance, setPreviewDistance] = useState<number>(0)
  const [previewDuration, setPreviewDuration] = useState<number>(0)
  const [previewSource, setPreviewSource] = useState<string>('')

  const [optimisedProposal, setOptimisedProposal] = useState<{
    proposedStationIds: string[]
    proposedGeometry: GeoLineString
    proposedDistanceMeters: number
    proposedDurationSeconds: number
    distanceSavedMeters: number
    source: string
  } | null>(null)

  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [showBuilder, setShowBuilder] = useState(false)

  const availableStations = useMemo(
    () => workspace.stations.filter(s => !orderedStationIds.includes(s.id)),
    [workspace.stations, orderedStationIds],
  )

  function openNewBuilder() {
    setEditingRouteId('')
    setName('')
    setCampusId(workspace.campuses[0]?.id || '')
    setDirection('MORNING')
    setCapacityRequirement('35')
    setOrderedStationIds(workspace.stations.slice(0, 2).map(s => s.id))
    setPreviewGeometry(null)
    setPreviewDistance(0)
    setPreviewDuration(0)
    setOptimisedProposal(null)
    setFeedback('')
    setShowBuilder(true)
  }

  function openEditBuilder(route: TransportRoute) {
    setEditingRouteId(route.id)
    setName(route.name)
    setCampusId(route.campusId)
    setDirection(route.direction)
    setCapacityRequirement(String(route.capacityRequirement))
    setOrderedStationIds([...route.orderedStationIds])
    setPreviewGeometry(route.geometry)
    setPreviewDistance(route.estimatedDistanceMeters)
    setPreviewDuration(route.estimatedDurationSeconds)
    setPreviewSource('Saved route geometry')
    setOptimisedProposal(null)
    setFeedback('')
    setShowBuilder(true)
  }

  function moveStation(index: number, delta: -1 | 1) {
    const next = [...orderedStationIds]
    const target = index + delta
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setOrderedStationIds(next)
    setOptimisedProposal(null)
  }

  function removeStation(id: string) {
    setOrderedStationIds(prev => prev.filter(s => s !== id))
    setOptimisedProposal(null)
  }

  function addStation() {
    if (!stationToAdd || orderedStationIds.includes(stationToAdd)) return
    setOrderedStationIds(prev => [...prev, stationToAdd])
    setStationToAdd('')
    setOptimisedProposal(null)
  }

  async function requestDirectionsPreview() {
    if (!orderedStationIds.length || !campusId) {
      setFeedback('Select a school campus and at least one station before previewing.')
      return
    }
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/routes/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedStationIds, campusId, direction }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Preview failed.')
      setPreviewGeometry(json.geometry)
      setPreviewDistance(json.estimatedDistanceMeters)
      setPreviewDuration(json.estimatedDurationSeconds)
      setPreviewSource(json.source)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Preview error.')
    } finally {
      setBusy(false)
    }
  }

  async function requestOptimisation() {
    if (orderedStationIds.length < 2 || !campusId) {
      setFeedback('Add at least 2 stations to compare an optimised stop sequence.')
      return
    }
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/routes/optimise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedStationIds, campusId, direction }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Optimisation failed.')
      setOptimisedProposal(json)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Optimisation error.')
    } finally {
      setBusy(false)
    }
  }

  function approveOptimisedOrder() {
    if (!optimisedProposal) return
    setOrderedStationIds(optimisedProposal.proposedStationIds)
    setPreviewGeometry(optimisedProposal.proposedGeometry)
    setPreviewDistance(optimisedProposal.proposedDistanceMeters)
    setPreviewDuration(optimisedProposal.proposedDurationSeconds)
    setPreviewSource(`${optimisedProposal.source} (approved by manager)`)
    setOptimisedProposal(null)
    setFeedback('Optimised station order applied. Save route to commit a new version.')
  }

  async function saveRoute(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || !orderedStationIds.length) {
      setFeedback('Enter a route name and at least one station.')
      return
    }
    setBusy(true)
    setFeedback('')
    try {
      const res = await fetch('/api/v1/routes', {
        method: editingRouteId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingRouteId || undefined,
          name: name.trim(),
          campusId,
          direction,
          orderedStationIds,
          geometry: previewGeometry || undefined,
          estimatedDistanceMeters: previewDistance || undefined,
          estimatedDurationSeconds: previewDuration || undefined,
          capacityRequirement: Number(capacityRequirement) || 35,
          status: 'Active',
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not save route.')
      await onSaved()
      setShowBuilder(false)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save route.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> INTELLIGENT ROUTE MANAGEMENT
          </div>
          <h1>Routes &amp; version snapshots</h1>
          <p>
            Build routes from the central station registry using Mapbox Directions, review optimisation proposals, and preserve historical route versions.
          </p>
        </div>
        <div className="heading-button-group">
          {!showBuilder ? (
            <button type="button" className="primary-button" onClick={openNewBuilder}>
              <Plus size={16} /> Create route
            </button>
          ) : (
            <button type="button" className="outline-button" onClick={() => setShowBuilder(false)}>
              Back to routes list
            </button>
          )}
        </div>
      </div>

      {showBuilder ? (
        <div className="route-builder-layout">
          <form className="panel route-builder-form" onSubmit={saveRoute}>
            <div className="panel-heading">
              <div>
                <div className="section-kicker">
                  {editingRouteId ? 'EDIT ROUTE (CREATES NEW VERSION)' : 'NEW ROUTE'}
                </div>
                <h2>{editingRouteId ? `Editing ${name}` : 'Visual route planner'}</h2>
              </div>
            </div>
            <div className="route-form-body">
              <div className="form-grid">
                <label>
                  <span>Route name <span className="required">*</span></span>
                  <input
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Tegeta — Mikocheni Express"
                  />
                </label>
                <label>
                  <span>School / campus <span className="required">*</span></span>
                  <select value={campusId} onChange={e => setCampusId(e.target.value)}>
                    {workspace.campuses.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Direction
                  <select
                    value={direction}
                    onChange={e => setDirection(e.target.value as RouteDirection)}
                  >
                    <option value="MORNING">MORNING (Stations → School)</option>
                    <option value="AFTERNOON">AFTERNOON (School → Stations)</option>
                  </select>
                </label>
                <label>
                  Required seating capacity
                  <input
                    type="number"
                    min="5"
                    max="80"
                    value={capacityRequirement}
                    onChange={e => setCapacityRequirement(e.target.value)}
                  />
                </label>
              </div>

              <div className="route-stops-box">
                <div className="route-stops-head">
                  <strong>Ordered stations ({orderedStationIds.length})</strong>
                  <div className="inline-create">
                    <select
                      aria-label="Add station from central database"
                      value={stationToAdd}
                      onChange={e => setStationToAdd(e.target.value)}
                    >
                      <option value="">Add registered station…</option>
                      {availableStations.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={addStation}
                      disabled={!stationToAdd}
                    >
                      Add stop
                    </button>
                  </div>
                </div>

                <ol className="ordered-station-list">
                  {orderedStationIds.map((sid, idx) => {
                    const st = workspace.stations.find(s => s.id === sid)
                    return (
                      <li key={sid}>
                        <span className="stop-index">{idx + 1}</span>
                        <div className="stop-info">
                          <strong>{st?.name || sid}</strong>
                          <small>{st?.code} · {st?.address}</small>
                        </div>
                        <div className="stop-actions">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Move station up"
                            disabled={idx === 0}
                            onClick={() => moveStation(idx, -1)}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Move station down"
                            disabled={idx === orderedStationIds.length - 1}
                            onClick={() => moveStation(idx, 1)}
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            aria-label="Remove station"
                            onClick={() => removeStation(sid)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>

              <div className="route-action-bar">
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy}
                  onClick={() => void requestDirectionsPreview()}
                >
                  <RouteIcon size={15} /> Preview Mapbox Directions
                </button>
                <button
                  type="button"
                  className="outline-button"
                  disabled={busy}
                  onClick={() => void requestOptimisation()}
                >
                  <Sparkles size={15} /> Suggest optimised order
                </button>
                <button type="submit" className="primary-button" disabled={busy}>
                  <Check size={15} /> {editingRouteId ? 'Save revised version' : 'Save approved route'}
                </button>
              </div>

              {previewDistance > 0 && (
                <div className="route-metrics-strip">
                  <div><small>Estimated distance</small><strong>{formatDistance(previewDistance)}</strong></div>
                  <div><small>Estimated duration</small><strong>{formatDuration(previewDuration)}</strong></div>
                  <div><small>Geometry source</small><strong>{previewSource || 'Cached'}</strong></div>
                </div>
              )}

              {optimisedProposal && (
                <div className="optimisation-proposal">
                  <div>
                    <strong>Optimisation proposal (requires manager approval)</strong>
                    <p>
                      Suggested order covers {formatDistance(optimisedProposal.proposedDistanceMeters)} (
                      {formatDuration(optimisedProposal.proposedDurationSeconds)}) — saves{' '}
                      {formatDistance(optimisedProposal.distanceSavedMeters)} compared to current order.
                    </p>
                  </div>
                  <div className="heading-button-group">
                    <button
                      type="button"
                      className="primary-button"
                      onClick={approveOptimisedOrder}
                    >
                      Approve suggested order
                    </button>
                    <button
                      type="button"
                      className="outline-button"
                      onClick={() => setOptimisedProposal(null)}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {feedback && <p className="map-feedback" role="status">{feedback}</p>}
            </div>
          </form>

          <section className="panel route-builder-map">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">ROUTE VISUALISATION</div>
                <h2>Mapbox Geometry Preview</h2>
                <p>Solid teal = selected route · Dashed amber = proposed optimisation.</p>
              </div>
            </div>
            <div className="map-in-panel">
              <GoDropMap
                mode="route"
                heightClass="tall-map"
                campuses={workspace.campuses.filter(c => c.id === campusId)}
                stations={workspace.stations.filter(s => orderedStationIds.includes(s.id))}
                geofences={workspace.geofences.filter(
                  g => g.targetId === campusId || orderedStationIds.includes(g.targetId),
                )}
                previewGeometry={previewGeometry}
                alternativeGeometry={optimisedProposal?.proposedGeometry || null}
              />
            </div>
          </section>
        </div>
      ) : (
        <div className="route-list-layout">
          <section className="panel list-panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">CENTRAL ROUTE REPOSITORY</div>
                <h2>Approved Routes ({workspace.routes.length})</h2>
                <p>Completed trips preserve their original route version snapshot.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Route</th>
                    <th>Direction</th>
                    <th>Ordered stops</th>
                    <th>Distance / ETA</th>
                    <th>Version</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {workspace.routes.map(route => {
                    const stopNames = route.orderedStationIds
                      .map(id => workspace.stations.find(s => s.id === id)?.name || id)
                      .join(' → ')
                    const campus = workspace.campuses.find(c => c.id === route.campusId)
                    return (
                      <tr key={route.id}>
                        <td>
                          <strong>{route.name}</strong>
                          <small>{campus?.name}</small>
                        </td>
                        <td>{route.direction}</td>
                        <td>{stopNames || '—'}</td>
                        <td>
                          {formatDistance(route.estimatedDistanceMeters)} ·{' '}
                          {formatDuration(route.estimatedDurationSeconds)}
                        </td>
                        <td>
                          <span className="form-badge">
                            <History size={11} /> v{route.version} ({route.versions.length} saved)
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="table-action"
                            onClick={() => openEditBuilder(route)}
                          >
                            Edit / Versions
                          </button>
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
                <div className="section-kicker">NETWORK MAP</div>
                <h2>All Approved Routes</h2>
              </div>
            </div>
            <div className="map-in-panel">
              <GoDropMap
                mode="route"
                campuses={workspace.campuses}
                stations={workspace.stations}
                routes={workspace.routes}
                geofences={workspace.geofences}
              />
            </div>
          </section>
        </div>
      )}
    </>
  )
}
