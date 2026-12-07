'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Bell,
  BusFront,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { GoDropMap } from './maps/go-drop-map'
import { formatDuration } from '@/lib/geo'
import type { ParentGuardian, WorkspaceSnapshot } from '@/lib/types'

export function ParentPortal({
  allParents = [],
  standalone = false,
}: {
  allParents?: { id: string; name: string }[]
  standalone?: boolean
}) {
  const [authToken, setAuthToken] = useState<string | null>(null)
  const [signedParent, setSignedParent] = useState<ParentGuardian | null>(null)
  const [mustChangePassword, setMustChangePassword] = useState(false)
  const [adminPreviewMode, setAdminPreviewMode] = useState(!standalone && allParents.length > 0)
  const [previewParentId, setPreviewParentId] = useState(allParents[0]?.id || 'p1')

  // Auth form state
  const [authTab, setAuthTab] = useState<'login' | 'activate'>('login')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [admissionNumber, setAdmissionNumber] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')

  // Workspace & child view state
  const [scopedData, setScopedData] = useState<WorkspaceSnapshot | null>(null)
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [sideTab, setSideTab] = useState<'timeline' | 'notifications'>('timeline')

  // Preferences & password change state
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [smsEnabled, setSmsEnabled] = useState(true)
  const [emailEnabled, setEmailEnabled] = useState(true)
  const [newPassword, setNewPassword] = useState('')
  const [prefsStatus, setPrefsStatus] = useState('')
  const [prefsBusy, setPrefsBusy] = useState(false)

  const loadParentWorkspace = useCallback(async () => {
    if (authToken) {
      const res = await fetch('/api/v1/parent/me', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      })
      if (res.status === 401) {
        setAuthToken(null)
        setSignedParent(null)
        setScopedData(null)
        setAuthError('Your session expired. Please sign in again.')
        return
      }
      if (!res.ok) return
      const json = (await res.json()) as WorkspaceSnapshot
      setScopedData(json)
      const me = json.parents[0]
      if (me) {
        setSignedParent(me)
        setSmsEnabled(me.smsEnabled !== false)
        setEmailEnabled(me.emailEnabled !== false)
      }
      setSelectedStudentId(prev =>
        json.students.some(s => s.id === prev) ? prev : json.students[0]?.id || '',
      )
      return
    }

    if (!standalone && adminPreviewMode && previewParentId) {
      const res = await fetch(
        `/api/v1/workspace?role=parent&parentId=${encodeURIComponent(previewParentId)}`,
        { cache: 'no-store' },
      )
      if (!res.ok) return
      const json = (await res.json()) as WorkspaceSnapshot
      setScopedData(json)
      const me = json.parents[0]
      if (me) {
        setSmsEnabled(me.smsEnabled !== false)
        setEmailEnabled(me.emailEnabled !== false)
      }
      setSelectedStudentId(prev =>
        json.students.some(s => s.id === prev) ? prev : json.students[0]?.id || '',
      )
    }
  }, [authToken, standalone, adminPreviewMode, previewParentId])

  useEffect(() => {
    void loadParentWorkspace()
    if (!authToken && !adminPreviewMode) return
    const timer = setInterval(() => {
      void loadParentWorkspace()
    }, 10000)
    return () => clearInterval(timer)
  }, [loadParentWorkspace, authToken, adminPreviewMode])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setAuthBusy(true)
    try {
      const res = await fetch('/api/v1/auth/parent/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      })
      const json = await res.json()
      if (!res.ok) {
        setAuthError(json.error || 'Unable to sign in.')
        return
      }
      setAuthToken(json.token)
      setSignedParent(json.parent)
      setMustChangePassword(Boolean(json.mustChangePassword))
      setPrefsOpen(Boolean(json.mustChangePassword))
      setAdminPreviewMode(false)
      setPassword('')
    } finally {
      setAuthBusy(false)
    }
  }

  async function handleActivate(e: React.FormEvent) {
    e.preventDefault()
    setAuthError('')
    setAuthBusy(true)
    try {
      const res = await fetch('/api/v1/auth/parent/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier,
          admissionNumber,
          newPassword: password,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setAuthError(json.error || 'Unable to activate account.')
        return
      }
      setAuthToken(json.token)
      setSignedParent(json.parent)
      setMustChangePassword(false)
      setAdminPreviewMode(false)
      setPassword('')
      setAdmissionNumber('')
    } finally {
      setAuthBusy(false)
    }
  }

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault()
    if (!authToken) return
    setPrefsBusy(true)
    setPrefsStatus('')
    try {
      const res = await fetch('/api/v1/parent/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          smsEnabled,
          emailEnabled,
          newPassword: newPassword.trim() || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setPrefsStatus(json.error || 'Could not update settings.')
        return
      }
      setSignedParent(json.parent)
      setMustChangePassword(false)
      setNewPassword('')
      setPrefsStatus('Saved alert preferences.')
      await loadParentWorkspace()
    } finally {
      setPrefsBusy(false)
    }
  }

  function signOut() {
    setAuthToken(null)
    setSignedParent(null)
    setScopedData(null)
    setMustChangePassword(false)
    setPrefsOpen(false)
    if (!standalone) {
      setAdminPreviewMode(false)
    }
  }

  const showAuthGate = !authToken && (standalone || !adminPreviewMode)

  if (showAuthGate) {
    return (
      <div className={standalone ? 'parent-standalone-shell' : ''}>
        <section className="panel parent-auth-card">
          <div className="parent-auth-brand">
            <div className="brand-mark">
              <Navigation size={20} fill="currentColor" />
            </div>
            <div>
              <div className="eyebrow">
                <span className="eyebrow-line" /> PARENT TRACKING PORTAL
              </div>
              <h1>Sign in to track your child</h1>
            </div>
          </div>

          <p className="muted-caption">
            Access live bus location, station ETA, verified boarding/handover milestones, and SMS/email alert settings for your authorised children only.
          </p>

          <div className="segmented-tabs parent-auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'login'}
              className={authTab === 'login' ? 'active' : ''}
              onClick={() => {
                setAuthTab('login')
                setAuthError('')
              }}
            >
              Sign in with credentials
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === 'activate'}
              className={authTab === 'activate' ? 'active' : ''}
              onClick={() => {
                setAuthTab('activate')
                setAuthError('')
              }}
            >
              First-time activation
            </button>
          </div>

          {authTab === 'login' ? (
            <form className="parent-auth-form" onSubmit={handleLogin}>
              <label>
                <span>Registered email or phone number</span>
                <input
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  placeholder="e.g. grace@example.test or +255 700 000 201"
                  required
                />
              </label>
              <label>
                <span>Password or temporary passcode</span>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </label>
              {authError && <p className="import-error">{authError}</p>}
              <button type="submit" className="primary-button" disabled={authBusy}>
                <KeyRound size={15} /> {authBusy ? 'Signing in…' : 'Sign in to Parent Portal'}
              </button>
            </form>
          ) : (
            <form className="parent-auth-form" onSubmit={handleActivate}>
              <label>
                <span>Registered email or phone number</span>
                <input
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  placeholder="e.g. grace@example.test"
                  required
                />
              </label>
              <label>
                <span>Child&apos;s student admission number</span>
                <input
                  value={admissionNumber}
                  onChange={e => setAdmissionNumber(e.target.value)}
                  placeholder="e.g. GD-1001"
                  required
                />
              </label>
              <label>
                <span>Create your password (min. 6 characters)</span>
                <input
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Choose a secure password"
                  required
                />
              </label>
              {authError && <p className="import-error">{authError}</p>}
              <button type="submit" className="primary-button" disabled={authBusy}>
                <UserCheck size={15} /> {authBusy ? 'Activating…' : 'Activate account & sign in'}
              </button>
            </form>
          )}

          {!standalone && allParents.length > 0 && (
            <div className="parent-auth-admin-bar">
              <span>Testing from Admin Dashboard?</span>
              <button
                type="button"
                className="text-button"
                onClick={() => setAdminPreviewMode(true)}
              >
                Switch to Admin Preview
              </button>
            </div>
          )}
        </section>
      </div>
    )
  }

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
  const activeParent = signedParent || scopedData.parents[0]

  return (
    <div className={standalone ? 'parent-standalone-shell' : ''}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> PARENT TRACKING PORTAL ·{' '}
            {authToken ? 'AUTHENTICATED SESSION' : 'ADMIN PREVIEW'}
          </div>
          <h1>
            {activeParent ? `Welcome, ${activeParent.name}` : "Your child's journey"}
          </h1>
          <p>
            Displays only your authorised children, their assigned vehicle, pickup station, and verified journey milestones.
          </p>
        </div>
        <div className="heading-button-group">
          {authToken ? (
            <>
              <button
                type="button"
                className="outline-button"
                onClick={() => setPrefsOpen(v => !v)}
              >
                <Bell size={15} /> Alert &amp; password settings
              </button>
              <button type="button" className="outline-button" onClick={signOut}>
                <LogOut size={15} /> Sign out
              </button>
            </>
          ) : (
            <>
              <select
                aria-label="Preview parent account"
                className="outline-select"
                value={previewParentId}
                onChange={e => setPreviewParentId(e.target.value)}
              >
                {allParents.map(p => (
                  <option key={p.id} value={p.id}>
                    Preview: {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="outline-button"
                onClick={() => setAdminPreviewMode(false)}
              >
                <KeyRound size={15} /> Test credential login
              </button>
              <a className="primary-button" href="/parent">
                Standalone /parent <ExternalLink size={14} />
              </a>
            </>
          )}
        </div>
      </div>

      {mustChangePassword && authToken && (
        <div className="setup-notice alert-notice">
          <KeyRound size={18} />
          <div>
            <strong>Temporary passcode active</strong>
            <p>Please set your own personal password in Alert &amp; password settings below.</p>
          </div>
        </div>
      )}

      {prefsOpen && authToken && (
        <section className="panel detail-panel parent-prefs-panel">
          <h2>Alert Preferences &amp; Password</h2>
          <form className="parent-prefs-form" onSubmit={savePreferences}>
            <div className="notif-channel-row">
              <label>
                <input
                  type="checkbox"
                  checked={smsEnabled}
                  onChange={e => setSmsEnabled(e.target.checked)}
                />
                Receive SMS transport alerts ({activeParent?.phone || 'No phone'})
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={emailEnabled}
                  onChange={e => setEmailEnabled(e.target.checked)}
                />
                Receive Email transport alerts ({activeParent?.email || 'No email'})
              </label>
            </div>
            <div className="form-grid">
              <label>
                <span>New password (optional)</span>
                <input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                />
              </label>
            </div>
            {prefsStatus && <p className="import-success">{prefsStatus}</p>}
            <div className="heading-button-group">
              <button type="submit" className="primary-button" disabled={prefsBusy}>
                {prefsBusy ? 'Saving…' : 'Save preferences'}
              </button>
              <button
                type="button"
                className="outline-button"
                onClick={() => setPrefsOpen(false)}
              >
                Close
              </button>
            </div>
          </form>
        </section>
      )}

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

            <div className="parent-side-tabs">
              <div className="segmented-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sideTab === 'timeline'}
                  className={sideTab === 'timeline' ? 'active' : ''}
                  onClick={() => setSideTab('timeline')}
                >
                  Milestones ({journey?.milestones.length || 0})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sideTab === 'notifications'}
                  className={sideTab === 'notifications' ? 'active' : ''}
                  onClick={() => setSideTab('notifications')}
                >
                  SMS &amp; Email ({scopedData.notifications?.length || 0})
                </button>
              </div>
            </div>

            <div className="side-panel-body">
              {sideTab === 'timeline' ? (
                <>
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
                </>
              ) : (
                <ul className="timeline-list">
                  {(scopedData.notifications || []).map(n => (
                    <li key={n.id}>
                      <Bell size={15} />
                      <div>
                        <strong>
                          {n.channel} · {n.eventType.replaceAll('_', ' ')}
                        </strong>
                        <small>
                          {n.recipientAddress} · {n.status} ·{' '}
                          {new Date(n.createdAt).toLocaleTimeString()}
                        </small>
                        <p className="timeline-note">{n.message}</p>
                      </div>
                    </li>
                  ))}
                  {!(scopedData.notifications || []).length && (
                    <li className="muted-caption">
                      No SMS or email notifications recorded for this account yet.
                    </li>
                  )}
                </ul>
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="panel list-empty">
          <h3>No linked students</h3>
          <p>Contact your school transport office to link your child to this account.</p>
        </section>
      )}
    </div>
  )
}
