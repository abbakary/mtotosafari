'use client'

import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Plus,
  Search,
  Send,
  ShieldCheck,
  UserRoundPlus,
} from 'lucide-react'
import { MapboxMap } from './mapbox-map'
import { StudentProfile } from './student-profile'
import { StudentImport } from './student-import'
import { LiveCommandCentre } from './live-command-centre'
import { RouteBuilder } from './route-builder'
import { MatronConsole } from './matron-console'
import { DriverConsole } from './driver-console'
import { ParentPortal } from './parent-portal'
import { TripPlayback } from './trip-playback'
import { GeofencesView, ReportsView, SettingsView } from './reports-and-settings'
import { IncidentsManager } from './incidents-manager'
import { TripManagement } from './trip-management'
import { NotificationsCenter } from './notifications-center'
import { newId, workspaceToDemoData, type Collection, type DemoData, type DemoRecord } from '@/lib/demo-data'
import type { StationType, WorkspaceSnapshot } from '@/lib/types'
import type { Section } from './transport-dashboard'

type Field = {
  key: string
  label: string
  type?: string
  options?: string[]
  collection?: Collection
  required?: boolean
}
type Definition = {
  description: string
  singular: string
  collection: Collection
  fields: Field[]
  columns: string[]
  location?: boolean
}
const status: Field = { key: 'status', label: 'Status', options: ['Active', 'Inactive'] }
const definitions: Partial<Record<Section, Definition>> = {
  'Students': {
    description: 'Manage student profiles, transport assignments and family links.',
    singular: 'student',
    collection: 'students',
    columns: ['Admission no.', 'Campus', 'Grade', 'Parent / guardian'],
    fields: [
      { key: 'name', label: 'Full name', required: true },
      { key: 'admission', label: 'Admission / student ID', required: true },
      { key: 'dob', label: 'Date of birth', type: 'date' },
      { key: 'gender', label: 'Gender', options: ['Female', 'Male', 'Another identity', 'Prefer not to say'] },
      { key: 'campus', label: 'School / campus', collection: 'campuses' },
      { key: 'grade', label: 'Class / grade', options: ['Pre-primary', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Other'] },
      { key: 'pickup', label: 'Pickup station', collection: 'stations' },
      { key: 'dropoff', label: 'Drop-off station', collection: 'stations' },
      { key: 'route', label: 'Assigned route', collection: 'routes' },
      { key: 'vehicle', label: 'Assigned vehicle', collection: 'vehicles' },
      { key: 'notes', label: 'Support or safety notes' },
      status,
    ],
  },
  'Parents & guardians': {
    description: 'Manage guardian contacts, SMS/email alert preferences, and parent portal credentials.',
    singular: 'parent / guardian',
    collection: 'parents',
    columns: ['Phone', 'Email', 'Linked students', 'Portal access'],
    fields: [
      { key: 'name', label: 'Full name', required: true },
      { key: 'phone', label: 'Phone number', type: 'tel', required: true },
      { key: 'email', label: 'Email address', type: 'email' },
      { key: 'relationship', label: 'Relationship', options: ['Mother', 'Father', 'Guardian', 'Other'] },
      { key: 'smsAlerts', label: 'SMS alerts', options: ['Enabled', 'Paused'] },
      { key: 'emailAlerts', label: 'Email alerts', options: ['Enabled', 'Paused'] },
      { key: 'accountStatus', label: 'Portal status', options: ['Pending activation', 'Invited', 'Active'] },
    ],
  },
  'Schools & campuses': {
    description: 'Manage school and campus locations and automatic campus geofences.',
    singular: 'campus',
    collection: 'campuses',
    columns: ['Address', 'Region', 'Geofence', 'Status'],
    location: true,
    fields: [
      { key: 'name', label: 'School / campus name', required: true },
      { key: 'school', label: 'School name' },
      { key: 'address', label: 'Address' },
      { key: 'region', label: 'Region' },
      { key: 'district', label: 'District' },
      { key: 'ward', label: 'Ward' },
      { key: 'radius', label: 'Geofence radius (metres)', type: 'number' },
      { key: 'description', label: 'Campus description' },
      status,
    ],
  },
  'Stations': {
    description: 'Central geographic station database shared across routes, trips, matrons, and parents.',
    singular: 'station',
    collection: 'stations',
    columns: ['Code', 'Type', 'Reused on routes', 'Status'],
    location: true,
    fields: [
      { key: 'name', label: 'Station name', required: true },
      { key: 'code', label: 'Station code' },
      {
        key: 'type',
        label: 'Station type',
        options: [
          'PICKUP',
          'DROPOFF',
          'BOTH',
          'SCHOOL',
          'TRANSFER_POINT',
          'HOLIDAY_COLLECTION_POINT',
          'SPECIAL_DESTINATION',
        ],
      },
      { key: 'campus', label: 'School / campus', collection: 'campuses' },
      { key: 'address', label: 'Address' },
      { key: 'radius', label: 'Geofence radius (metres)', type: 'number' },
      { key: 'description', label: 'Description' },
      { key: 'instructions', label: 'Safety instructions' },
      status,
    ],
  },
  'Vehicles': {
    description: 'Keep your fleet and GPS sources organised across active trips.',
    singular: 'vehicle',
    collection: 'vehicles',
    columns: ['Vehicle name', 'Capacity', 'GPS source', 'Status'],
    fields: [
      { key: 'name', label: 'Registration number', required: true },
      { key: 'vehicleName', label: 'Vehicle name' },
      { key: 'capacity', label: 'Seating capacity', type: 'number' },
      { key: 'gps', label: 'GPS source', options: ['Driver phone', 'GPS device', 'Not assigned'] },
      status,
    ],
  },
  'Staff': {
    description: 'Manage drivers, matrons, patrons, and transport officers.',
    singular: 'staff member',
    collection: 'staff',
    columns: ['Role', 'Phone', 'Status', ''],
    fields: [
      { key: 'name', label: 'Full name', required: true },
      { key: 'role', label: 'Role', options: ['Driver', 'Matron', 'Patron', 'Transport officer'] },
      { key: 'phone', label: 'Phone number', type: 'tel' },
      status,
    ],
  },
  'Student journeys': {
    description: 'Individual student journey records tracked separately from vehicle GPS.',
    singular: 'journey',
    collection: 'journeys',
    columns: ['Trip', 'Pickup', 'Vehicle', 'Journey status'],
    fields: [
      { key: 'name', label: 'Student', collection: 'students', required: true },
      { key: 'trip', label: 'Trip', collection: 'trips' },
      { key: 'pickup', label: 'Pickup station', collection: 'stations' },
      { key: 'destination', label: 'Destination', collection: 'campuses' },
      { key: 'status', label: 'Journey status', options: ['Pickup scheduled', 'Bus approaching', 'Student boarded', 'In transit', 'School geofence reached', 'Student disembarked', 'School handover confirmed', 'Journey completed'] },
      { key: 'confirmation', label: 'Confirmation note' },
    ],
  },
}

function relationValue(
  record: DemoRecord,
  section: Section,
  data: DemoData,
  workspace: WorkspaceSnapshot,
) {
  if (section === 'Students') {
    return [
      record.admission,
      record.campus,
      record.grade,
      data.parents.find(p => p.id === record.parentId)?.name,
    ]
  }
  if (section === 'Parents & guardians') {
    return [
      record.phone,
      record.email,
      String(data.students.filter(s => s.parentId === record.id).length),
      record.accountStatus,
    ]
  }
  if (section === 'Schools & campuses') {
    return [
      record.address,
      record.region,
      record.radius ? `${record.radius} m` : '',
      record.status,
    ]
  }
  if (section === 'Stations') {
    const routeCount = workspace.routes.filter(r =>
      r.orderedStationIds.includes(record.id),
    ).length
    return [
      record.code,
      record.type,
      `${routeCount} ${routeCount === 1 ? 'route' : 'routes'}`,
      record.status,
    ]
  }
  if (section === 'Vehicles') {
    return [record.vehicleName, record.capacity, record.gps, record.status]
  }
  if (section === 'Staff') return [record.role, record.phone, record.status, '']
  return [record.trip, record.pickup, record.vehicle, record.status]
}

function FieldInput({
  field,
  value,
  onChange,
  data,
}: {
  field: Field
  value: string
  onChange: (value: string) => void
  data: DemoData
}) {
  const options = field.collection ? data[field.collection].map(item => item.name) : field.options
  return (
    <label>
      <span>
        {field.label}
        {field.required && <span className="required"> *</span>}
      </span>
      {options ? (
        <select
          value={value}
          required={field.required}
          onChange={e => onChange(e.target.value)}
        >
          <option value="">Select {field.label.toLowerCase()}</option>
          {options.map(option => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <input
          type={field.type || 'text'}
          value={value}
          required={field.required}
          onChange={e => onChange(e.target.value)}
          placeholder={`Enter ${field.label.toLowerCase()}`}
        />
      )}
    </label>
  )
}

function RecordForm({
  section,
  definition,
  data,
  initial,
  onCancel,
  onSave,
}: {
  section: Section
  definition: Definition
  data: DemoData
  initial?: DemoRecord
  onCancel: () => void
  onSave: (record: DemoRecord, parent?: DemoRecord, station?: DemoRecord) => Promise<void>
}) {
  const hasPickupLocation = section === 'Students'
  const initialStation = hasPickupLocation
    ? data.stations.find(station => station.name === initial?.pickup)
    : undefined
  const initialLatitude = initial?.pickupLatitude || initialStation?.latitude || ''
  const initialLongitude = initial?.pickupLongitude || initialStation?.longitude || ''
  const [values, setValues] = useState<Record<string, string>>({
    ...initial,
    ...(hasPickupLocation
      ? { pickupLatitude: initialLatitude, pickupLongitude: initialLongitude }
      : {}),
  })
  const [parentMode, setParentMode] = useState(initial?.parentId ? 'existing' : 'new')
  const [parent, setParent] = useState<Record<string, string>>({})
  const [newPickup, setNewPickup] = useState(false)
  const [newPickupName, setNewPickupName] = useState('')
  const [pickupError, setPickupError] = useState('')
  const [saving, setSaving] = useState(false)
  const [mapPoint, setMapPoint] = useState(
    initialLatitude && initialLongitude
      ? { latitude: Number(initialLatitude), longitude: Number(initialLongitude) }
      : undefined,
  )
  const [mapVersion, setMapVersion] = useState(0)

  const set = (key: string, value: string) => setValues(prev => ({ ...prev, [key]: value }))
  const setParentField = (key: string, value: string) =>
    setParent(prev => ({ ...prev, [key]: value }))

  function selectPickup(name: string) {
    const station = data.stations.find(item => item.name === name)
    const latitude = station?.latitude || ''
    const longitude = station?.longitude || ''
    setNewPickup(name === '__new')
    setPickupError('')
    setValues(prev => ({
      ...prev,
      pickup: name === '__new' ? '' : name,
      pickupLatitude: latitude,
      pickupLongitude: longitude,
      pickupAddress: station?.address || '',
    }))
    setMapPoint(
      latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : undefined,
    )
    setMapVersion(version => version + 1)
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (section === 'Students' && parentMode === 'existing' && !values.parentId) return
    const latitude = Number(values.pickupLatitude)
    const longitude = Number(values.pickupLongitude)
    const hasCoordinates = Boolean(
      values.pickupLatitude?.trim() && values.pickupLongitude?.trim(),
    )
    if (
      hasPickupLocation &&
      ((newPickup && !hasCoordinates) ||
        Boolean(values.pickupLatitude?.trim()) !== Boolean(values.pickupLongitude?.trim()) ||
        (hasCoordinates &&
          (!Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180)))
    ) {
      setPickupError('Enter valid latitude and longitude, or choose a point on the map.')
      return
    }
    if (newPickup && !newPickupName.trim()) {
      setPickupError('Enter a name for the new pickup station.')
      return
    }
    if (
      newPickup &&
      data.stations.some(
        station => station.name.toLowerCase() === newPickupName.trim().toLowerCase(),
      )
    ) {
      setPickupError('A station with this name already exists. Choose it from the list.')
      return
    }

    const newParent =
      section === 'Students' && parentMode === 'new'
        ? {
            id: newId(),
            name: parent.name,
            phone: parent.phone,
            email: parent.email || '',
            relationship: parent.relationship || 'Guardian',
            accountStatus: 'Pending activation',
          }
        : undefined
    const station =
      hasPickupLocation && newPickup
        ? {
            id: newId(),
            name: newPickupName.trim(),
            latitude: values.pickupLatitude,
            longitude: values.pickupLongitude,
            address: values.pickupAddress || '',
            type: 'PICKUP',
            status: 'Active',
          }
        : undefined

    const record: DemoRecord = {
      ...values,
      id: initial?.id || '',
      name: values.name || '',
      ...(station ? { pickup: station.name } : {}),
      ...(newParent ? { parentId: newParent.id } : {}),
    }

    setSaving(true)
    try {
      await onSave(record, newParent, station)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="form-breadcrumb">
        <button type="button" onClick={onCancel}>
          <ArrowLeft size={16} /> Back to {section.toLowerCase()}
        </button>
      </div>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> {section.toUpperCase()}
          </div>
          <h1>
            {initial ? 'Edit' : 'Add'} {definition.singular}
          </h1>
          <p>Saved directly to the central Go Drop database and shared across all modules.</p>
        </div>
      </div>
      <form className="full-form" onSubmit={submit}>
        <section className="form-section">
          <div className="form-section-title">
            <div>
              <h2>
                {section === 'Students'
                  ? 'Student profile & transport'
                  : `${definition.singular[0].toUpperCase()}${definition.singular.slice(1)} details`}
              </h2>
              <p>Fields marked with an asterisk are required.</p>
            </div>
            <span className="form-badge">CENTRAL DB</span>
          </div>
          <div className="form-grid">
            {definition.fields.map(field =>
              hasPickupLocation && field.key === 'pickup' ? (
                <div className="pickup-choice" key={field.key}>
                  <label>
                    <span>Pickup station</span>
                    <select
                      value={newPickup ? '__new' : values.pickup || ''}
                      onChange={event => selectPickup(event.target.value)}
                    >
                      <option value="">Select pickup station</option>
                      {data.stations.map(station => (
                        <option key={station.id} value={station.name}>
                          {station.name}
                        </option>
                      ))}
                      <option value="__new">+ Register new central station…</option>
                    </select>
                  </label>
                  {newPickup && (
                    <label>
                      <span>
                        New pickup station name <span className="required">*</span>
                      </span>
                      <input
                        required
                        value={newPickupName}
                        onChange={event => setNewPickupName(event.target.value)}
                        placeholder="New pickup station name"
                      />
                    </label>
                  )}
                </div>
              ) : (
                <FieldInput
                  key={field.key}
                  field={field}
                  value={values[field.key] || ''}
                  onChange={value => set(field.key, value)}
                  data={data}
                />
              ),
            )}
          </div>
        </section>

        {section === 'Students' && (
          <section className="form-section">
            <div className="form-section-title">
              <div>
                <h2>Parent / guardian link</h2>
                <p>Link an existing guardian or create a parent profile for this student.</p>
              </div>
            </div>
            <div className="parent-choice">
              <label>
                <input
                  type="radio"
                  name="parentMode"
                  checked={parentMode === 'existing'}
                  onChange={() => setParentMode('existing')}
                />{' '}
                Link existing parent
              </label>
              <label>
                <input
                  type="radio"
                  name="parentMode"
                  checked={parentMode === 'new'}
                  onChange={() => setParentMode('new')}
                />{' '}
                Create parent profile
              </label>
            </div>
            {parentMode === 'existing' ? (
              <div className="form-grid">
                <label>
                  <span>
                    Parent / guardian <span className="required">*</span>
                  </span>
                  <select
                    required
                    value={values.parentId || ''}
                    onChange={e => set('parentId', e.target.value)}
                  >
                    <option value="">Select a parent or guardian</option>
                    {data.parents.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.phone ? `— ${p.phone}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="inline-hint">
                  A parent can be linked to multiple students. Select the same parent on each student profile.
                </div>
              </div>
            ) : (
              <div className="form-grid">
                <label>
                  <span>
                    Parent / guardian full name <span className="required">*</span>
                  </span>
                  <input
                    required
                    value={parent.name || ''}
                    onChange={e => setParentField('name', e.target.value)}
                    placeholder="Enter guardian name"
                  />
                </label>
                <label>
                  <span>
                    Phone number <span className="required">*</span>
                  </span>
                  <input
                    required
                    type="tel"
                    value={parent.phone || ''}
                    onChange={e => setParentField('phone', e.target.value)}
                    placeholder="Enter phone number"
                  />
                </label>
                <label>
                  Email address
                  <input
                    type="email"
                    value={parent.email || ''}
                    onChange={e => setParentField('email', e.target.value)}
                    placeholder="Enter email address"
                  />
                </label>
                <label>
                  Relationship
                  <select
                    value={parent.relationship || ''}
                    onChange={e => setParentField('relationship', e.target.value)}
                  >
                    <option value="">Select relationship</option>
                    <option>Mother</option>
                    <option>Father</option>
                    <option>Guardian</option>
                    <option>Other</option>
                  </select>
                </label>
              </div>
            )}
            <div className="account-explainer">
              <UserRoundPlus size={19} />
              <div>
                <strong>Role-scoped parent tracking</strong>
                <p>
                  Linked parents immediately gain access to monitor only their assigned children&apos;s vehicle, pickup station, and verified journey milestones in the Parent Portal.
                </p>
              </div>
            </div>
          </section>
        )}

        {hasPickupLocation && (
          <section className="form-section">
            <div className="form-section-title">
              <div>
                <h2>Pickup location</h2>
                <p>
                  Search Mapbox, click the map, or drag the pin. If creating a new station, these coordinates register it centrally for all routes.
                </p>
              </div>
            </div>
            <MapboxMap
              key={mapVersion}
              selectable
              initialPoint={mapPoint}
              onSelect={point => {
                setPickupError('')
                setValues(prev => ({
                  ...prev,
                  pickupLatitude: point.latitude.toFixed(6),
                  pickupLongitude: point.longitude.toFixed(6),
                  pickupAddress: point.address || '',
                }))
              }}
            />
            <div className="form-grid location-fields">
              <label>
                Pickup latitude
                <input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  value={values.pickupLatitude || ''}
                  onChange={event =>
                    setValues(prev => ({
                      ...prev,
                      pickupLatitude: event.target.value,
                      pickupAddress: '',
                    }))
                  }
                  placeholder="e.g. -6.769700"
                />
              </label>
              <label>
                Pickup longitude
                <input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  value={values.pickupLongitude || ''}
                  onChange={event =>
                    setValues(prev => ({
                      ...prev,
                      pickupLongitude: event.target.value,
                      pickupAddress: '',
                    }))
                  }
                  placeholder="e.g. 39.232800"
                />
              </label>
            </div>
            <div className="pickup-map-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() => {
                  const lat = Number(values.pickupLatitude)
                  const lng = Number(values.pickupLongitude)
                  if (
                    !values.pickupLatitude?.trim() ||
                    !values.pickupLongitude?.trim() ||
                    !Number.isFinite(lat) ||
                    !Number.isFinite(lng) ||
                    Math.abs(lat) > 90 ||
                    Math.abs(lng) > 180
                  ) {
                    setPickupError('Enter valid latitude and longitude to show the location on the map.')
                    return
                  }
                  setPickupError('')
                  setMapPoint({ latitude: lat, longitude: lng })
                  setMapVersion(version => version + 1)
                }}
              >
                Show coordinates on map
              </button>
              {pickupError && <p role="alert">{pickupError}</p>}
            </div>
          </section>
        )}

        {definition.location && (
          <section className="form-section">
            <div className="form-section-title">
              <div>
                <h2>Location on Mapbox</h2>
                <p>Search for a place, click the map, or drag the marker to adjust coordinates.</p>
              </div>
            </div>
            <MapboxMap
              selectable
              initialPoint={
                initial?.latitude &&
                initial?.longitude &&
                Number.isFinite(Number(initial.latitude)) &&
                Number.isFinite(Number(initial.longitude))
                  ? {
                      latitude: Number(initial.latitude),
                      longitude: Number(initial.longitude),
                    }
                  : undefined
              }
              onSelect={point =>
                setValues(prev => ({
                  ...prev,
                  latitude: point.latitude.toFixed(6),
                  longitude: point.longitude.toFixed(6),
                  ...(point.address ? { address: point.address } : {}),
                }))
              }
            />
            <div className="form-grid location-fields">
              <label>
                Latitude
                <input value={values.latitude || ''} readOnly placeholder="Select from map" />
              </label>
              <label>
                Longitude
                <input value={values.longitude || ''} readOnly placeholder="Select from map" />
              </label>
            </div>
          </section>
        )}

        <div className="form-actions">
          <button type="button" className="outline-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save changes' : `Save ${definition.singular}`}
          </button>
        </div>
      </form>
    </>
  )
}

export function ManagementPage({
  section,
  workspace,
  offlineMode,
  onToggleOffline,
  onRefresh,
  navigate,
}: {
  section: Exclude<Section, 'Overview'>
  workspace: WorkspaceSnapshot
  offlineMode: boolean
  onToggleOffline: (next: boolean) => void
  onRefresh: () => Promise<void>
  navigate: (section: Section) => void
}) {
  const [mode, setMode] = useState<'list' | 'form' | 'view' | 'import'>('list')
  const [selected, setSelected] = useState<DemoRecord | undefined>()
  const [query, setQuery] = useState('')
  const [customPasscode, setCustomPasscode] = useState('')
  const [issuingCreds, setIssuingCreds] = useState(false)
  const [credError, setCredError] = useState('')
  const [issuedResult, setIssuedResult] = useState<{
    parentId: string
    temporaryPasscode: string
    sentCount: number
  } | null>(null)

  const data = workspaceToDemoData(workspace)

  // Specialized interactive views
  if (section === 'Live tracking') {
    return (
      <LiveCommandCentre
        workspace={workspace}
        onRefresh={onRefresh}
        onNavigateTrip={() => navigate('Trip management')}
      />
    )
  }
  if (section === 'Trip management') {
    return (
      <TripManagement
        workspace={workspace}
        onRefresh={onRefresh}
        navigate={navigate}
      />
    )
  }
  if (section === 'Routes') {
    return <RouteBuilder workspace={workspace} onSaved={onRefresh} />
  }
  if (section === 'Matron & attendance') {
    return (
      <MatronConsole
        workspace={workspace}
        offlineMode={offlineMode}
        onToggleOffline={onToggleOffline}
        onRefresh={onRefresh}
      />
    )
  }
  if (section === 'Driver console') {
    return <DriverConsole workspace={workspace} onRefresh={onRefresh} />
  }
  if (section === 'Parent portal') {
    return <ParentPortal allParents={workspace.parents} />
  }
  if (section === 'Trip playback') {
    return <TripPlayback workspace={workspace} />
  }
  if (section === 'Geofences') {
    return <GeofencesView workspace={workspace} onRefresh={onRefresh} />
  }
  if (section === 'Safety & incidents') {
    return <IncidentsManager workspace={workspace} onRefresh={onRefresh} />
  }
  if (section === 'Notifications & alerts') {
    return (
      <NotificationsCenter
        workspace={workspace}
        onRefresh={onRefresh}
        navigate={navigate}
      />
    )
  }
  if (section === 'Reports') {
    return <ReportsView workspace={workspace} />
  }
  if (section === 'Settings') {
    return <SettingsView workspace={workspace} />
  }

  const definition = definitions[section]
  if (!definition) return null

  const reset = () => {
    setMode('list')
    setSelected(undefined)
    window.scrollTo({ top: 0 })
  }

  async function persistRecord(
    record: DemoRecord,
    parent?: DemoRecord,
    newStation?: DemoRecord,
  ) {
    const isEdit = Boolean(selected?.id)

    if (section === 'Stations') {
      const campus = workspace.campuses.find(c => c.name === record.campus)
      await fetch('/api/v1/stations', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: isEdit ? selected!.id : undefined,
          name: record.name,
          code: record.code,
          stationType: (record.type || 'BOTH') as StationType,
          campusId: campus?.id || workspace.campuses[0]?.id,
          address: record.address,
          latitude: Number(record.latitude || -6.7697),
          longitude: Number(record.longitude || 39.2328),
          geofenceRadius: Number(record.radius || 150),
          description: record.description,
          safetyInstructions: record.instructions,
          status: record.status || 'Active',
        }),
      })
    } else if (section === 'Schools & campuses') {
      await fetch('/api/v1/campuses', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: isEdit ? selected!.id : undefined,
          name: record.name,
          schoolName: record.school || workspace.schoolName,
          address: record.address,
          region: record.region,
          district: record.district,
          ward: record.ward,
          latitude: Number(record.latitude || -6.7732),
          longitude: Number(record.longitude || 39.2583),
          geofenceRadius: Number(record.radius || 200),
          description: record.description,
          status: record.status || 'Active',
        }),
      })
    } else if (section === 'Students') {
      let pickupStationId =
        workspace.stations.find(s => s.name === record.pickup)?.id || ''
      if (newStation) {
        const stRes = await fetch('/api/v1/stations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: newStation.name,
            latitude: Number(newStation.latitude),
            longitude: Number(newStation.longitude),
            address: newStation.address,
            stationType: 'PICKUP',
            status: 'Active',
          }),
        })
        const stJson = await stRes.json()
        pickupStationId = stJson.station?.id || pickupStationId
      }

      const campus = workspace.campuses.find(c => c.name === record.campus)
      const dropoff = workspace.stations.find(s => s.name === record.dropoff)
      const route = workspace.routes.find(r => r.name === record.route)
      const vehicle = workspace.vehicles.find(v => v.registrationNumber === record.vehicle)

      await fetch('/api/v1/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: 'student',
          record: {
            id: isEdit ? selected!.id : undefined,
            name: record.name,
            admission: record.admission,
            dob: record.dob,
            gender: record.gender,
            campusId: campus?.id || '',
            grade: record.grade,
            parentId: record.parentId || '',
            pickupStationId,
            dropoffStationId: dropoff?.id || pickupStationId,
            routeId: route?.id || '',
            vehicleId: vehicle?.id || '',
            pickupLatitude: record.pickupLatitude ? Number(record.pickupLatitude) : undefined,
            pickupLongitude: record.pickupLongitude ? Number(record.pickupLongitude) : undefined,
            pickupAddress: record.pickupAddress,
            notes: record.notes,
            status: record.status || 'Active',
          },
          parent: parent
            ? {
                name: parent.name,
                phone: parent.phone,
                email: parent.email,
                relationship: parent.relationship,
              }
            : undefined,
        }),
      })
    } else if (section === 'Parents & guardians') {
      await fetch('/api/v1/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: 'parent',
          record: {
            id: isEdit ? selected!.id : undefined,
            name: record.name,
            phone: record.phone,
            email: record.email,
            relationship: record.relationship,
            accountStatus: record.accountStatus || 'Pending activation',
            smsEnabled: record.smsAlerts !== 'Paused',
            emailEnabled: record.emailAlerts !== 'Paused',
          },
        }),
      })
    } else if (section === 'Staff') {
      await fetch('/api/v1/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: 'staff',
          record: {
            id: isEdit ? selected!.id : undefined,
            name: record.name,
            role: record.role,
            phone: record.phone,
            status: record.status || 'Active',
          },
        }),
      })
    } else if (section === 'Vehicles') {
      await fetch('/api/v1/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: 'vehicle',
          record: {
            id: isEdit ? selected!.id : undefined,
            registrationNumber: record.name,
            vehicleName: record.vehicleName,
            seatingCapacity: Number(record.capacity || 30),
            gpsSource: record.gps || 'Driver phone',
            status: record.status || 'Active',
          },
        }),
      })
    }

    await onRefresh()
    reset()
  }

  if (mode === 'form') {
    return (
      <RecordForm
        key={selected?.id || 'new'}
        section={section}
        definition={definition}
        data={data}
        initial={selected}
        onCancel={reset}
        onSave={persistRecord}
      />
    )
  }

  if (section === 'Students' && mode === 'import') {
    return (
      <StudentImport
        data={data}
        setData={() => {
          // Handled via central backend refresh
        }}
        onPersistRows={async rows => {
          const payloadRows = rows.map(row => {
            const campus = workspace.campuses.find(c => c.name === row.campus)
            const pickup = workspace.stations.find(s => s.name === row.pickup)
            const dropoff = workspace.stations.find(s => s.name === row.dropoff)
            const route = workspace.routes.find(r => r.name === row.route)
            const vehicle = workspace.vehicles.find(v => v.registrationNumber === row.vehicle)
            return {
              record: {
                name: row.name,
                admission: row.admission,
                dob: row.dob,
                gender: row.gender,
                campusId: campus?.id || '',
                grade: row.grade,
                pickupStationId: pickup?.id || '',
                dropoffStationId: dropoff?.id || '',
                routeId: route?.id || '',
                vehicleId: vehicle?.id || '',
                pickupLatitude: row.pickupLatitude ? Number(row.pickupLatitude) : undefined,
                pickupLongitude: row.pickupLongitude ? Number(row.pickupLongitude) : undefined,
                notes: row.notes,
                status: row.status || 'Active',
              },
              parent: {
                name: row.guardianName,
                phone: row.guardianPhone,
                email: row.guardianEmail,
                relationship: row.guardianRelationship || 'Guardian',
              },
            }
          })
          await fetch('/api/v1/entities', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entityType: 'students_import', rows: payloadRows }),
          })
          await onRefresh()
        }}
        onBack={reset}
      />
    )
  }

  if (section === 'Students' && mode === 'view' && selected) {
    return (
      <StudentProfile
        student={selected}
        data={data}
        onBack={reset}
        onEdit={() => setMode('form')}
      />
    )
  }

  if (mode === 'view' && selected) {
    const fullJourney =
      section === 'Student journeys'
        ? workspace.journeys.find(j => j.id === selected.id)
        : undefined
    return (
      <>
        <div className="form-breadcrumb">
          <button type="button" onClick={reset}>
            <ArrowLeft size={16} /> Back to {section.toLowerCase()}
          </button>
        </div>
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              <span className="eyebrow-line" /> CENTRAL RECORD
            </div>
            <h1>{selected.name}</h1>
            <p>Stored in the central Go Drop geographic &amp; operational database.</p>
          </div>
          {section !== 'Student journeys' && (
            <button
              type="button"
              className="primary-button"
              onClick={() => setMode('form')}
            >
              Edit {definition.singular}
            </button>
          )}
        </div>
        <section className="panel detail-panel">
          <h2>Details</h2>
          <dl className="detail-grid">
            {definition.fields.map(field => (
              <div key={field.key}>
                <dt>{field.label}</dt>
                <dd>{selected[field.key] || '—'}</dd>
              </div>
            ))}
            {definition.location && (
              <>
                <div>
                  <dt>Latitude</dt>
                  <dd>{selected.latitude || '—'}</dd>
                </div>
                <div>
                  <dt>Longitude</dt>
                  <dd>{selected.longitude || '—'}</dd>
                </div>
              </>
            )}
            {section === 'Parents & guardians' && (
              <div>
                <dt>Linked students</dt>
                <dd>
                  {data.students
                    .filter(s => s.parentId === selected.id)
                    .map(s => s.name)
                    .join(', ') || 'None'}
                </dd>
              </div>
            )}
          </dl>

          {section === 'Parents & guardians' && (
            <div className="cred-issue-panel">
              <div className="panel-heading">
                <div>
                  <div className="section-kicker">PARENT PORTAL CREDENTIALS &amp; INVITE</div>
                  <h3>Tracking Login Access</h3>
                  <p>
                    Issue or reset a temporary passcode and automatically send portal login instructions via SMS and Email.
                  </p>
                </div>
                <a className="outline-button trip-mini-btn" href="/parent">
                  Open /parent login <ExternalLink size={13} />
                </a>
              </div>
              <div className="form-grid">
                <label>
                  <span>Custom temporary passcode (optional, min 6 chars)</span>
                  <input
                    value={customPasscode}
                    onChange={e => setCustomPasscode(e.target.value)}
                    placeholder="Leave blank to auto-generate secure passcode"
                  />
                </label>
                <div>
                  <dt>Last parent login</dt>
                  <dd>
                    {selected.lastLoginAt
                      ? new Date(selected.lastLoginAt).toLocaleString()
                      : 'Not signed in yet'}
                  </dd>
                </div>
              </div>
              {credError && <p className="import-error">{credError}</p>}
              {issuedResult && issuedResult.parentId === selected.id && (
                <div className="cred-secret-box" role="status">
                  <strong>Credentials issued &amp; invite queued ({issuedResult.sentCount} messages)</strong>
                  <p>
                    Sign-in ID: <strong>{selected.email || selected.phone}</strong> · Temporary passcode:{' '}
                    <code>{issuedResult.temporaryPasscode}</code>
                  </p>
                </div>
              )}
              <div className="heading-button-group">
                <button
                  type="button"
                  className="primary-button"
                  disabled={issuingCreds}
                  onClick={async () => {
                    setCredError('')
                    setIssuingCreds(true)
                    try {
                      const res = await fetch('/api/v1/parents/credentials', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          parentId: selected.id,
                          customPassword: customPasscode.trim() || undefined,
                          sendInvite: true,
                          actor: 'School Admin',
                        }),
                      })
                      const json = await res.json()
                      if (!res.ok) {
                        setCredError(json.error || 'Could not issue credentials.')
                        return
                      }
                      setIssuedResult({
                        parentId: selected.id,
                        temporaryPasscode: json.temporaryPasscode,
                        sentCount: Array.isArray(json.notifications) ? json.notifications.length : 0,
                      })
                      setCustomPasscode('')
                      await onRefresh()
                    } finally {
                      setIssuingCreds(false)
                    }
                  }}
                >
                  <KeyRound size={15} />{' '}
                  {issuingCreds ? 'Issuing…' : 'Issue / reset login & send SMS/Email invite'}
                </button>
                <button
                  type="button"
                  className="outline-button"
                  onClick={() => navigate('Notifications & alerts')}
                >
                  <Send size={14} /> View notification log
                </button>
              </div>
            </div>
          )}

          {fullJourney && (
            <div className="journey-detail-trail">
              <h3>Verified Journey Milestones ({fullJourney.milestones.length})</h3>
              <ul className="timeline-list">
                {fullJourney.milestones.map((m, idx) => (
                  <li key={idx}>
                    <CheckCircle2 size={15} />
                    <div>
                      <strong>{m.status}</strong>
                      <small>
                        {m.actor} · {new Date(m.timestamp).toLocaleString()}
                      </small>
                      {m.note && <p className="timeline-note">{m.note}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </>
    )
  }

  const rows = data[definition.collection].filter(record =>
    Object.values(record).some(value =>
      String(value ?? '').toLowerCase().includes(query.toLowerCase()),
    ),
  )

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" /> TRANSPORT MANAGEMENT
          </div>
          <h1>{section}</h1>
          <p>{definition.description}</p>
        </div>
        <div className="heading-button-group">
          {section === 'Students' && (
            <button
              type="button"
              className="outline-button"
              onClick={() => setMode('import')}
            >
              Import students
            </button>
          )}
          {section === 'Student journeys' && (
            <button
              type="button"
              className="outline-button"
              onClick={() => navigate('Matron & attendance')}
            >
              Open Matron Verification
            </button>
          )}
          {section !== 'Student journeys' && (
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setSelected(undefined)
                setMode('form')
              }}
            >
              <Plus size={17} /> Add {definition.singular}
            </button>
          )}
        </div>
      </div>

      <div className="setup-notice">
        <ShieldCheck size={18} />
        <div>
          <strong>Single source of truth</strong>
          <p>
            Records created or edited here are persisted in the central backend and shared immediately across Routes, Trips, Matron Attendance, Driver Console, and Parent Tracking.
          </p>
        </div>
      </div>

      <section className="panel list-panel">
        <div className="panel-heading">
          <div>
            <div className="section-kicker">CENTRAL REPOSITORY</div>
            <h2>{section}</h2>
            <p>
              {rows.length} {rows.length === 1 ? 'record' : 'records'}
            </p>
          </div>
          <label className="list-search">
            <Search size={16} />
            <span className="sr-only">Search {section}</span>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search records"
            />
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                {definition.columns.map((column, index) => (
                  <th key={index}>{column}</th>
                ))}
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(record => (
                <tr key={record.id}>
                  <td>
                    <strong>{record.name}</strong>
                    <small>{record.id}</small>
                  </td>
                  {relationValue(record, section, data, workspace).map((value, index) => (
                    <td key={index}>{value || '—'}</td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="table-action"
                      onClick={() => {
                        setSelected(record)
                        setCredError('')
                        setCustomPasscode('')
                        setMode('view')
                      }}
                    >
                      View <ArrowRight size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && (
            <div className="list-empty">
              <h3>No records found</h3>
              <p>Try a different search or add a new record.</p>
            </div>
          )}
        </div>
      </section>
      <footer className="footer">
        <span>© Go Drop 2.0 · FJB&apos;s Softech Limited</span>
        <button
          type="button"
          className="text-button"
          onClick={() => navigate('Overview')}
        >
          Back to overview <ArrowRight size={15} />
        </button>
      </footer>
    </>
  )
}
