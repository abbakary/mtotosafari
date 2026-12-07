'use client'

import { useState } from 'react'
import {
  Activity,
  CheckCircle2,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import type { Geofence, WorkspaceSnapshot } from '@/lib/types'

export function GeofencesView({
  workspace,
  onRefresh,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
}) {
  const [editing, setEditing] = useState<Geofence | null>(null)
  const [radius, setRadius] = useState('160')
  const [status, setStatus] = useState<'Active' | 'Inactive'>('Active')
  const [saving, setSaving] = useState(false)

  async function saveGeofence(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    try {
      const res = await fetch('/api/v1/geofences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          radiusMeters: Number(radius),
          status,
        }),
      })
      if (res.ok) {
        setEditing(null)
        await onRefresh()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> GEOFENCING ENGINE
          </div>
          <h1>Campus &amp; station geofences</h1>
          <p>
            Backend spatial boundaries detect vehicle entry/exit with debounce protection. Mapbox renders boundaries visually only.
          </p>
        </div>
      </div>

      <div className="command-layout">
        <section className="panel list-panel">
          <div className="panel-heading">
            <div>
              <div className="section-kicker">REGISTERED BOUNDARIES ({workspace.geofences.length})</div>
              <h2>Active Geofences</h2>
            </div>
          </div>

          {editing && (
            <form className="inline-geofence-editor" onSubmit={saveGeofence}>
              <strong>Editing: {editing.name}</strong>
              <div className="form-grid">
                <label>
                  Radius (metres)
                  <input
                    type="number"
                    min="50"
                    max="2000"
                    value={radius}
                    onChange={e => setRadius(e.target.value)}
                  />
                </label>
                <label>
                  Status
                  <select
                    value={status}
                    onChange={e => setStatus(e.target.value as 'Active' | 'Inactive')}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </label>
              </div>
              <div className="heading-button-group">
                <button type="submit" className="primary-button" disabled={saving}>
                  Save geofence
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Radius</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {workspace.geofences.map(gf => (
                  <tr key={gf.id}>
                    <td>
                      <strong>{gf.name}</strong>
                      <small>{gf.latitude.toFixed(4)}, {gf.longitude.toFixed(4)}</small>
                    </td>
                    <td>{gf.targetType}</td>
                    <td>{gf.radiusMeters} m</td>
                    <td>{gf.status}</td>
                    <td>
                      <button
                        type="button"
                        className="table-action"
                        onClick={() => {
                          setEditing(gf)
                          setRadius(String(gf.radiusMeters))
                          setStatus(gf.status)
                        }}
                      >
                        Configure
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="command-side">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">BOUNDARY PREVIEW</div>
                <h2>Mapbox Geofence Layer</h2>
              </div>
            </div>
            <div className="map-in-panel">
              <GoDropMap
                compact
                campuses={workspace.campuses}
                stations={workspace.stations}
                geofences={workspace.geofences}
                liveVehicles={workspace.liveVehicles}
              />
            </div>
          </section>

          <section className="panel side-panel">
            <div className="panel-heading">
              <div>
                <div className="section-kicker">DEBOUNCED ENTRY / EXIT LOG</div>
                <h2>Geofence Events</h2>
              </div>
            </div>
            <div className="side-panel-body">
              <ul className="geofence-event-list">
                {workspace.geofenceEvents.slice(0, 8).map(ev => (
                  <li key={ev.id}>
                    <MapPin size={14} />
                    <div>
                      <strong>{ev.eventType} · {ev.targetName}</strong>
                      <small>{new Date(ev.occurredAt).toLocaleString()}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

export function ReportsView({ workspace }: { workspace: WorkspaceSnapshot }) {
  const completedCount = workspace.journeys.filter(j =>
    ['Student disembarked', 'School handover confirmed', 'Journey completed'].includes(
      j.journeyStatus,
    ),
  ).length
  const onboardCount = workspace.journeys.filter(j =>
    ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
  ).length

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> REPORTS &amp; COST MONITORING
          </div>
          <h1>Operations &amp; Mapbox usage</h1>
          <p>
            Live metrics computed from the central geographic database, attendance verifications, and Mapbox API usage counters.
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top"><span>GPS pings processed</span><Activity size={17} /></div>
          <div className="stat-value">{workspace.mapboxUsage.gpsEventsProcessed}</div>
          <div className="stat-detail">Handled via backend + SSE</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Directions API calls</span><CheckCircle2 size={17} /></div>
          <div className="stat-value">{workspace.mapboxUsage.directionsCalls}</div>
          <div className="stat-detail">Called only on route edit/preview</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Cached route reuses</span><ShieldCheck size={17} /></div>
          <div className="stat-value">{workspace.mapboxUsage.cachedRouteReuses}</div>
          <div className="stat-detail">Zero extra Mapbox billing</div>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>Verified journeys</span><CheckCircle2 size={17} /></div>
          <div className="stat-value">{completedCount}</div>
          <div className="stat-detail">{onboardCount} currently on board</div>
        </div>
      </div>

      <section className="panel list-panel">
        <div className="panel-heading">
          <div>
            <div className="section-kicker">SECURITY &amp; OPERATIONAL AUDIT TRAIL</div>
            <h2>Recent System Audit Logs</h2>
            <p>All station edits, route versions, matron confirmations, and transfers are audited.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {workspace.auditLogs.map(log => (
                <tr key={log.id}>
                  <td>{new Date(log.timestamp).toLocaleString()}</td>
                  <td><strong>{log.actor}</strong><small>{log.role}</small></td>
                  <td><span className="form-badge">{log.action}</span></td>
                  <td>{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

export function SettingsView({ workspace }: { workspace: WorkspaceSnapshot }) {
  const hasPublicToken = Boolean(process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN)
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PLATFORM CONFIGURATION
          </div>
          <h1>System &amp; Mapbox settings</h1>
          <p>Configuration status for Mapbox GL JS, GPS freshness rules, and central geographic services.</p>
        </div>
      </div>

      <div className="command-layout">
        <section className="panel detail-panel">
          <h2>Environment &amp; Mapbox Security</h2>
          <dl className="detail-grid">
            <div>
              <dt>Mapbox GL JS client token</dt>
              <dd>{hasPublicToken ? 'Configured (NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN)' : 'Not set — using offline vector canvas'}</dd>
            </div>
            <div>
              <dt>Server-side routing &amp; search proxy</dt>
              <dd>Active (/api/v1/routes/preview, /api/v1/routes/optimise, /api/v1/search)</dd>
            </div>
            <div>
              <dt>Live location distribution</dt>
              <dd>Server-Sent Events (/api/v1/stream) + /api/v1/gps/locations</dd>
            </div>
            <div>
              <dt>GPS freshness thresholds</dt>
              <dd>LIVE ≤ 20s · DELAYED ≤ 120s · OFFLINE &gt; 120s</dd>
            </div>
            <div>
              <dt>Central database entities</dt>
              <dd>
                {workspace.campuses.length} campuses · {workspace.stations.length} stations ·{' '}
                {workspace.routes.length} routes · {workspace.geofences.length} geofences
              </dd>
            </div>
            <div>
              <dt>Coordinate reference system</dt>
              <dd>WGS84 (SRID 4326) GeoJSON</dd>
            </div>
          </dl>
        </section>

        <section className="panel detail-panel">
          <h2>SMS, Email &amp; Parent Auth Gateways</h2>
          <dl className="detail-grid">
            <div>
              <dt>SMS provider</dt>
              <dd>
                {workspace.integrationStatus.smsProvider} (
                {workspace.integrationStatus.smsConfigured ? 'Live API key active' : 'Sandbox mode — set SMS_PROVIDER & SMS_API_KEY'})
              </dd>
            </div>
            <div>
              <dt>Email provider</dt>
              <dd>
                {workspace.integrationStatus.emailProvider} (
                {workspace.integrationStatus.emailConfigured ? 'Live API key active' : 'Sandbox mode — set EMAIL_PROVIDER & EMAIL_API_KEY'})
              </dd>
            </div>
            <div>
              <dt>Standalone parent sign-in</dt>
              <dd>{workspace.integrationStatus.parentPortalPath}</dd>
            </div>
            <div>
              <dt>Auth &amp; notification APIs</dt>
              <dd>/api/v1/auth/parent/* · /api/v1/parent/me · /api/v1/notifications</dd>
            </div>
          </dl>
        </section>

        <section className="panel detail-panel">
          <h2>Core Safety Guarantees</h2>
          <ul className="timeline-list">
            <li>
              <CheckCircle2 size={16} />
              <div>
                <strong>One central geographic database</strong>
                <small>Stations created here immediately appear in Routes, Trips, Matron, Driver, and Parent views.</small>
              </div>
            </li>
            <li>
              <CheckCircle2 size={16} />
              <div>
                <strong>Vehicle GPS ≠ Student Verification</strong>
                <small>Entering a school geofence never auto-delivers a student; Matron confirmation is mandatory.</small>
              </div>
            </li>
            <li>
              <CheckCircle2 size={16} />
              <div>
                <strong>Mapbox cost discipline</strong>
                <small>Directions &amp; Matrix APIs run only on route creation/optimisation, never on moving GPS coordinates.</small>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </>
  )
}
