'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { RouteDirection, WorkspaceSnapshot } from '@/lib/types'
import type { Section } from './transport-dashboard'

type DirectionFilter = 'ALL' | RouteDirection
type PickupViewMode = 'stations' | 'funnel'

interface ChartTooltipEntry {
  name?: string
  value?: number | string
  color?: string
  payload?: Record<string, unknown>
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: ChartTooltipEntry[]
  label?: string | number
}) {
  if (!active || !payload?.length) return null
  const meta = payload[0]?.payload
  return (
    <div className="overview-chart-tooltip">
      <strong>{String(meta?.fullName || label || '')}</strong>
      {typeof meta?.subtitle === 'string' && meta.subtitle && (
        <p className="tooltip-sub">{meta.subtitle}</p>
      )}
      <div className="tooltip-rows">
        {payload.map((entry, idx) => (
          <div key={`${entry.name || idx}`} className="tooltip-row">
            <span className="tooltip-label">
              <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden="true">
                <circle cx="4.5" cy="4.5" r="4.5" fill={entry.color || '#177e70'} />
              </svg>
              {entry.name}
            </span>
            <span className="tooltip-val">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function OverviewAnalytics({
  workspace,
  navigate,
}: {
  workspace: WorkspaceSnapshot
  navigate: (section: Section) => void
}) {
  const [mounted, setMounted] = useState(false)
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('ALL')
  const [pickupView, setPickupView] = useState<PickupViewMode>('stations')

  useEffect(() => {
    setMounted(true)
  }, [])

  // 1. Trip & Route Performance dataset
  const filteredTrips = useMemo(() => {
    if (directionFilter === 'ALL') return workspace.trips
    return workspace.trips.filter(t => t.direction === directionFilter)
  }, [workspace.trips, directionFilter])

  const tripChartData = useMemo(() => {
    return filteredTrips.map(trip => {
      const route = workspace.routes.find(r => r.id === trip.routeId)
      const vehicle = workspace.vehicles.find(v => v.id === trip.vehicleId)
      const tripJourneys = workspace.journeys.filter(j => j.tripId === trip.id)
      const fallbackAssigned = workspace.students.filter(
        s => s.routeId === trip.routeId && s.status === 'Active',
      ).length

      const boarded = tripJourneys.filter(j =>
        ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
      ).length
      const completed = tripJourneys.filter(j =>
        ['Student disembarked', 'School handover confirmed', 'Journey completed'].includes(
          j.journeyStatus,
        ),
      ).length
      const waiting = tripJourneys.filter(j =>
        ['Pickup scheduled', 'Bus approaching'].includes(j.journeyStatus),
      ).length
      const capacity = vehicle?.seatingCapacity || route?.capacityRequirement || 30
      const assigned = tripJourneys.length || fallbackAssigned
      const shortName = trip.name
        .replace(' — Active', '')
        .replace(' (Completed Yesterday)', ' (Prev)')
        .replace(' Route', '')

      return {
        name: shortName.length > 18 ? `${shortName.slice(0, 17)}…` : shortName,
        fullName: trip.name,
        subtitle: `${trip.direction} · ${trip.status === 'In progress' ? 'On the road' : trip.status} · ${vehicle?.registrationNumber || 'Unassigned'}`,
        waiting: waiting || (trip.status === 'Scheduled' ? assigned : 0),
        boarded,
        completed,
        capacity,
      }
    })
  }, [filteredTrips, workspace.routes, workspace.vehicles, workspace.journeys, workspace.students])

  const tripSummary = useMemo(() => {
    const total = filteredTrips.length
    const activeOrDone = filteredTrips.filter(
      t => t.status === 'In progress' || t.status === 'Completed',
    ).length
    const onRouteCount = filteredTrips.filter(t => t.deviationStatus === 'On route').length
    const totalBoardedOrDone = tripChartData.reduce(
      (acc, d) => acc + d.boarded + d.completed,
      0,
    )
    const totalCap = tripChartData.reduce((acc, d) => acc + d.capacity, 0)
    const utilisationPct = totalCap > 0 ? Math.round((totalBoardedOrDone / totalCap) * 100) : 0
    const compliancePct = total > 0 ? Math.round((onRouteCount / total) * 100) : 100
    return {
      total,
      activeOrDone,
      utilisationPct,
      compliancePct,
    }
  }, [filteredTrips, tripChartData])

  // 2. Pickup & Drop-off station + funnel dataset
  const stationChartData = useMemo(() => {
    const activeStations = workspace.stations.filter(s => s.status === 'Active')
    return activeStations.map(station => {
      const assignedStudents = workspace.students.filter(
        s =>
          (s.pickupStationId === station.id || s.dropoffStationId === station.id) &&
          s.status === 'Active',
      )
      const stationJourneys = workspace.journeys.filter(
        j => j.pickupStationId === station.id,
      )
      const waiting = stationJourneys.filter(j =>
        ['Pickup scheduled', 'Bus approaching'].includes(j.journeyStatus),
      ).length
      const onboard = stationJourneys.filter(j =>
        ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
      ).length
      const delivered = stationJourneys.filter(j =>
        ['Student disembarked', 'School handover confirmed', 'Journey completed'].includes(
          j.journeyStatus,
        ),
      ).length
      const exceptions = stationJourneys.filter(j =>
        ['Absent', 'Exception'].includes(j.journeyStatus),
      ).length

      return {
        name: station.name,
        fullName: `${station.name} (${station.code})`,
        subtitle: `${station.stationType} · ${assignedStudents.length} assigned students`,
        waiting,
        onboard,
        delivered,
        exceptions,
        totalActivity: waiting + onboard + delivered + exceptions,
      }
    })
  }, [workspace.stations, workspace.students, workspace.journeys])

  const funnelChartData = useMemo(() => {
    const journeys = workspace.journeys
    return [
      {
        stage: 'Scheduled',
        fullName: 'Pickup scheduled',
        subtitle: 'Waiting for bus departure',
        count: journeys.filter(j => j.journeyStatus === 'Pickup scheduled').length,
        fill: '#94a3b8',
      },
      {
        stage: 'Approaching',
        fullName: 'Bus approaching station',
        subtitle: 'Vehicle entered station geofence',
        count: journeys.filter(j => j.journeyStatus === 'Bus approaching').length,
        fill: '#d97706',
      },
      {
        stage: 'On board',
        fullName: 'Boarded & in transit',
        subtitle: 'Confirmed by matron attendance',
        count: journeys.filter(j =>
          ['Student boarded', 'In transit'].includes(j.journeyStatus),
        ).length,
        fill: '#177e70',
      },
      {
        stage: 'Gate hold',
        fullName: 'School geofence reached',
        subtitle: 'Awaiting manual disembark confirmation',
        count: journeys.filter(j => j.journeyStatus === 'School geofence reached').length,
        fill: '#2563eb',
      },
      {
        stage: 'Completed',
        fullName: 'Disembarked / Handover',
        subtitle: 'Safely verified by staff',
        count: journeys.filter(j =>
          ['Student disembarked', 'School handover confirmed', 'Journey completed'].includes(
            j.journeyStatus,
          ),
        ).length,
        fill: '#16a34a',
      },
      {
        stage: 'Absent',
        fullName: 'Absent / Exception',
        subtitle: 'Marked absent or exception logged',
        count: journeys.filter(j =>
          ['Absent', 'Exception'].includes(j.journeyStatus),
        ).length,
        fill: '#dc2626',
      },
    ]
  }, [workspace.journeys])

  const pickupSummary = useMemo(() => {
    const allEvents = workspace.journeys.flatMap(j => j.attendanceEvents)
    const verifiedPickups = allEvents.filter(e => e.eventType === 'BOARDING').length
    const verifiedDropoffs = allEvents.filter(
      e => e.eventType === 'DISEMBARKING' || e.eventType === 'HANDOVER',
    ).length
    const awaitingAction = workspace.journeys.filter(j =>
      ['Pickup scheduled', 'Bus approaching', 'School geofence reached'].includes(
        j.journeyStatus,
      ),
    ).length
    return {
      verifiedPickups,
      verifiedDropoffs,
      awaitingAction,
    }
  }, [workspace.journeys])

  return (
    <div className="overview-analytics-grid">
      <section className="panel analytics-panel">
        <div className="panel-heading analytics-panel-head">
          <div>
            <div className="section-kicker">TRIP &amp; ROUTE PERFORMANCE</div>
            <h2>Trip Execution &amp; Seat Utilisation</h2>
            <p>Active, scheduled, and completed runs against vehicle capacity.</p>
          </div>
          <div className="analytics-head-actions">
            <div className="segmented-tabs" role="group" aria-label="Filter trips by direction">
              <button
                type="button"
                className={directionFilter === 'ALL' ? 'active' : ''}
                onClick={() => setDirectionFilter('ALL')}
              >
                All
              </button>
              <button
                type="button"
                className={directionFilter === 'MORNING' ? 'active' : ''}
                onClick={() => setDirectionFilter('MORNING')}
              >
                Morning
              </button>
              <button
                type="button"
                className={directionFilter === 'AFTERNOON' ? 'active' : ''}
                onClick={() => setDirectionFilter('AFTERNOON')}
              >
                Afternoon
              </button>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => navigate('Trip management')}
            >
              Trip management <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="analytics-kpi-strip">
          <div>
            <span>Active / Completed</span>
            <strong>
              {tripSummary.activeOrDone} / {tripSummary.total}
            </strong>
          </div>
          <div>
            <span>Seat utilisation</span>
            <strong>{tripSummary.utilisationPct}%</strong>
          </div>
          <div>
            <span>On-route compliance</span>
            <strong>{tripSummary.compliancePct}%</strong>
          </div>
        </div>

        <div className="overview-chart-box">
          {!mounted ? (
            <div className="chart-loading-skeleton" />
          ) : tripChartData.length === 0 ? (
            <div className="chart-empty-state">
              <p>No trips found for {directionFilter.toLowerCase()} schedules.</p>
              <button
                type="button"
                className="outline-button trip-mini-btn"
                onClick={() => navigate('Trip management')}
              >
                Schedule a trip
              </button>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={tripChartData}
                margin={{ top: 10, right: 14, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e3eae7" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={{ stroke: '#e3eae7' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: 11, paddingTop: 6 }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar
                  dataKey="completed"
                  name="Completed"
                  stackId="students"
                  fill="#16a34a"
                  radius={[0, 0, 0, 0]}
                  barSize={26}
                />
                <Bar
                  dataKey="boarded"
                  name="On board"
                  stackId="students"
                  fill="#177e70"
                  radius={[0, 0, 0, 0]}
                  barSize={26}
                />
                <Bar
                  dataKey="waiting"
                  name="Scheduled / Waiting"
                  stackId="students"
                  fill="#cbd5d1"
                  radius={[4, 4, 0, 0]}
                  barSize={26}
                />
                <Line
                  type="monotone"
                  dataKey="capacity"
                  name="Bus capacity"
                  stroke="#0f766e"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3, fill: '#0f766e' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="panel analytics-panel">
        <div className="panel-heading analytics-panel-head">
          <div>
            <div className="section-kicker">PICKUP &amp; DROP-OFF ANALYSIS</div>
            <h2>Station Verification &amp; Journey Funnel</h2>
            <p>Human-confirmed boarding, disembarking, and geofence holds.</p>
          </div>
          <div className="analytics-head-actions">
            <div className="segmented-tabs" role="group" aria-label="Switch pickup analysis view">
              <button
                type="button"
                className={pickupView === 'stations' ? 'active' : ''}
                onClick={() => setPickupView('stations')}
              >
                By station
              </button>
              <button
                type="button"
                className={pickupView === 'funnel' ? 'active' : ''}
                onClick={() => setPickupView('funnel')}
              >
                Journey funnel
              </button>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => navigate('Student journeys')}
            >
              Student journeys <ArrowRight size={15} />
            </button>
          </div>
        </div>

        <div className="analytics-kpi-strip">
          <div>
            <span>Verified pickups</span>
            <strong>{pickupSummary.verifiedPickups}</strong>
          </div>
          <div>
            <span>Verified drop-offs</span>
            <strong>{pickupSummary.verifiedDropoffs}</strong>
          </div>
          <div>
            <span>Awaiting verification</span>
            <strong>{pickupSummary.awaitingAction}</strong>
          </div>
        </div>

        <div className="overview-chart-box">
          {!mounted ? (
            <div className="chart-loading-skeleton" />
          ) : pickupView === 'stations' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stationChartData}
                margin={{ top: 10, right: 14, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e3eae7" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={{ stroke: '#e3eae7' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Legend
                  wrapperStyle={{ fontSize: 11, paddingTop: 6 }}
                  iconType="circle"
                  iconSize={8}
                />
                <Bar
                  dataKey="delivered"
                  name="Completed / Handover"
                  stackId="station"
                  fill="#16a34a"
                  barSize={24}
                />
                <Bar
                  dataKey="onboard"
                  name="Boarded / In transit"
                  stackId="station"
                  fill="#177e70"
                  barSize={24}
                />
                <Bar
                  dataKey="waiting"
                  name="Waiting / Approaching"
                  stackId="station"
                  fill="#d97706"
                  barSize={24}
                />
                <Bar
                  dataKey="exceptions"
                  name="Absent / Exception"
                  stackId="station"
                  fill="#dc2626"
                  radius={[4, 4, 0, 0]}
                  barSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={funnelChartData}
                margin={{ top: 10, right: 14, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e3eae7" vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={{ stroke: '#e3eae7' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#6d817c', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="count" name="Students" radius={[5, 5, 0, 0]} barSize={30}>
                  {funnelChartData.map(entry => (
                    <Cell key={entry.stage} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  )
}
