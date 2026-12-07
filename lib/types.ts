export type UserRole = 'admin' | 'officer' | 'matron' | 'driver' | 'parent'

export type StationType =
  | 'PICKUP'
  | 'DROPOFF'
  | 'BOTH'
  | 'SCHOOL'
  | 'TRANSFER_POINT'
  | 'HOLIDAY_COLLECTION_POINT'
  | 'SPECIAL_DESTINATION'

export type RouteDirection = 'MORNING' | 'AFTERNOON'

export type LocationFreshness = 'LIVE' | 'DELAYED' | 'OFFLINE' | 'UNKNOWN'

export type JourneyMilestoneStatus =
  | 'Pickup scheduled'
  | 'Bus approaching'
  | 'Student boarded'
  | 'In transit'
  | 'School geofence reached'
  | 'Student disembarked'
  | 'School handover confirmed'
  | 'Journey completed'
  | 'Absent'
  | 'Exception'

export type AttendanceEventType =
  | 'BOARDING'
  | 'ABSENCE'
  | 'DISEMBARKING'
  | 'HANDOVER'
  | 'WRONG_STATION'
  | 'WRONG_BUS'
  | 'EMERGENCY_TRANSFER'

export interface GeoLineString {
  type: 'LineString'
  coordinates: [number, number][] // [longitude, latitude]
}

export interface SchoolCampus {
  id: string
  schoolId: string
  schoolName: string
  name: string
  address: string
  region: string
  district: string
  ward: string
  latitude: number
  longitude: number
  geofenceRadius: number
  description: string
  status: 'Active' | 'Inactive' | 'Draft'
}

export interface Station {
  id: string
  schoolId: string
  campusId: string
  name: string
  code: string
  stationType: StationType
  address: string
  latitude: number
  longitude: number
  geofenceRadius: number
  description: string
  safetyInstructions: string
  status: 'Active' | 'Inactive' | 'Draft'
}

export interface RouteVersion {
  id: string
  routeId: string
  versionNumber: number
  orderedStationIds: string[]
  geometry: GeoLineString
  estimatedDistanceMeters: number
  estimatedDurationSeconds: number
  approvedBy: string
  approvedAt: string
}

export interface TransportRoute {
  id: string
  schoolId: string
  campusId: string
  name: string
  direction: RouteDirection
  startStationId: string
  destinationCampusId: string
  orderedStationIds: string[]
  geometry: GeoLineString
  estimatedDistanceMeters: number
  estimatedDurationSeconds: number
  capacityRequirement: number
  version: number
  status: 'Active' | 'Inactive' | 'Draft'
  createdBy: string
  lastModifiedBy: string
  versions: RouteVersion[]
}

export interface Vehicle {
  id: string
  schoolId: string
  registrationNumber: string
  vehicleName: string
  seatingCapacity: number
  gpsSource: 'Driver phone' | 'GPS device' | 'Not assigned'
  status: 'Active' | 'Maintenance' | 'Inactive'
  assignedDriverId?: string
  assignedMatronId?: string
}

export interface VehicleLocationEvent {
  id: string
  vehicleId: string
  tripId: string
  latitude: number
  longitude: number
  speedKmh: number
  heading: number
  accuracyMeters: number
  deviceTimestamp: string
  receivedAt: string
  source: 'DRIVER_PHONE' | 'GPS_HARDWARE' | 'SIMULATOR'
}

export interface StaffMember {
  id: string
  schoolId: string
  name: string
  role: 'Driver' | 'Matron' | 'Patron' | 'Transport officer'
  phone: string
  status: 'Active' | 'Inactive'
}

export interface ParentGuardian {
  id: string
  schoolId: string
  name: string
  phone: string
  email: string
  relationship: 'Mother' | 'Father' | 'Guardian' | 'Other'
  accountStatus: string
  hasCredentials?: boolean
  mustChangePassword?: boolean
  lastLoginAt?: string
  smsEnabled?: boolean
  emailEnabled?: boolean
}

export interface StudentRecord {
  id: string
  schoolId: string
  name: string
  admission: string
  dob: string
  gender: string
  campusId: string
  grade: string
  parentId: string
  pickupStationId: string
  dropoffStationId: string
  routeId: string
  vehicleId: string
  pickupLatitude?: number
  pickupLongitude?: number
  pickupAddress?: string
  notes: string
  status: 'Active' | 'Inactive'
}

export interface Trip {
  id: string
  schoolId: string
  name: string
  direction: RouteDirection
  routeId: string
  routeVersionNumber: number
  routeGeometrySnapshot: GeoLineString
  orderedStationIdsSnapshot: string[]
  vehicleId: string
  driverId: string
  matronId: string
  scheduledStart: string
  scheduledEnd?: string
  actualStart?: string
  completedAt?: string
  date: string
  status: 'Scheduled' | 'In progress' | 'Completed' | 'Cancelled' | 'Did not run'
  currentStationIndex: number
  deviationStatus: 'On route' | 'Minor deviation' | 'Off route'
  deviationDistanceMeters: number
}

export interface AttendanceEvent {
  id: string
  studentJourneyId: string
  tripId: string
  studentId: string
  eventType: AttendanceEventType
  stationId: string
  latitude?: number
  longitude?: number
  recordedBy: string
  recordedRole: string
  recordedAt: string
  verificationMethod: 'MATRON_CONFIRMED' | 'OFFLINE_SYNCED' | 'SUPERVISOR_OVERRIDE'
  note?: string
  clientEventId?: string
}

export interface VehicleTransferRecord {
  id: string
  studentJourneyId: string
  originalVehicleId: string
  replacementVehicleId: string
  transferLatitude: number
  transferLongitude: number
  authorisedBy: string
  transferredAt: string
  reason: string
}

export interface JourneyMilestoneEntry {
  status: JourneyMilestoneStatus
  timestamp: string
  actor: string
  note?: string
}

export interface StudentJourney {
  id: string
  studentId: string
  tripId: string
  pickupStationId: string
  destinationCampusId: string
  currentVehicleId: string
  journeyStatus: JourneyMilestoneStatus
  milestones: JourneyMilestoneEntry[]
  attendanceEvents: AttendanceEvent[]
  transfers: VehicleTransferRecord[]
  startedAt: string
  completedAt?: string
}

export interface Geofence {
  id: string
  schoolId: string
  name: string
  targetType: 'CAMPUS' | 'STATION' | 'EMERGENCY'
  targetId: string
  latitude: number
  longitude: number
  radiusMeters: number
  status: 'Active' | 'Inactive'
}

export interface GeofenceEvent {
  id: string
  vehicleId: string
  tripId: string
  geofenceId: string
  targetType: 'CAMPUS' | 'STATION' | 'EMERGENCY'
  targetId: string
  targetName: string
  eventType: 'ENTER' | 'EXIT'
  latitude: number
  longitude: number
  occurredAt: string
}

export interface SafetyIncident {
  id: string
  schoolId: string
  tripId: string
  vehicleId: string
  title: string
  incidentType: 'Breakdown' | 'Road accident' | 'Fuel shortage' | 'Medical' | 'Unexpected stop' | 'Route deviation' | 'Lost communication' | 'Delay' | 'Safety' | 'Other'
  severity: 'Low' | 'Medium' | 'High' | 'Critical'
  latitude?: number
  longitude?: number
  locationTimestamp?: string
  description: string
  status: 'Open' | 'Investigating' | 'Resolved'
  reportedBy: string
  reportedAt: string
  replacementVehicleId?: string
  notifiedManagement: boolean
  notifiedParentsCount: number
}

export interface AuditLogEntry {
  id: string
  actor: string
  role: string
  action: string
  targetType: string
  targetId: string
  summary: string
  timestamp: string
}

export interface MapboxUsageStats {
  directionsCalls: number
  geocodingCalls: number
  matrixCalls: number
  cachedRouteReuses: number
  gpsEventsProcessed: number
  lastDirectionsCallAt?: string
}

export interface VehicleLiveSummary {
  vehicle: Vehicle
  trip?: Trip
  route?: TransportRoute
  driver?: StaffMember
  matron?: StaffMember
  latestLocation?: VehicleLocationEvent
  freshness: {
    status: LocationFreshness
    ageSeconds: number | null
    label: string
  }
  nextStation?: Station
  etaSeconds: number | null
  onBoardCount: number
  assignedCount: number
  insideGeofenceIds: string[]
  activeIncident?: SafetyIncident
}

export type NotificationChannel = 'SMS' | 'EMAIL'

export type NotificationStatus = 'Sent' | 'Queued (Sandbox)' | 'Failed'

export type NotificationEventType =
  | 'TRIP_STARTED'
  | 'BUS_APPROACHING'
  | 'GEOFENCE_ARRIVAL'
  | 'STUDENT_BOARDED'
  | 'STUDENT_HANDOVER'
  | 'ATTENDANCE_ALERT'
  | 'INCIDENT_ALERT'
  | 'VEHICLE_TRANSFER'
  | 'PARENT_INVITE'
  | 'ANNOUNCEMENT'

export interface NotificationLogEntry {
  id: string
  schoolId: string
  channel: NotificationChannel
  eventType: NotificationEventType
  recipientParentId?: string
  recipientName: string
  recipientAddress: string
  subject?: string
  message: string
  provider: string
  status: NotificationStatus
  providerMessageId?: string
  error?: string
  tripId?: string
  studentId?: string
  incidentId?: string
  createdAt: string
}

export interface IntegrationStatus {
  smsProvider: string
  smsConfigured: boolean
  emailProvider: string
  emailConfigured: boolean
  parentPortalPath: string
}

export interface WorkspaceSnapshot {
  schoolId: string
  schoolName: string
  role: UserRole
  serverTime: string
  campuses: SchoolCampus[]
  stations: Station[]
  routes: TransportRoute[]
  vehicles: Vehicle[]
  staff: StaffMember[]
  parents: ParentGuardian[]
  students: StudentRecord[]
  trips: Trip[]
  journeys: StudentJourney[]
  geofences: Geofence[]
  geofenceEvents: GeofenceEvent[]
  incidents: SafetyIncident[]
  vehicleLocations: VehicleLocationEvent[]
  liveVehicles: VehicleLiveSummary[]
  auditLogs: AuditLogEntry[]
  mapboxUsage: MapboxUsageStats
  notifications: NotificationLogEntry[]
  integrationStatus: IntegrationStatus
}
