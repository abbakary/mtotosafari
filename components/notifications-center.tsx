'use client'

import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react'
import type { NotificationChannel, WorkspaceSnapshot } from '@/lib/types'
import type { Section } from './transport-dashboard'

export function NotificationsCenter({
  workspace,
  onRefresh,
  navigate,
}: {
  workspace: WorkspaceSnapshot
  onRefresh: () => Promise<void>
  navigate: (section: Section) => void
}) {
  const [audience, setAudience] = useState<'all' | 'route' | 'parent'>('all')
  const [routeId, setRouteId] = useState(workspace.routes[0]?.id || '')
  const [parentId, setParentId] = useState(workspace.parents[0]?.id || '')
  const [sendSms, setSendSms] = useState(true)
  const [sendEmail, setSendEmail] = useState(true)
  const [subject, setSubject] = useState('School Transport Schedule Update')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [channelFilter, setChannelFilter] = useState<'ALL' | NotificationChannel>('ALL')
  const [query, setQuery] = useState('')

  const filteredLogs = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (workspace.notifications || []).filter(n => {
      if (channelFilter !== 'ALL' && n.channel !== channelFilter) return false
      if (!q) return true
      return (
        n.recipientName.toLowerCase().includes(q) ||
        n.recipientAddress.toLowerCase().includes(q) ||
        n.message.toLowerCase().includes(q) ||
        (n.subject || '').toLowerCase().includes(q) ||
        n.eventType.toLowerCase().includes(q)
      )
    })
  }, [workspace.notifications, channelFilter, query])

  const counts = useMemo(() => {
    const all = workspace.notifications || []
    return {
      total: all.length,
      sms: all.filter(n => n.channel === 'SMS').length,
      email: all.filter(n => n.channel === 'EMAIL').length,
      failed: all.filter(n => n.status === 'Failed').length,
    }
  }, [workspace.notifications])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    setFeedback(null)
    const channels: NotificationChannel[] = []
    if (sendSms) channels.push('SMS')
    if (sendEmail) channels.push('EMAIL')
    if (!channels.length) {
      setFeedback({ type: 'err', text: 'Select at least SMS or Email.' })
      return
    }
    if (!message.trim()) {
      setFeedback({ type: 'err', text: 'Enter a notification message.' })
      return
    }

    setSending(true)
    try {
      const res = await fetch('/api/v1/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channels,
          subject: subject.trim() || 'Go Drop Transport Update',
          message: message.trim(),
          routeId: audience === 'route' ? routeId : undefined,
          targetParentIds: audience === 'parent' && parentId ? [parentId] : undefined,
          actor: 'School Admin',
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'Failed to send notification.' })
        return
      }
      setMessage('')
      setFeedback({
        type: 'ok',
        text: `Dispatched ${json.sentCount ?? 0} notification${json.sentCount === 1 ? '' : 's'}.`,
      })
      await onRefresh()
    } finally {
      setSending(false)
    }
  }

  const { integrationStatus } = workspace

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> SMS &amp; EMAIL DISPATCH ENGINE
          </div>
          <h1>Notifications &amp; Parent Alerts</h1>
          <p>
            Automatic SMS and email alerts trigger on trip start, geofence approach, matron boarding/handover verification, safety incidents, and parent portal invites.
          </p>
        </div>
        <div className="heading-button-group">
          <button
            type="button"
            className="outline-button"
            onClick={() => navigate('Parents & guardians')}
          >
            Manage parent credentials
          </button>
          <a className="primary-button" href="/parent">
            Open parent login <ExternalLink size={14} />
          </a>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>SMS gateway</span>
            <MessageSquare size={17} />
          </div>
          <div className="stat-value">
            {integrationStatus.smsConfigured ? integrationStatus.smsProvider : 'Sandbox'}
          </div>
          <div className="stat-detail">
            {integrationStatus.smsConfigured
              ? 'Live provider active'
              : 'Set SMS_PROVIDER & SMS_API_KEY for live SMS'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Email gateway</span>
            <Mail size={17} />
          </div>
          <div className="stat-value">
            {integrationStatus.emailConfigured ? integrationStatus.emailProvider : 'Sandbox'}
          </div>
          <div className="stat-detail">
            {integrationStatus.emailConfigured
              ? 'Live provider active'
              : 'Set EMAIL_PROVIDER & EMAIL_API_KEY for live email'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>SMS / Email sent</span>
            <Send size={17} />
          </div>
          <div className="stat-value">
            {counts.sms} / {counts.email}
          </div>
          <div className="stat-detail">{counts.total} total outbound alerts</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>Parent portal logins</span>
            <CheckCircle2 size={17} />
          </div>
          <div className="stat-value">
            {workspace.parents.filter(p => p.hasCredentials).length} / {workspace.parents.length}
          </div>
          <div className="stat-detail">Activated guardian accounts</div>
        </div>
      </div>

      <div className="command-layout">
        <section className="panel list-panel">
          <div className="panel-heading overview-map-head">
            <div>
              <div className="section-kicker">OUTBOUND DELIVERY LOG</div>
              <h2>SMS &amp; Email History ({filteredLogs.length})</h2>
              <p>Every automated trip alert and manual announcement with delivery status.</p>
            </div>
            <div className="analytics-head-actions">
              <div className="segmented-tabs" role="group" aria-label="Filter notification channel">
                <button
                  type="button"
                  className={channelFilter === 'ALL' ? 'active' : ''}
                  onClick={() => setChannelFilter('ALL')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={channelFilter === 'SMS' ? 'active' : ''}
                  onClick={() => setChannelFilter('SMS')}
                >
                  SMS
                </button>
                <button
                  type="button"
                  className={channelFilter === 'EMAIL' ? 'active' : ''}
                  onClick={() => setChannelFilter('EMAIL')}
                >
                  Email
                </button>
              </div>
              <label className="list-search">
                <Search size={15} />
                <span className="sr-only">Search notifications</span>
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Search parent, event, message"
                />
              </label>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Event</th>
                  <th>Recipient</th>
                  <th>Message</th>
                  <th>Status</th>
                  <th>Sent</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map(entry => (
                  <tr key={entry.id}>
                    <td>
                      <span className="form-badge">{entry.channel}</span>
                    </td>
                    <td>{entry.eventType.replaceAll('_', ' ')}</td>
                    <td>
                      <strong>{entry.recipientName}</strong>
                      <small>{entry.recipientAddress}</small>
                    </td>
                    <td className="notif-msg-cell">
                      {entry.subject && <strong>{entry.subject}</strong>}
                      <small>{entry.message}</small>
                    </td>
                    <td>
                      <span
                        className={`trip-status-pill ${
                          entry.status === 'Sent'
                            ? 'is-live'
                            : entry.status === 'Failed'
                              ? 'is-late'
                              : 'is-scheduled'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td>{new Date(entry.createdAt).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filteredLogs.length && (
              <div className="list-empty">
                <h3>No matching notifications</h3>
                <p>Send a message or trigger a trip, geofence, or matron event to inspect delivery logs.</p>
              </div>
            )}
          </div>
        </section>

        <section className="panel detail-panel">
          <div className="section-kicker">BROADCAST OR TEST DISPATCH</div>
          <h2>Send SMS / Email</h2>
          <p className="muted-caption">
            Message all parents, a single route, or one guardian directly.
          </p>

          <form className="notif-compose-form" onSubmit={handleSend}>
            <label>
              <span>Audience</span>
              <select
                value={audience}
                onChange={e => setAudience(e.target.value as 'all' | 'route' | 'parent')}
              >
                <option value="all">All parents ({workspace.parents.length})</option>
                <option value="route">Parents on a route</option>
                <option value="parent">Specific parent / guardian</option>
              </select>
            </label>

            {audience === 'route' && (
              <label>
                <span>Route</span>
                <select value={routeId} onChange={e => setRouteId(e.target.value)}>
                  {workspace.routes.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.direction})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {audience === 'parent' && (
              <label>
                <span>Parent / guardian</span>
                <select value={parentId} onChange={e => setParentId(e.target.value)}>
                  {workspace.parents.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.phone || p.email})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="notif-channel-row">
              <label>
                <input
                  type="checkbox"
                  checked={sendSms}
                  onChange={e => setSendSms(e.target.checked)}
                />
                SMS
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={e => setSendEmail(e.target.checked)}
                />
                Email
              </label>
            </div>

            <div className="notif-presets">
              <button
                type="button"
                className="outline-button trip-mini-btn"
                onClick={() => {
                  setSubject('Morning Bus Departure Reminder')
                  setMessage(
                    'Reminder: Please have your child ready at the pickup station 5 minutes before scheduled departure.',
                  )
                }}
              >
                Departure reminder
              </button>
              <button
                type="button"
                className="outline-button trip-mini-btn"
                onClick={() => {
                  setSubject('Route Traffic Delay Notice')
                  setMessage(
                    'Bus service is running approximately 10 minutes behind schedule due to morning traffic. Track live updates in the Parent Portal.',
                  )
                }}
              >
                Traffic delay
              </button>
            </div>

            <label>
              <span>Email subject</span>
              <input
                value={subject}
                onChange={e => setSubject(e.target.value)}
                placeholder="Subject for email notifications"
              />
            </label>

            <label>
              <span>Message</span>
              <textarea
                rows={4}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Write announcement or alert message…"
              />
            </label>

            {feedback && (
              <p className={feedback.type === 'ok' ? 'import-success' : 'import-error'} role="status">
                {feedback.text}
              </p>
            )}

            <button type="submit" className="primary-button" disabled={sending}>
              <Send size={15} /> {sending ? 'Sending…' : 'Send notification'}
            </button>
          </form>
        </section>
      </div>
    </>
  )
}
