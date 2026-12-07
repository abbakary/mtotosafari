import fs from 'node:fs'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import {
  bearingDegrees,
  buildFallbackLineString,
  computeFreshness,
  distancePointToLineStringMeters,
  haversineDistanceMeters,
} from '../geo'
import {
  dispatchEmail,
  dispatchSms,
  getIntegrationStatus,
  getParentPortalUrl,
} from './notifications'
import {
  generateTempPasscode,
  hashPassword,
  verifyPassword,
} from './auth'
import type {
  AttendanceEvent,
  AttendanceEventType,
  AuditLogEntry,
  GeoLineString,
  Geofence,
  GeofenceEvent,
  JourneyMilestoneStatus,
  MapboxUsageStats,
  NotificationChannel,
  NotificationEventType,
  NotificationLogEntry,
  ParentGuardian,
  RouteDirection,
  SafetyIncident,
  SchoolCampus,
  StaffMember,
  Station,
  StudentJourney,
  StudentRecord,
  TransportRoute,
  Trip,
  UserRole,
  Vehicle,
  VehicleLiveSummary,
  VehicleLocationEvent,
  WorkspaceSnapshot,
} from '../types'

interface ParentCredentialRecord {
  passwordHash: string
  mustChangePassword: boolean
  updatedAt: string
}

interface PersistedState {
  schoolId: string
  schoolName: string
  campuses: SchoolCampus[]
  stations: Station[]
  routes: TransportRoute[]
  vehicles: Vehicle[]
  staff: StaffMember[]
  parents: ParentGuardian[]
  parentCredentials: Record<string, ParentCredentialRecord>
  students: StudentRecord[]
  trips: Trip[]
  journeys: StudentJourney[]
  geofences: Geofence[]
  geofenceEvents: GeofenceEvent[]
  incidents: SafetyIncident[]
  vehicleLocations: VehicleLocationEvent[]
  vehicleGeofenceMembership: Record<string, string[]> // vehicleId -> geofenceIds currently inside
  notifications: NotificationLogEntry[]
  auditLogs: AuditLogEntry[]
  mapboxUsage: MapboxUsageStats
}

const DATA_DIR = path.join(process.cwd(), '.data')
const STORE_PATH = path.join(DATA_DIR, 'godrop-store.json')

const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`

function createSeedState(): PersistedState {
  const now = Date.now()
  const isoAgo = (sec: number) => new Date(now - sec * 1000).toISOString()
  const today = new Date().toISOString().slice(0, 10)
  const yesterday = new Date(now - 86400 * 1000).toISOString().slice(0, 10)

  const campuses: SchoolCampus[] = [
    {
      id: 'c1',
      schoolId: 'sch_greenfield',
      schoolName: 'Greenfield Academy',
      name: 'Greenfield Academy — Main Campus',
      address: 'Mwai Kibaki Rd, Mikocheni, Dar es Salaam',
      region: 'Dar es Salaam',
      district: 'Kinondoni',
      ward: 'Mikocheni',
      latitude: -6.7732,
      longitude: 39.2583,
      geofenceRadius: 220,
      description: 'Primary & secondary school transport hub and main drop-off bay.',
      status: 'Active',
    },
    {
      id: 'c2',
      schoolId: 'sch_greenfield',
      schoolName: 'Greenfield Academy',
      name: 'Greenfield Academy — Oysterbay Annex',
      address: 'Toure Drive, Oysterbay, Dar es Salaam',
      region: 'Dar es Salaam',
      district: 'Kinondoni',
      ward: 'Msasani',
      latitude: -6.7865,
      longitude: 39.2771,
      geofenceRadius: 180,
      description: 'Early years and pre-primary campus annex.',
      status: 'Active',
    },
  ]

  const stations: Station[] = [
    {
      id: 's1',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Mbezi Beach',
      code: 'ST-MBZ',
      stationType: 'BOTH',
      address: 'Bagamoyo Rd, Mbezi Beach, Dar es Salaam',
      latitude: -6.7082,
      longitude: 39.22,
      geofenceRadius: 160,
      description: 'Main northern coastal pickup bay beside Mbezi Plaza.',
      safetyInstructions: 'Students wait behind the yellow barrier; matron verifies admission card.',
      status: 'Active',
    },
    {
      id: 's2',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Tegeta',
      code: 'ST-TGT',
      stationType: 'PICKUP',
      address: 'Tegeta Kibo Commercial, Dar es Salaam',
      latitude: -6.6789,
      longitude: 39.1931,
      geofenceRadius: 160,
      description: 'Tegeta junction pickup point.',
      safetyInstructions: 'Use service lane entry only; hazard lights on during boarding.',
      status: 'Active',
    },
    {
      id: 's3',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Kunduchi',
      code: 'ST-KND',
      stationType: 'BOTH',
      address: 'Kunduchi Mtongani Rd, Dar es Salaam',
      latitude: -6.6951,
      longitude: 39.2116,
      geofenceRadius: 150,
      description: 'Kunduchi junction shelter.',
      safetyInstructions: 'Matron escorts lower-grade students across the service road.',
      status: 'Active',
    },
    {
      id: 's4',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Mwenge',
      code: 'ST-MWG',
      stationType: 'BOTH',
      address: 'Mwenge Bus Terminal Bay, Dar es Salaam',
      latitude: -6.7697,
      longitude: 39.2328,
      geofenceRadius: 170,
      description: 'Central transit hub near Mwenge junction.',
      safetyInstructions: 'Park only at bay 3; confirm guardian PIN for afternoon drop-off.',
      status: 'Active',
    },
    {
      id: 's5',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Kimara',
      code: 'ST-KMR',
      stationType: 'PICKUP',
      address: 'Morogoro Rd, Kimara Mwisho, Dar es Salaam',
      latitude: -6.7875,
      longitude: 39.1704,
      geofenceRadius: 170,
      description: 'Western corridor collection point.',
      safetyInstructions: 'Confirm bus registration before boarding.',
      status: 'Active',
    },
    {
      id: 's6',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'Ubungo',
      code: 'ST-UBG',
      stationType: 'TRANSFER_POINT',
      address: 'Sam Nujoma Rd, Ubungo, Dar es Salaam',
      latitude: -6.7918,
      longitude: 39.2121,
      geofenceRadius: 180,
      description: 'Interchange and emergency transfer point.',
      safetyInstructions: 'Supervisor confirmation required for route transfers.',
      status: 'Active',
    },
  ]

  const northWaypoints = [
    stations[1], // Tegeta
    stations[2], // Kunduchi
    stations[0], // Mbezi Beach
    stations[3], // Mwenge
    campuses[0], // Main Campus
  ]
  const northRouteCalc = buildFallbackLineString(northWaypoints)

  const westWaypoints = [
    stations[4], // Kimara
    stations[5], // Ubungo
    stations[3], // Mwenge
    campuses[0], // Main Campus
  ]
  const westRouteCalc = buildFallbackLineString(westWaypoints)

  const routes: TransportRoute[] = [
    {
      id: 'r1',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'North Morning Route',
      direction: 'MORNING',
      startStationId: 's2',
      destinationCampusId: 'c1',
      orderedStationIds: ['s2', 's3', 's1', 's4'],
      geometry: northRouteCalc.geometry,
      estimatedDistanceMeters: northRouteCalc.estimatedDistanceMeters,
      estimatedDurationSeconds: northRouteCalc.estimatedDurationSeconds,
      capacityRequirement: 35,
      version: 1,
      status: 'Active',
      createdBy: 'Transport Officer',
      lastModifiedBy: 'Transport Officer',
      versions: [
        {
          id: 'rv_r1_1',
          routeId: 'r1',
          versionNumber: 1,
          orderedStationIds: ['s2', 's3', 's1', 's4'],
          geometry: northRouteCalc.geometry,
          estimatedDistanceMeters: northRouteCalc.estimatedDistanceMeters,
          estimatedDurationSeconds: northRouteCalc.estimatedDurationSeconds,
          approvedBy: 'Transport Officer',
          approvedAt: isoAgo(86400),
        },
      ],
    },
    {
      id: 'r2',
      schoolId: 'sch_greenfield',
      campusId: 'c1',
      name: 'West Corridor Route',
      direction: 'MORNING',
      startStationId: 's5',
      destinationCampusId: 'c1',
      orderedStationIds: ['s5', 's6', 's4'],
      geometry: westRouteCalc.geometry,
      estimatedDistanceMeters: westRouteCalc.estimatedDistanceMeters,
      estimatedDurationSeconds: westRouteCalc.estimatedDurationSeconds,
      capacityRequirement: 30,
      version: 1,
      status: 'Active',
      createdBy: 'Transport Officer',
      lastModifiedBy: 'Transport Officer',
      versions: [
        {
          id: 'rv_r2_1',
          routeId: 'r2',
          versionNumber: 1,
          orderedStationIds: ['s5', 's6', 's4'],
          geometry: westRouteCalc.geometry,
          estimatedDistanceMeters: westRouteCalc.estimatedDistanceMeters,
          estimatedDurationSeconds: westRouteCalc.estimatedDurationSeconds,
          approvedBy: 'Transport Officer',
          approvedAt: isoAgo(86400),
        },
      ],
    },
  ]

  const staff: StaffMember[] = [
    {
      id: 'f1',
      schoolId: 'sch_greenfield',
      name: 'Joseph M.',
      role: 'Driver',
      phone: '+255 700 000 101',
      status: 'Active',
    },
    {
      id: 'f2',
      schoolId: 'sch_greenfield',
      name: 'Amina K.',
      role: 'Matron',
      phone: '+255 700 000 102',
      status: 'Active',
    },
    {
      id: 'f3',
      schoolId: 'sch_greenfield',
      name: 'Hassan R.',
      role: 'Driver',
      phone: '+255 700 000 103',
      status: 'Active',
    },
    {
      id: 'f4',
      schoolId: 'sch_greenfield',
      name: 'Neema S.',
      role: 'Matron',
      phone: '+255 700 000 104',
      status: 'Active',
    },
    {
      id: 'f5',
      schoolId: 'sch_greenfield',
      name: 'David L.',
      role: 'Transport officer',
      phone: '+255 700 000 105',
      status: 'Active',
    },
  ]

  const vehicles: Vehicle[] = [
    {
      id: 'v1',
      schoolId: 'sch_greenfield',
      registrationNumber: 'T 456 ABC',
      vehicleName: 'Bus 01 (North)',
      seatingCapacity: 35,
      gpsSource: 'Driver phone',
      status: 'Active',
      assignedDriverId: 'f1',
      assignedMatronId: 'f2',
    },
    {
      id: 'v2',
      schoolId: 'sch_greenfield',
      registrationNumber: 'T 782 DEF',
      vehicleName: 'Bus 02 (West)',
      seatingCapacity: 30,
      gpsSource: 'GPS device',
      status: 'Active',
      assignedDriverId: 'f3',
      assignedMatronId: 'f4',
    },
    {
      id: 'v3',
      schoolId: 'sch_greenfield',
      registrationNumber: 'T 901 GHI',
      vehicleName: 'Bus 03 (Standby)',
      seatingCapacity: 38,
      gpsSource: 'GPS device',
      status: 'Active',
    },
  ]

  const parents: ParentGuardian[] = [
    {
      id: 'p1',
      schoolId: 'sch_greenfield',
      name: 'Grace Joseph',
      phone: '+255 700 000 201',
      email: 'grace@example.test',
      relationship: 'Mother',
      accountStatus: 'Pending activation',
      smsEnabled: true,
      emailEnabled: true,
    },
    {
      id: 'p2',
      schoolId: 'sch_greenfield',
      name: 'Juma Mwamba',
      phone: '+255 700 000 202',
      email: 'juma@example.test',
      relationship: 'Father',
      accountStatus: 'Pending activation',
      smsEnabled: true,
      emailEnabled: true,
    },
    {
      id: 'p3',
      schoolId: 'sch_greenfield',
      name: 'Rehema Bakari',
      phone: '+255 700 000 203',
      email: 'rehema@example.test',
      relationship: 'Mother',
      accountStatus: 'Pending activation',
      smsEnabled: true,
      emailEnabled: true,
    },
  ]

  const students: StudentRecord[] = [
    {
      id: 'st1',
      schoolId: 'sch_greenfield',
      name: 'Daniel Joseph',
      admission: 'GD-1001',
      dob: '2015-05-14',
      gender: 'Male',
      campusId: 'c1',
      grade: 'Grade 4',
      parentId: 'p1',
      pickupStationId: 's4', // Mwenge
      dropoffStationId: 's4',
      routeId: 'r1',
      vehicleId: 'v1',
      pickupLatitude: -6.7697,
      pickupLongitude: 39.2328,
      pickupAddress: 'Mwenge Bus Terminal Bay, Dar es Salaam',
      notes: 'Requires front-row seat near matron.',
      status: 'Active',
    },
    {
      id: 'st2',
      schoolId: 'sch_greenfield',
      name: 'Grace-Anne Joseph',
      admission: 'GD-1002',
      dob: '2017-08-21',
      gender: 'Female',
      campusId: 'c1',
      grade: 'Grade 2',
      parentId: 'p1',
      pickupStationId: 's1', // Mbezi Beach
      dropoffStationId: 's1',
      routeId: 'r1',
      vehicleId: 'v1',
      pickupLatitude: -6.7082,
      pickupLongitude: 39.22,
      pickupAddress: 'Bagamoyo Rd, Mbezi Beach',
      notes: 'Allergic to peanuts.',
      status: 'Active',
    },
    {
      id: 'st3',
      schoolId: 'sch_greenfield',
      name: 'Baraka Mwamba',
      admission: 'GD-1003',
      dob: '2014-03-10',
      gender: 'Male',
      campusId: 'c1',
      grade: 'Grade 5',
      parentId: 'p2',
      pickupStationId: 's4', // Mwenge
      dropoffStationId: 's4',
      routeId: 'r1',
      vehicleId: 'v1',
      notes: '',
      status: 'Active',
    },
    {
      id: 'st4',
      schoolId: 'sch_greenfield',
      name: 'Aisha Bakari',
      admission: 'GD-1004',
      dob: '2016-11-02',
      gender: 'Female',
      campusId: 'c1',
      grade: 'Grade 3',
      parentId: 'p3',
      pickupStationId: 's6', // Ubungo
      dropoffStationId: 's6',
      routeId: 'r2',
      vehicleId: 'v2',
      notes: '',
      status: 'Active',
    },
    {
      id: 'st5',
      schoolId: 'sch_greenfield',
      name: 'Kelvin Mwamba',
      admission: 'GD-1005',
      dob: '2013-02-19',
      gender: 'Male',
      campusId: 'c1',
      grade: 'Grade 6',
      parentId: 'p2',
      pickupStationId: 's5', // Kimara
      dropoffStationId: 's5',
      routeId: 'r2',
      vehicleId: 'v2',
      notes: '',
      status: 'Active',
    },
  ]

  const trips: Trip[] = [
    {
      id: 't1',
      schoolId: 'sch_greenfield',
      name: 'North Morning Run — Active',
      direction: 'MORNING',
      routeId: 'r1',
      routeVersionNumber: 1,
      routeGeometrySnapshot: northRouteCalc.geometry,
      orderedStationIdsSnapshot: ['s2', 's3', 's1', 's4'],
      vehicleId: 'v1',
      driverId: 'f1',
      matronId: 'f2',
      scheduledStart: '06:30',
      actualStart: isoAgo(1800),
      date: today,
      status: 'In progress',
      currentStationIndex: 3, // Approaching Mwenge
      deviationStatus: 'On route',
      deviationDistanceMeters: 12,
    },
    {
      id: 't2',
      schoolId: 'sch_greenfield',
      name: 'West Corridor Morning Run',
      direction: 'MORNING',
      routeId: 'r2',
      routeVersionNumber: 1,
      routeGeometrySnapshot: westRouteCalc.geometry,
      orderedStationIdsSnapshot: ['s5', 's6', 's4'],
      vehicleId: 'v2',
      driverId: 'f3',
      matronId: 'f4',
      scheduledStart: '06:40',
      actualStart: isoAgo(1500),
      date: today,
      status: 'In progress',
      currentStationIndex: 1, // Approaching Ubungo
      deviationStatus: 'On route',
      deviationDistanceMeters: 18,
    },
    {
      id: 't_hist_1',
      schoolId: 'sch_greenfield',
      name: 'North Morning Run (Completed Yesterday)',
      direction: 'MORNING',
      routeId: 'r1',
      routeVersionNumber: 1,
      routeGeometrySnapshot: northRouteCalc.geometry,
      orderedStationIdsSnapshot: ['s2', 's3', 's1', 's4'],
      vehicleId: 'v1',
      driverId: 'f1',
      matronId: 'f2',
      scheduledStart: '06:30',
      scheduledEnd: '07:45',
      actualStart: new Date(now - 86400 * 1000).toISOString(),
      completedAt: new Date(now - 86400 * 1000 + 2700 * 1000).toISOString(),
      date: yesterday,
      status: 'Completed',
      currentStationIndex: 4,
      deviationStatus: 'On route',
      deviationDistanceMeters: 0,
    },
    {
      id: 't3_sched',
      schoolId: 'sch_greenfield',
      name: 'North Afternoon Drop-off',
      direction: 'AFTERNOON',
      routeId: 'r1',
      routeVersionNumber: 1,
      routeGeometrySnapshot: {
        type: 'LineString',
        coordinates: [...northRouteCalc.geometry.coordinates].reverse(),
      },
      orderedStationIdsSnapshot: ['s4', 's1', 's3', 's2'],
      vehicleId: 'v1',
      driverId: 'f1',
      matronId: 'f2',
      scheduledStart: '15:45',
      scheduledEnd: '17:00',
      date: today,
      status: 'Scheduled',
      currentStationIndex: 0,
      deviationStatus: 'On route',
      deviationDistanceMeters: 0,
    },
  ]

  const journeys: StudentJourney[] = [
    {
      id: 'j1',
      studentId: 'st1', // Daniel Joseph -> Mwenge (current station)
      tripId: 't1',
      pickupStationId: 's4',
      destinationCampusId: 'c1',
      currentVehicleId: 'v1',
      journeyStatus: 'Bus approaching',
      milestones: [
        { status: 'Pickup scheduled', timestamp: isoAgo(3600), actor: 'System' },
        {
          status: 'Bus approaching',
          timestamp: isoAgo(15),
          actor: 'Geofence Engine',
          note: 'Bus T 456 ABC entered Mwenge station geofence (awaiting matron boarding confirmation)',
        },
      ],
      attendanceEvents: [],
      transfers: [],
      startedAt: isoAgo(1800),
    },
    {
      id: 'j2',
      studentId: 'st2', // Grace-Anne Joseph -> Mbezi Beach (already boarded!)
      tripId: 't1',
      pickupStationId: 's1',
      destinationCampusId: 'c1',
      currentVehicleId: 'v1',
      journeyStatus: 'Student boarded',
      milestones: [
        { status: 'Pickup scheduled', timestamp: isoAgo(3600), actor: 'System' },
        { status: 'Bus approaching', timestamp: isoAgo(900), actor: 'Geofence Engine' },
        {
          status: 'Student boarded',
          timestamp: isoAgo(840),
          actor: 'Amina K. (Matron)',
          note: 'Confirmed boarding at Mbezi Beach',
        },
      ],
      attendanceEvents: [
        {
          id: 'att_1',
          studentJourneyId: 'j2',
          tripId: 't1',
          studentId: 'st2',
          eventType: 'BOARDING',
          stationId: 's1',
          latitude: -6.7082,
          longitude: 39.22,
          recordedBy: 'Amina K.',
          recordedRole: 'Matron',
          recordedAt: isoAgo(840),
          verificationMethod: 'MATRON_CONFIRMED',
        },
      ],
      transfers: [],
      startedAt: isoAgo(1800),
    },
    {
      id: 'j3',
      studentId: 'st3', // Baraka Mwamba -> Mwenge (waiting at Mwenge)
      tripId: 't1',
      pickupStationId: 's4',
      destinationCampusId: 'c1',
      currentVehicleId: 'v1',
      journeyStatus: 'Bus approaching',
      milestones: [
        { status: 'Pickup scheduled', timestamp: isoAgo(3600), actor: 'System' },
        { status: 'Bus approaching', timestamp: isoAgo(15), actor: 'Geofence Engine' },
      ],
      attendanceEvents: [],
      transfers: [],
      startedAt: isoAgo(1800),
    },
    {
      id: 'j4',
      studentId: 'st4', // Aisha Bakari -> Ubungo on t2
      tripId: 't2',
      pickupStationId: 's6',
      destinationCampusId: 'c1',
      currentVehicleId: 'v2',
      journeyStatus: 'Pickup scheduled',
      milestones: [
        { status: 'Pickup scheduled', timestamp: isoAgo(3600), actor: 'System' },
      ],
      attendanceEvents: [],
      transfers: [],
      startedAt: isoAgo(1500),
    },
    {
      id: 'j5',
      studentId: 'st5', // Kelvin Mwamba -> Kimara on t2 (already boarded)
      tripId: 't2',
      pickupStationId: 's5',
      destinationCampusId: 'c1',
      currentVehicleId: 'v2',
      journeyStatus: 'In transit',
      milestones: [
        { status: 'Pickup scheduled', timestamp: isoAgo(3600), actor: 'System' },
        { status: 'Bus approaching', timestamp: isoAgo(1400), actor: 'Geofence Engine' },
        { status: 'Student boarded', timestamp: isoAgo(1320), actor: 'Neema S. (Matron)' },
        { status: 'In transit', timestamp: isoAgo(1200), actor: 'Neema S. (Matron)' },
      ],
      attendanceEvents: [
        {
          id: 'att_2',
          studentJourneyId: 'j5',
          tripId: 't2',
          studentId: 'st5',
          eventType: 'BOARDING',
          stationId: 's5',
          latitude: -6.7875,
          longitude: 39.1704,
          recordedBy: 'Neema S.',
          recordedRole: 'Matron',
          recordedAt: isoAgo(1320),
          verificationMethod: 'MATRON_CONFIRMED',
        },
      ],
      transfers: [],
      startedAt: isoAgo(1500),
    },
    // Historical journey for playback
    {
      id: 'j_hist_1',
      studentId: 'st1',
      tripId: 't_hist_1',
      pickupStationId: 's4',
      destinationCampusId: 'c1',
      currentVehicleId: 'v1',
      journeyStatus: 'Journey completed',
      milestones: [
        { status: 'Pickup scheduled', timestamp: new Date(now - 86400 * 1000).toISOString(), actor: 'System' },
        { status: 'Bus approaching', timestamp: new Date(now - 86400 * 1000 + 1600 * 1000).toISOString(), actor: 'Geofence Engine' },
        { status: 'Student boarded', timestamp: new Date(now - 86400 * 1000 + 1680 * 1000).toISOString(), actor: 'Amina K. (Matron)' },
        { status: 'School geofence reached', timestamp: new Date(now - 86400 * 1000 + 2500 * 1000).toISOString(), actor: 'Geofence Engine' },
        { status: 'Student disembarked', timestamp: new Date(now - 86400 * 1000 + 2580 * 1000).toISOString(), actor: 'Amina K. (Matron)' },
        { status: 'School handover confirmed', timestamp: new Date(now - 86400 * 1000 + 2640 * 1000).toISOString(), actor: 'Amina K. (Matron)' },
        { status: 'Journey completed', timestamp: new Date(now - 86400 * 1000 + 2700 * 1000).toISOString(), actor: 'System' },
      ],
      attendanceEvents: [
        {
          id: 'att_h1',
          studentJourneyId: 'j_hist_1',
          tripId: 't_hist_1',
          studentId: 'st1',
          eventType: 'BOARDING',
          stationId: 's4',
          latitude: -6.7697,
          longitude: 39.2328,
          recordedBy: 'Amina K.',
          recordedRole: 'Matron',
          recordedAt: new Date(now - 86400 * 1000 + 1680 * 1000).toISOString(),
          verificationMethod: 'MATRON_CONFIRMED',
        },
        {
          id: 'att_h2',
          studentJourneyId: 'j_hist_1',
          tripId: 't_hist_1',
          studentId: 'st1',
          eventType: 'HANDOVER',
          stationId: 's4',
          latitude: -6.7732,
          longitude: 39.2583,
          recordedBy: 'Amina K.',
          recordedRole: 'Matron',
          recordedAt: new Date(now - 86400 * 1000 + 2640 * 1000).toISOString(),
          verificationMethod: 'MATRON_CONFIRMED',
        },
      ],
      transfers: [],
      startedAt: new Date(now - 86400 * 1000).toISOString(),
      completedAt: new Date(now - 86400 * 1000 + 2700 * 1000).toISOString(),
    },
  ]

  const geofences: Geofence[] = [
    ...campuses.map(c => ({
      id: `gf_c_${c.id}`,
      schoolId: c.schoolId,
      name: `${c.name} Geofence`,
      targetType: 'CAMPUS' as const,
      targetId: c.id,
      latitude: c.latitude,
      longitude: c.longitude,
      radiusMeters: c.geofenceRadius,
      status: 'Active' as const,
    })),
    ...stations.map(s => ({
      id: `gf_s_${s.id}`,
      schoolId: s.schoolId,
      name: `${s.name} Station Geofence`,
      targetType: 'STATION' as const,
      targetId: s.id,
      latitude: s.latitude,
      longitude: s.longitude,
      radiusMeters: s.geofenceRadius,
      status: 'Active' as const,
    })),
  ]

  // Historical GPS trace from northRouteCalc for playback + active GPS pings
  const histCoords = northRouteCalc.geometry.coordinates
  const historicalPings: VehicleLocationEvent[] = histCoords.map((coord, idx) => ({
    id: `loc_h_${idx}`,
    vehicleId: 'v1',
    tripId: 't_hist_1',
    latitude: coord[1],
    longitude: coord[0],
    speedKmh: idx === histCoords.length - 1 ? 0 : 28 + (idx % 9),
    heading: idx < histCoords.length - 1 ? bearingDegrees(coord[1], coord[0], histCoords[idx + 1][1], histCoords[idx + 1][0]) : 90,
    accuracyMeters: 8,
    deviceTimestamp: new Date(now - 86400 * 1000 + idx * 100 * 1000).toISOString(),
    receivedAt: new Date(now - 86400 * 1000 + idx * 100 * 1000 + 1000).toISOString(),
    source: 'DRIVER_PHONE',
  }))

  const activeV1Ping: VehicleLocationEvent = {
    id: 'loc_v1_now',
    vehicleId: 'v1',
    tripId: 't1',
    latitude: -6.7695,
    longitude: 39.233, // Inside Mwenge geofence
    speedKmh: 14,
    heading: 102,
    accuracyMeters: 7,
    deviceTimestamp: isoAgo(5),
    receivedAt: isoAgo(4),
    source: 'DRIVER_PHONE',
  }

  const activeV2Ping: VehicleLocationEvent = {
    id: 'loc_v2_now',
    vehicleId: 'v2',
    tripId: 't2',
    latitude: -6.7902,
    longitude: 39.194, // En route Kimara -> Ubungo
    speedKmh: 31,
    heading: 96,
    accuracyMeters: 10,
    deviceTimestamp: isoAgo(42), // Delayed indicator demo!
    receivedAt: isoAgo(41),
    source: 'GPS_HARDWARE',
  }

  const geofenceEvents: GeofenceEvent[] = [
    {
      id: 'gfe_1',
      vehicleId: 'v1',
      tripId: 't1',
      geofenceId: 'gf_s_s1',
      targetType: 'STATION',
      targetId: 's1',
      targetName: 'Mbezi Beach',
      eventType: 'ENTER',
      latitude: -6.7082,
      longitude: 39.22,
      occurredAt: isoAgo(900),
    },
    {
      id: 'gfe_2',
      vehicleId: 'v1',
      tripId: 't1',
      geofenceId: 'gf_s_s4',
      targetType: 'STATION',
      targetId: 's4',
      targetName: 'Mwenge',
      eventType: 'ENTER',
      latitude: -6.7695,
      longitude: 39.233,
      occurredAt: isoAgo(15),
    },
  ]

  const incidents: SafetyIncident[] = [
    {
      id: 'i1',
      schoolId: 'sch_greenfield',
      tripId: 't2',
      vehicleId: 'v2',
      title: 'Morning traffic congestion near Ubungo',
      incidentType: 'Delay',
      severity: 'Low',
      latitude: -6.7902,
      longitude: 39.194,
      locationTimestamp: isoAgo(42),
      description: 'Minor roadwork slowdown on Morogoro Road; expected +6 min delay.',
      status: 'Open',
      reportedBy: 'Hassan R. (Driver)',
      reportedAt: isoAgo(240),
      notifiedManagement: true,
      notifiedParentsCount: 2,
    },
  ]

  const notifications: NotificationLogEntry[] = [
    {
      id: 'ntf_seed_1',
      schoolId: 'sch_greenfield',
      channel: 'SMS',
      eventType: 'STUDENT_BOARDED',
      recipientParentId: 'p1',
      recipientName: 'Grace Joseph',
      recipientAddress: '+255 700 000 201',
      message:
        'Go Drop: Grace-Anne Joseph boarded Bus T 456 ABC at Mbezi Beach (confirmed by Matron Amina K.).',
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: 'sbx_sms_seed_1',
      tripId: 't1',
      studentId: 'st2',
      createdAt: isoAgo(835),
    },
    {
      id: 'ntf_seed_2',
      schoolId: 'sch_greenfield',
      channel: 'EMAIL',
      eventType: 'BUS_APPROACHING',
      recipientParentId: 'p1',
      recipientName: 'Grace Joseph',
      recipientAddress: 'grace@example.test',
      subject: 'Bus T 456 ABC approaching Mwenge station',
      message:
        'Hello Grace Joseph, Bus T 456 ABC has entered the Mwenge station geofence for Daniel Joseph. Track live at /parent.',
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: 'sbx_mail_seed_2',
      tripId: 't1',
      studentId: 'st1',
      createdAt: isoAgo(15),
    },
    {
      id: 'ntf_seed_3',
      schoolId: 'sch_greenfield',
      channel: 'SMS',
      eventType: 'INCIDENT_ALERT',
      recipientParentId: 'p3',
      recipientName: 'Rehema Bakari',
      recipientAddress: '+255 700 000 203',
      message:
        'Go Drop Alert: Bus T 782 DEF is experiencing minor roadwork traffic near Ubungo (+6 min expected delay).',
      provider: 'sandbox',
      status: 'Queued (Sandbox)',
      providerMessageId: 'sbx_sms_seed_3',
      tripId: 't2',
      studentId: 'st4',
      incidentId: 'i1',
      createdAt: isoAgo(230),
    },
  ]

  return {
    schoolId: 'sch_greenfield',
    schoolName: 'Greenfield Academy',
    campuses,
    stations,
    routes,
    vehicles,
    staff,
    parents,
    parentCredentials: {},
    students,
    trips,
    journeys,
    geofences,
    geofenceEvents,
    incidents,
    vehicleLocations: [...historicalPings, activeV1Ping, activeV2Ping],
    vehicleGeofenceMembership: {
      v1: ['gf_s_s4'],
      v2: [],
    },
    notifications,
    auditLogs: [
      {
        id: 'aud_1',
        actor: 'System',
        role: 'admin',
        action: 'SEED_INITIALIZED',
        targetType: 'WORKSPACE',
        targetId: 'sch_greenfield',
        summary: 'Initialized central geographic database with Dar es Salaam stations, routes, and active trips.',
        timestamp: isoAgo(1800),
      },
    ],
    mapboxUsage: {
      directionsCalls: 2,
      geocodingCalls: 0,
      matrixCalls: 0,
      cachedRouteReuses: 4,
      gpsEventsProcessed: 2,
      lastDirectionsCallAt: isoAgo(1800),
    },
  }
}

class GoDropStore {
  private state: PersistedState
  public emitter = new EventEmitter()

  constructor() {
    this.emitter.setMaxListeners(100)
    this.state = this.load()
  }

  private load(): PersistedState {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf-8')
        const parsed = JSON.parse(raw) as PersistedState
        if (parsed && Array.isArray(parsed.stations) && Array.isArray(parsed.routes)) {
          if (!parsed.parentCredentials) parsed.parentCredentials = {}
          if (!Array.isArray(parsed.notifications)) parsed.notifications = []
          parsed.parents = (parsed.parents || []).map(p => ({
            ...p,
            smsEnabled: p.smsEnabled ?? true,
            emailEnabled: p.emailEnabled ?? true,
          }))
          return parsed
        }
      }
    } catch (err) {
      console.warn('[GoDrop] Could not load persisted store, creating seed:', err)
    }
    const seeded = createSeedState()
    this.persist(seeded)
    return seeded
  }

  private persist(nextState: PersistedState = this.state) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true })
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(nextState, null, 2), 'utf-8')
    } catch (err) {
      console.warn('[GoDrop] Failed to persist store:', err)
    }
  }

  private emit(type: string, payload: unknown) {
    this.emitter.emit('event', { type, payload, timestamp: new Date().toISOString() })
  }

  private logAudit(
    actor: string,
    role: string,
    action: string,
    targetType: string,
    targetId: string,
    summary: string,
  ) {
    this.state.auditLogs.unshift({
      id: makeId('aud'),
      actor,
      role,
      action,
      targetType,
      targetId,
      summary,
      timestamp: new Date().toISOString(),
    })
    if (this.state.auditLogs.length > 150) {
      this.state.auditLogs.length = 150
    }
  }

  public getRawState(): PersistedState {
    return this.state
  }

  public getLiveVehicleSummaries(): VehicleLiveSummary[] {
    const nowMs = Date.now()
    return this.state.vehicles.map(vehicle => {
      const trip = this.state.trips.find(
        t => t.vehicleId === vehicle.id && t.status === 'In progress',
      )
      const route = trip
        ? this.state.routes.find(r => r.id === trip.routeId)
        : undefined
      const driver = this.state.staff.find(
        s => s.id === (trip?.driverId || vehicle.assignedDriverId),
      )
      const matron = this.state.staff.find(
        s => s.id === (trip?.matronId || vehicle.assignedMatronId),
      )

      // Latest GPS location for this vehicle (prefer active trip, fallback to latest vehicle location)
      const matchingLocs = this.state.vehicleLocations.filter(
        loc => loc.vehicleId === vehicle.id && (!trip || loc.tripId === trip.id),
      )
      const latestLocation = matchingLocs[matchingLocs.length - 1]
      const freshness = computeFreshness(latestLocation?.receivedAt, nowMs)

      const tripJourneys = trip
        ? this.state.journeys.filter(j => j.tripId === trip.id && j.currentVehicleId === vehicle.id)
        : []
      const onBoardCount = tripJourneys.filter(j =>
        ['Student boarded', 'In transit', 'School geofence reached'].includes(j.journeyStatus),
      ).length
      const assignedCount = tripJourneys.length

      let nextStation: Station | undefined
      let etaSeconds: number | null = null
      if (trip) {
        const nextId = trip.orderedStationIdsSnapshot[trip.currentStationIndex]
        nextStation = this.state.stations.find(s => s.id === nextId)
        if (latestLocation) {
          const target = nextStation || this.state.campuses.find(c => c.id === route?.destinationCampusId)
          if (target) {
            const distM = haversineDistanceMeters(
              latestLocation.latitude,
              latestLocation.longitude,
              target.latitude,
              target.longitude,
            )
            const speedMps = Math.max(latestLocation.speedKmh / 3.6, 5.5)
            etaSeconds = Math.round(distM / speedMps)
          }
        }
      }

      const activeIncident = this.state.incidents.find(
        inc => inc.vehicleId === vehicle.id && inc.status !== 'Resolved',
      )

      return {
        vehicle,
        trip,
        route,
        driver,
        matron,
        latestLocation,
        freshness,
        nextStation,
        etaSeconds,
        onBoardCount,
        assignedCount,
        insideGeofenceIds: this.state.vehicleGeofenceMembership[vehicle.id] || [],
        activeIncident,
      }
    })
  }

  private serializeParent(parent: ParentGuardian): ParentGuardian {
    const cred = this.state.parentCredentials[parent.id]
    return {
      ...parent,
      hasCredentials: Boolean(cred?.passwordHash),
      mustChangePassword: Boolean(cred?.mustChangePassword),
      smsEnabled: parent.smsEnabled ?? true,
      emailEnabled: parent.emailEnabled ?? true,
    }
  }

  public getWorkspaceSnapshot(
    role: UserRole = 'admin',
    options?: { parentId?: string; vehicleId?: string },
  ): WorkspaceSnapshot {
    const liveVehicles = this.getLiveVehicleSummaries()
    const integrationStatus = getIntegrationStatus()

    // Role-based scoping per Specification Section 4.1, 11, 22.J
    if (role === 'parent') {
      const parentId = options?.parentId || this.state.parents[0]?.id
      const myStudents = this.state.students.filter(s => s.parentId === parentId)
      const myStudentIds = new Set(myStudents.map(s => s.id))
      const myJourneys = this.state.journeys.filter(j => myStudentIds.has(j.studentId))
      const myVehicleIds = new Set(myJourneys.map(j => j.currentVehicleId))
      const myTripIds = new Set(myJourneys.map(j => j.tripId))
      const myStationIds = new Set(
        myStudents.flatMap(s => [s.pickupStationId, s.dropoffStationId]).filter(Boolean),
      )
      const myCampusIds = new Set(myStudents.map(s => s.campusId).filter(Boolean))
      const myRouteIds = new Set(myStudents.map(s => s.routeId).filter(Boolean))

      return {
        schoolId: this.state.schoolId,
        schoolName: this.state.schoolName,
        role,
        serverTime: new Date().toISOString(),
        campuses: this.state.campuses.filter(c => myCampusIds.has(c.id)),
        stations: this.state.stations.filter(s => myStationIds.has(s.id)),
        routes: this.state.routes.filter(r => myRouteIds.has(r.id)),
        vehicles: this.state.vehicles.filter(v => myVehicleIds.has(v.id)),
        staff: this.state.staff,
        parents: this.state.parents
          .filter(p => p.id === parentId)
          .map(p => this.serializeParent(p)),
        students: myStudents,
        trips: this.state.trips.filter(t => myTripIds.has(t.id)),
        journeys: myJourneys,
        geofences: this.state.geofences.filter(
          g => myStationIds.has(g.targetId) || myCampusIds.has(g.targetId),
        ),
        geofenceEvents: this.state.geofenceEvents.filter(e => myVehicleIds.has(e.vehicleId)),
        incidents: this.state.incidents.filter(i => myVehicleIds.has(i.vehicleId)),
        vehicleLocations: this.state.vehicleLocations.filter(l => myVehicleIds.has(l.vehicleId)),
        liveVehicles: liveVehicles.filter(lv => myVehicleIds.has(lv.vehicle.id)),
        auditLogs: [],
        mapboxUsage: this.state.mapboxUsage,
        notifications: this.state.notifications
          .filter(n => n.recipientParentId === parentId)
          .slice(0, 40),
        integrationStatus,
      }
    }

    return {
      schoolId: this.state.schoolId,
      schoolName: this.state.schoolName,
      role,
      serverTime: new Date().toISOString(),
      campuses: this.state.campuses,
      stations: this.state.stations,
      routes: this.state.routes,
      vehicles: this.state.vehicles,
      staff: this.state.staff,
      parents: this.state.parents.map(p => this.serializeParent(p)),
      students: this.state.students,
      trips: this.state.trips,
      journeys: this.state.journeys,
      geofences: this.state.geofences,
      geofenceEvents: this.state.geofenceEvents,
      incidents: this.state.incidents,
      vehicleLocations: this.state.vehicleLocations,
      liveVehicles,
      auditLogs: this.state.auditLogs,
      mapboxUsage: this.state.mapboxUsage,
      notifications: this.state.notifications.slice(0, 120),
      integrationStatus,
    }
  }

  // --- CAMPUSES ---
  public upsertCampus(input: Partial<SchoolCampus> & { name: string }): SchoolCampus {
    const existing = input.id
      ? this.state.campuses.find(c => c.id === input.id)
      : undefined
    const campus: SchoolCampus = {
      id: existing?.id || makeId('c'),
      schoolId: existing?.schoolId || this.state.schoolId,
      schoolName: input.schoolName ?? existing?.schoolName ?? this.state.schoolName,
      name: input.name.trim(),
      address: input.address ?? existing?.address ?? '',
      region: input.region ?? existing?.region ?? '',
      district: input.district ?? existing?.district ?? '',
      ward: input.ward ?? existing?.ward ?? '',
      latitude: Number(input.latitude ?? existing?.latitude ?? -6.7732),
      longitude: Number(input.longitude ?? existing?.longitude ?? 39.2583),
      geofenceRadius: Number(input.geofenceRadius ?? existing?.geofenceRadius ?? 200),
      description: input.description ?? existing?.description ?? '',
      status: input.status ?? existing?.status ?? 'Active',
    }
    if (existing) {
      this.state.campuses = this.state.campuses.map(c => (c.id === campus.id ? campus : c))
    } else {
      this.state.campuses.push(campus)
    }
    // Sync campus geofence automatically
    this.syncEntityGeofence('CAMPUS', campus.id, `${campus.name} Geofence`, campus.latitude, campus.longitude, campus.geofenceRadius, campus.status === 'Active' ? 'Active' : 'Inactive')
    this.logAudit('School Admin', 'admin', existing ? 'CAMPUS_UPDATED' : 'CAMPUS_CREATED', 'CAMPUS', campus.id, `${existing ? 'Updated' : 'Registered'} campus ${campus.name}`)
    this.persist()
    this.emit('workspace_sync', { entity: 'campus', id: campus.id })
    return campus
  }

  // --- STATIONS (One Central Geographic Database) ---
  public upsertStation(input: Partial<Station> & { name: string }): Station {
    const existing = input.id
      ? this.state.stations.find(s => s.id === input.id)
      : undefined
    const station: Station = {
      id: existing?.id || makeId('s'),
      schoolId: existing?.schoolId || this.state.schoolId,
      campusId: input.campusId ?? existing?.campusId ?? this.state.campuses[0]?.id ?? 'c1',
      name: input.name.trim(),
      code: input.code ?? existing?.code ?? `ST-${Math.floor(100 + Math.random() * 899)}`,
      stationType: input.stationType ?? existing?.stationType ?? 'BOTH',
      address: input.address ?? existing?.address ?? '',
      latitude: Number(input.latitude ?? existing?.latitude ?? -6.7697),
      longitude: Number(input.longitude ?? existing?.longitude ?? 39.2328),
      geofenceRadius: Number(input.geofenceRadius ?? existing?.geofenceRadius ?? 150),
      description: input.description ?? existing?.description ?? '',
      safetyInstructions: input.safetyInstructions ?? existing?.safetyInstructions ?? '',
      status: input.status ?? existing?.status ?? 'Active',
    }
    if (existing) {
      this.state.stations = this.state.stations.map(s => (s.id === station.id ? station : s))
    } else {
      this.state.stations.push(station)
    }
    this.syncEntityGeofence('STATION', station.id, `${station.name} Station Geofence`, station.latitude, station.longitude, station.geofenceRadius, station.status === 'Active' ? 'Active' : 'Inactive')
    this.logAudit('School Admin', 'admin', existing ? 'STATION_UPDATED' : 'STATION_CREATED', 'STATION', station.id, `${existing ? 'Updated' : 'Created'} station ${station.name} (${station.code})`)
    this.persist()
    this.emit('workspace_sync', { entity: 'station', id: station.id })
    return station
  }

  public deleteStation(id: string): boolean {
    const before = this.state.stations.length
    this.state.stations = this.state.stations.filter(s => s.id !== id)
    this.state.geofences = this.state.geofences.filter(g => !(g.targetType === 'STATION' && g.targetId === id))
    this.persist()
    this.emit('workspace_sync', { entity: 'station', id })
    return this.state.stations.length < before
  }

  private syncEntityGeofence(
    targetType: 'CAMPUS' | 'STATION',
    targetId: string,
    name: string,
    latitude: number,
    longitude: number,
    radiusMeters: number,
    status: 'Active' | 'Inactive',
  ) {
    const idx = this.state.geofences.findIndex(
      g => g.targetType === targetType && g.targetId === targetId,
    )
    const gf: Geofence = {
      id: idx >= 0 ? this.state.geofences[idx].id : makeId('gf'),
      schoolId: this.state.schoolId,
      name,
      targetType,
      targetId,
      latitude,
      longitude,
      radiusMeters: Math.max(50, radiusMeters || 150),
      status,
    }
    if (idx >= 0) this.state.geofences[idx] = gf
    else this.state.geofences.push(gf)
  }

  public updateGeofence(id: string, patch: Partial<Geofence>): Geofence | null {
    const gf = this.state.geofences.find(g => g.id === id)
    if (!gf) return null
    const updated: Geofence = {
      ...gf,
      name: patch.name ?? gf.name,
      radiusMeters: patch.radiusMeters ? Math.max(50, Number(patch.radiusMeters)) : gf.radiusMeters,
      status: patch.status ?? gf.status,
    }
    this.state.geofences = this.state.geofences.map(g => (g.id === id ? updated : g))
    // Keep underlying station/campus radius in sync
    if (updated.targetType === 'STATION') {
      this.state.stations = this.state.stations.map(s =>
        s.id === updated.targetId ? { ...s, geofenceRadius: updated.radiusMeters } : s,
      )
    } else if (updated.targetType === 'CAMPUS') {
      this.state.campuses = this.state.campuses.map(c =>
        c.id === updated.targetId ? { ...c, geofenceRadius: updated.radiusMeters } : c,
      )
    }
    this.persist()
    this.emit('workspace_sync', { entity: 'geofence', id })
    return updated
  }

  // --- ROUTES & VERSIONING ---
  public saveRoute(input: {
    id?: string
    name: string
    campusId: string
    direction: RouteDirection
    orderedStationIds: string[]
    geometry?: GeoLineString
    estimatedDistanceMeters?: number
    estimatedDurationSeconds?: number
    capacityRequirement?: number
    status?: 'Active' | 'Inactive' | 'Draft'
    actor?: string
  }): TransportRoute {
    const existing = input.id ? this.state.routes.find(r => r.id === input.id) : undefined
    const campus = this.state.campuses.find(c => c.id === input.campusId) || this.state.campuses[0]
    const orderedStations = input.orderedStationIds
      .map(id => this.state.stations.find(s => s.id === id))
      .filter((s): s is Station => Boolean(s))

    const waypoints =
      input.direction === 'MORNING'
        ? [...orderedStations, ...(campus ? [campus] : [])]
        : [...(campus ? [campus] : []), ...orderedStations]

    const fallback = buildFallbackLineString(waypoints)
    const geometry = input.geometry?.coordinates?.length ? input.geometry : fallback.geometry
    const estimatedDistanceMeters = input.estimatedDistanceMeters ?? fallback.estimatedDistanceMeters
    const estimatedDurationSeconds = input.estimatedDurationSeconds ?? fallback.estimatedDurationSeconds
    const nextVersionNumber = existing ? existing.version + 1 : 1
    const actor = input.actor || 'Transport Officer'
    const nowIso = new Date().toISOString()

    const newVersion = {
      id: makeId('rv'),
      routeId: existing?.id || '',
      versionNumber: nextVersionNumber,
      orderedStationIds: [...input.orderedStationIds],
      geometry,
      estimatedDistanceMeters,
      estimatedDurationSeconds,
      approvedBy: actor,
      approvedAt: nowIso,
    }

    const routeId = existing?.id || makeId('r')
    newVersion.routeId = routeId

    const route: TransportRoute = {
      id: routeId,
      schoolId: this.state.schoolId,
      campusId: campus?.id || input.campusId,
      name: input.name.trim(),
      direction: input.direction,
      startStationId: input.orderedStationIds[0] || '',
      destinationCampusId: campus?.id || input.campusId,
      orderedStationIds: [...input.orderedStationIds],
      geometry,
      estimatedDistanceMeters,
      estimatedDurationSeconds,
      capacityRequirement: Number(input.capacityRequirement ?? existing?.capacityRequirement ?? 30),
      version: nextVersionNumber,
      status: input.status ?? existing?.status ?? 'Active',
      createdBy: existing?.createdBy || actor,
      lastModifiedBy: actor,
      versions: [...(existing?.versions || []), newVersion],
    }

    if (existing) {
      this.state.routes = this.state.routes.map(r => (r.id === route.id ? route : r))
    } else {
      this.state.routes.push(route)
    }

    this.logAudit(
      actor,
      'admin',
      existing ? 'ROUTE_VERSION_SAVED' : 'ROUTE_CREATED',
      'ROUTE',
      route.id,
      `${existing ? 'Updated' : 'Created'} route ${route.name} (v${route.version}) with ${route.orderedStationIds.length} stations`,
    )
    this.persist()
    this.emit('workspace_sync', { entity: 'route', id: route.id })
    return route
  }

  // --- MAPBOX USAGE TRACKING ---
  public recordMapboxCall(type: 'directions' | 'geocoding' | 'matrix' | 'cached_reuse') {
    if (type === 'directions') {
      this.state.mapboxUsage.directionsCalls += 1
      this.state.mapboxUsage.lastDirectionsCallAt = new Date().toISOString()
    } else if (type === 'geocoding') {
      this.state.mapboxUsage.geocodingCalls += 1
    } else if (type === 'matrix') {
      this.state.mapboxUsage.matrixCalls += 1
    } else if (type === 'cached_reuse') {
      this.state.mapboxUsage.cachedRouteReuses += 1
    }
    this.persist()
  }

  // --- GPS INGESTION + BACKEND GEOFENCE & DEVIATION ENGINE ---
  public ingestGpsLocation(input: {
    vehicleId: string
    tripId?: string
    latitude: number
    longitude: number
    speedKmh?: number
    heading?: number
    accuracyMeters?: number
    deviceTimestamp?: string
    source?: 'DRIVER_PHONE' | 'GPS_HARDWARE' | 'SIMULATOR'
  }): {
    event: VehicleLocationEvent
    geofenceEvents: GeofenceEvent[]
    deviationStatus: Trip['deviationStatus']
    deviationDistanceMeters: number
  } {
    const activeTrip = input.tripId
      ? this.state.trips.find(t => t.id === input.tripId)
      : this.state.trips.find(t => t.vehicleId === input.vehicleId && t.status === 'In progress')

    const nowIso = new Date().toISOString()
    const locEvent: VehicleLocationEvent = {
      id: makeId('loc'),
      vehicleId: input.vehicleId,
      tripId: activeTrip?.id || input.tripId || '',
      latitude: Number(input.latitude),
      longitude: Number(input.longitude),
      speedKmh: Number(input.speedKmh ?? 24),
      heading: Number(input.heading ?? 0),
      accuracyMeters: Number(input.accuracyMeters ?? 8),
      deviceTimestamp: input.deviceTimestamp || nowIso,
      receivedAt: nowIso,
      source: input.source || 'DRIVER_PHONE',
    }

    this.state.vehicleLocations.push(locEvent)
    if (this.state.vehicleLocations.length > 600) {
      // Keep historical playback + recent live stream bounded
      this.state.vehicleLocations = this.state.vehicleLocations.slice(-600)
    }
    this.state.mapboxUsage.gpsEventsProcessed += 1

    // 1. Geofence check with debounce / duplicate prevention
    const prevInside = new Set(this.state.vehicleGeofenceMembership[input.vehicleId] || [])
    const nowInside = new Set<string>()
    const emittedGeofences: GeofenceEvent[] = []
    const accuracyBuffer = Math.min(Math.max(locEvent.accuracyMeters, 0), 25)

    for (const gf of this.state.geofences) {
      if (gf.status !== 'Active') continue
      const dist = haversineDistanceMeters(
        locEvent.latitude,
        locEvent.longitude,
        gf.latitude,
        gf.longitude,
      )
      const isInside = dist <= gf.radiusMeters + accuracyBuffer
      if (isInside) {
        nowInside.add(gf.id)
        if (!prevInside.has(gf.id)) {
          const targetName =
            gf.targetType === 'STATION'
              ? this.state.stations.find(s => s.id === gf.targetId)?.name || gf.name
              : this.state.campuses.find(c => c.id === gf.targetId)?.name || gf.name
          const gfe: GeofenceEvent = {
            id: makeId('gfe'),
            vehicleId: input.vehicleId,
            tripId: activeTrip?.id || '',
            geofenceId: gf.id,
            targetType: gf.targetType,
            targetId: gf.targetId,
            targetName,
            eventType: 'ENTER',
            latitude: locEvent.latitude,
            longitude: locEvent.longitude,
            occurredAt: nowIso,
          }
          this.state.geofenceEvents.unshift(gfe)
          emittedGeofences.push(gfe)
          this.handleGeofenceEntrySideEffects(gfe, activeTrip)
        }
      } else if (prevInside.has(gf.id)) {
        const targetName =
          gf.targetType === 'STATION'
            ? this.state.stations.find(s => s.id === gf.targetId)?.name || gf.name
            : this.state.campuses.find(c => c.id === gf.targetId)?.name || gf.name
        const gfe: GeofenceEvent = {
          id: makeId('gfe'),
          vehicleId: input.vehicleId,
          tripId: activeTrip?.id || '',
          geofenceId: gf.id,
          targetType: gf.targetType,
          targetId: gf.targetId,
          targetName,
          eventType: 'EXIT',
          latitude: locEvent.latitude,
          longitude: locEvent.longitude,
          occurredAt: nowIso,
        }
        this.state.geofenceEvents.unshift(gfe)
        emittedGeofences.push(gfe)
      }
    }
    this.state.vehicleGeofenceMembership[input.vehicleId] = Array.from(nowInside)
    if (this.state.geofenceEvents.length > 200) {
      this.state.geofenceEvents.length = 200
    }

    // 2. Route deviation check using cached route geometry (ZERO Mapbox API calls!)
    let deviationStatus: Trip['deviationStatus'] = 'On route'
    let deviationDistanceMeters = 0
    if (activeTrip && activeTrip.routeGeometrySnapshot.coordinates.length > 0) {
      deviationDistanceMeters = distancePointToLineStringMeters(
        locEvent.latitude,
        locEvent.longitude,
        activeTrip.routeGeometrySnapshot.coordinates,
      )
      if (deviationDistanceMeters > 450) deviationStatus = 'Off route'
      else if (deviationDistanceMeters > 180) deviationStatus = 'Minor deviation'

      activeTrip.deviationStatus = deviationStatus
      activeTrip.deviationDistanceMeters = deviationDistanceMeters

      // Advance current station index if entering a station on this trip
      for (const gfe of emittedGeofences) {
        if (gfe.eventType === 'ENTER' && gfe.targetType === 'STATION') {
          const stationIdx = activeTrip.orderedStationIdsSnapshot.indexOf(gfe.targetId)
          if (stationIdx >= 0) {
            activeTrip.currentStationIndex = Math.max(activeTrip.currentStationIndex, stationIdx)
          }
        }
      }
    }

    this.persist()
    this.emit('gps_update', {
      vehicleId: input.vehicleId,
      tripId: activeTrip?.id || '',
      location: locEvent,
      geofenceEvents: emittedGeofences,
      deviationStatus,
      deviationDistanceMeters,
    })

    return { event: locEvent, geofenceEvents: emittedGeofences, deviationStatus, deviationDistanceMeters }
  }

  /**
   * CRITICAL BUSINESS RULE:
   * Entering a station or school geofence updates approach notifications,
   * but NEVER automatically marks a student as boarded, disembarked, or delivered.
   */
  private handleGeofenceEntrySideEffects(gfe: GeofenceEvent, activeTrip?: Trip) {
    if (!activeTrip) return
    const vehicle = this.state.vehicles.find(v => v.id === gfe.vehicleId)
    const reg = vehicle?.registrationNumber || gfe.vehicleId

    if (gfe.targetType === 'STATION') {
      for (const journey of this.state.journeys) {
        if (
          journey.tripId === activeTrip.id &&
          journey.pickupStationId === gfe.targetId &&
          journey.journeyStatus === 'Pickup scheduled'
        ) {
          journey.journeyStatus = 'Bus approaching'
          journey.milestones.push({
            status: 'Bus approaching',
            timestamp: gfe.occurredAt,
            actor: 'Geofence Engine',
            note: `Vehicle ${reg} entered ${gfe.targetName} geofence — awaiting Matron boarding confirmation.`,
          })
          const student = this.state.students.find(s => s.id === journey.studentId)
          if (student?.parentId) {
            void this.notifyParent(student.parentId, {
              eventType: 'BUS_APPROACHING',
              subject: `Bus ${reg} approaching ${gfe.targetName}`,
              message: `Go Drop: Bus ${reg} has entered ${gfe.targetName} station geofence for ${student.name}. Track live at ${getParentPortalUrl()}.`,
              tripId: activeTrip.id,
              studentId: student.id,
            })
          }
        }
      }
    } else if (gfe.targetType === 'CAMPUS') {
      for (const journey of this.state.journeys) {
        if (
          journey.tripId === activeTrip.id &&
          journey.destinationCampusId === gfe.targetId &&
          (journey.journeyStatus === 'Student boarded' || journey.journeyStatus === 'In transit')
        ) {
          // NOTE: Intentionally stops at 'School geofence reached' — student stays on board until Matron confirms!
          journey.journeyStatus = 'School geofence reached'
          journey.milestones.push({
            status: 'School geofence reached',
            timestamp: gfe.occurredAt,
            actor: 'Geofence Engine',
            note: `Vehicle ${reg} arrived at ${gfe.targetName}. Student still requires Matron disembark/handover verification.`,
          })
          const student = this.state.students.find(s => s.id === journey.studentId)
          if (student?.parentId) {
            void this.notifyParent(student.parentId, {
              eventType: 'GEOFENCE_ARRIVAL',
              subject: `Bus ${reg} arrived at ${gfe.targetName}`,
              message: `Go Drop: Bus ${reg} has entered ${gfe.targetName} campus gate with ${student.name}. Awaiting Matron disembark & handover confirmation.`,
              tripId: activeTrip.id,
              studentId: student.id,
            })
          }
        }
      }
    }
  }

  // --- STEP-BY-STEP ROUTE SIMULATOR TICK (for interactive testing) ---
  public simulateVehicleStep(vehicleId: string, stepDelta = 1) {
    const trip = this.state.trips.find(t => t.vehicleId === vehicleId && t.status === 'In progress')
    if (!trip || !trip.routeGeometrySnapshot.coordinates.length) return null

    const coords = trip.routeGeometrySnapshot.coordinates
    const locs = this.state.vehicleLocations.filter(
      l => l.vehicleId === vehicleId && l.tripId === trip.id,
    )
    const latest = locs[locs.length - 1]

    // Find closest index on route geometry
    let closestIdx = 0
    if (latest) {
      let bestDist = Infinity
      coords.forEach((c, i) => {
        const d = haversineDistanceMeters(latest.latitude, latest.longitude, c[1], c[0])
        if (d < bestDist) {
          bestDist = d
          closestIdx = i
        }
      })
    }

    const nextIdx = Math.min(coords.length - 1, Math.max(0, closestIdx + stepDelta))
    const targetCoord = coords[nextIdx]
    const prevCoord = coords[Math.max(0, nextIdx - 1)]
    const heading =
      nextIdx > 0
        ? bearingDegrees(prevCoord[1], prevCoord[0], targetCoord[1], targetCoord[0])
        : 90

    return this.ingestGpsLocation({
      vehicleId,
      tripId: trip.id,
      latitude: targetCoord[1],
      longitude: targetCoord[0],
      speedKmh: nextIdx === coords.length - 1 ? 0 : 28,
      heading: Math.round(heading),
      accuracyMeters: 6,
      source: 'SIMULATOR',
    })
  }

  // --- MATRON ATTENDANCE CONFIRMATION (Idempotent for offline sync) ---
  public recordAttendanceEvent(input: {
    studentJourneyId: string
    eventType: AttendanceEventType
    stationId: string
    recordedBy: string
    recordedRole: string
    verificationMethod?: AttendanceEvent['verificationMethod']
    note?: string
    latitude?: number
    longitude?: number
    recordedAt?: string
    clientEventId?: string
  }): { journey: StudentJourney; duplicate: boolean } | null {
    const journey = this.state.journeys.find(j => j.id === input.studentJourneyId)
    if (!journey) return null

    if (
      input.clientEventId &&
      journey.attendanceEvents.some(e => e.clientEventId === input.clientEventId)
    ) {
      return { journey, duplicate: true }
    }

    const nowIso = input.recordedAt || new Date().toISOString()
    const event: AttendanceEvent = {
      id: makeId('att'),
      studentJourneyId: journey.id,
      tripId: journey.tripId,
      studentId: journey.studentId,
      eventType: input.eventType,
      stationId: input.stationId,
      latitude: input.latitude,
      longitude: input.longitude,
      recordedBy: input.recordedBy,
      recordedRole: input.recordedRole,
      recordedAt: nowIso,
      verificationMethod: input.verificationMethod || 'MATRON_CONFIRMED',
      note: input.note,
      clientEventId: input.clientEventId,
    }
    journey.attendanceEvents.push(event)

    const statusMap: Record<AttendanceEventType, JourneyMilestoneStatus> = {
      BOARDING: 'Student boarded',
      ABSENCE: 'Absent',
      DISEMBARKING: 'Student disembarked',
      HANDOVER: 'School handover confirmed',
      WRONG_STATION: 'Exception',
      WRONG_BUS: 'Exception',
      EMERGENCY_TRANSFER: 'In transit',
    }
    const nextStatus = statusMap[input.eventType]
    journey.journeyStatus = nextStatus
    journey.milestones.push({
      status: nextStatus,
      timestamp: nowIso,
      actor: `${input.recordedBy} (${input.recordedRole})`,
      note: input.note || `Confirmed ${input.eventType.toLowerCase().replace('_', ' ')}`,
    })

    if (input.eventType === 'HANDOVER') {
      journey.journeyStatus = 'Journey completed'
      journey.completedAt = nowIso
      journey.milestones.push({
        status: 'Journey completed',
        timestamp: nowIso,
        actor: 'System',
        note: 'Safe handover verified; student journey completed.',
      })
    }

    const student = this.state.students.find(s => s.id === journey.studentId)
    const station = this.state.stations.find(s => s.id === input.stationId)
    this.logAudit(
      input.recordedBy,
      input.recordedRole,
      `ATTENDANCE_${input.eventType}`,
      'STUDENT_JOURNEY',
      journey.id,
      `${input.recordedBy} recorded ${input.eventType} for ${student?.name || journey.studentId}`,
    )

    if (student?.parentId) {
      const eventTypeMap: Record<AttendanceEventType, NotificationEventType> = {
        BOARDING: 'STUDENT_BOARDED',
        DISEMBARKING: 'STUDENT_HANDOVER',
        HANDOVER: 'STUDENT_HANDOVER',
        ABSENCE: 'ATTENDANCE_ALERT',
        WRONG_STATION: 'ATTENDANCE_ALERT',
        WRONG_BUS: 'ATTENDANCE_ALERT',
        EMERGENCY_TRANSFER: 'VEHICLE_TRANSFER',
      }
      const stationName = station?.name || 'assigned stop'
      const actionLabels: Record<AttendanceEventType, string> = {
        BOARDING: `boarded the bus at ${stationName}`,
        DISEMBARKING: `disembarked safely at ${stationName}`,
        HANDOVER: `completed school handover at ${stationName}`,
        ABSENCE: `was marked absent at ${stationName}`,
        WRONG_STATION: `check-in flagged at an unexpected station (${stationName})`,
        WRONG_BUS: `check-in flagged on another bus (${stationName})`,
        EMERGENCY_TRANSFER: `was transferred safely to the replacement vehicle`,
      }
      void this.notifyParent(student.parentId, {
        eventType: eventTypeMap[input.eventType],
        subject: `${student.name}: ${nextStatus}`,
        message: `Go Drop: ${student.name} ${actionLabels[input.eventType]} (verified by ${input.recordedBy}). View timeline at ${getParentPortalUrl()}.`,
        tripId: journey.tripId,
        studentId: student.id,
      })
    }

    this.persist()
    this.emit('attendance_event', { journeyId: journey.id, event })
    return { journey, duplicate: false }
  }

  // --- EMERGENCY INCIDENT & VEHICLE TRANSFER WORKFLOW ---
  public reportIncident(input: {
    tripId: string
    vehicleId: string
    title: string
    incidentType: SafetyIncident['incidentType']
    severity: SafetyIncident['severity']
    description: string
    reportedBy: string
    latitude?: number
    longitude?: number
  }): SafetyIncident {
    const latestLoc = [...this.state.vehicleLocations]
      .reverse()
      .find(l => l.vehicleId === input.vehicleId)

    const affectedJourneys = this.state.journeys.filter(
      j => j.tripId === input.tripId && j.currentVehicleId === input.vehicleId,
    )

    const incident: SafetyIncident = {
      id: makeId('inc'),
      schoolId: this.state.schoolId,
      tripId: input.tripId,
      vehicleId: input.vehicleId,
      title: input.title,
      incidentType: input.incidentType,
      severity: input.severity,
      latitude: input.latitude ?? latestLoc?.latitude,
      longitude: input.longitude ?? latestLoc?.longitude,
      locationTimestamp: latestLoc?.receivedAt,
      description: input.description,
      status: 'Open',
      reportedBy: input.reportedBy,
      reportedAt: new Date().toISOString(),
      notifiedManagement: true,
      notifiedParentsCount: affectedJourneys.length,
    }
    this.state.incidents.unshift(incident)
    this.logAudit(
      input.reportedBy,
      'staff',
      'INCIDENT_REPORTED',
      'INCIDENT',
      incident.id,
      `Reported ${incident.severity} ${incident.incidentType}: ${incident.title}`,
    )

    const vehicle = this.state.vehicles.find(v => v.id === input.vehicleId)
    const reg = vehicle?.registrationNumber || input.vehicleId
    const notifiedParents = new Set<string>()
    for (const j of affectedJourneys) {
      const student = this.state.students.find(s => s.id === j.studentId)
      if (student?.parentId && !notifiedParents.has(student.parentId)) {
        notifiedParents.add(student.parentId)
        void this.notifyParent(student.parentId, {
          eventType: 'INCIDENT_ALERT',
          subject: `Safety Notice (${reg}): ${incident.title}`,
          message: `Go Drop Safety Alert for ${student.name}: ${incident.incidentType} (${incident.severity}) reported on ${reg}. ${incident.description || ''} Live updates at ${getParentPortalUrl()}.`,
          tripId: incident.tripId,
          studentId: student.id,
          incidentId: incident.id,
        })
      }
    }

    this.persist()
    this.emit('incident_event', incident)
    return incident
  }

  public executeVehicleTransfer(input: {
    incidentId: string
    originalVehicleId: string
    replacementVehicleId: string
    tripId: string
    authorisedBy: string
    reason: string
  }): { transferredCount: number; incident: SafetyIncident } | { error: string } {
    const incident = this.state.incidents.find(i => i.id === input.incidentId)
    const replacement = this.state.vehicles.find(v => v.id === input.replacementVehicleId)
    if (!incident || !replacement) return { error: 'Incident or replacement vehicle not found.' }
    if (replacement.id === input.originalVehicleId) {
      return { error: 'Replacement vehicle must be different from the affected vehicle.' }
    }

    const onboardJourneys = this.state.journeys.filter(
      j =>
        j.tripId === input.tripId &&
        j.currentVehicleId === input.originalVehicleId &&
        ['Student boarded', 'In transit', 'School geofence reached', 'Bus approaching', 'Pickup scheduled'].includes(j.journeyStatus),
    )

    if (onboardJourneys.length > replacement.seatingCapacity) {
      return {
        error: `Replacement vehicle ${replacement.registrationNumber} only has ${replacement.seatingCapacity} seats for ${onboardJourneys.length} assigned students.`,
      }
    }

    const latestOrigLoc = [...this.state.vehicleLocations]
      .reverse()
      .find(l => l.vehicleId === input.originalVehicleId)
    const transferLat = incident.latitude ?? latestOrigLoc?.latitude ?? -6.7697
    const transferLng = incident.longitude ?? latestOrigLoc?.longitude ?? 39.2328
    const nowIso = new Date().toISOString()

    // Transfer vehicle pointer on active trip and preserve original journey IDs!
    const trip = this.state.trips.find(t => t.id === input.tripId)
    if (trip) {
      trip.vehicleId = replacement.id
    }

    for (const journey of onboardJourneys) {
      journey.transfers.push({
        id: makeId('trf'),
        studentJourneyId: journey.id,
        originalVehicleId: input.originalVehicleId,
        replacementVehicleId: replacement.id,
        transferLatitude: transferLat,
        transferLongitude: transferLng,
        authorisedBy: input.authorisedBy,
        transferredAt: nowIso,
        reason: input.reason,
      })
      journey.currentVehicleId = replacement.id
      journey.milestones.push({
        status: 'In transit',
        timestamp: nowIso,
        actor: input.authorisedBy,
        note: `Emergency transfer from ${input.originalVehicleId} to ${replacement.registrationNumber} (${input.reason}). Journey ID preserved.`,
      })
    }

    // Seed replacement vehicle position at the transfer point
    this.ingestGpsLocation({
      vehicleId: replacement.id,
      tripId: input.tripId,
      latitude: transferLat,
      longitude: transferLng,
      speedKmh: 0,
      heading: 90,
      accuracyMeters: 8,
      source: 'SIMULATOR',
    })

    incident.replacementVehicleId = replacement.id
    incident.status = 'Investigating'

    this.logAudit(
      input.authorisedBy,
      'admin',
      'EMERGENCY_VEHICLE_TRANSFER',
      'INCIDENT',
      incident.id,
      `Transferred ${onboardJourneys.length} student journeys to ${replacement.registrationNumber}`,
    )

    const notifiedTransferParents = new Set<string>()
    for (const j of onboardJourneys) {
      const student = this.state.students.find(s => s.id === j.studentId)
      if (student?.parentId && !notifiedTransferParents.has(student.parentId)) {
        notifiedTransferParents.add(student.parentId)
        void this.notifyParent(student.parentId, {
          eventType: 'VEHICLE_TRANSFER',
          subject: `Vehicle update for ${student.name}: Now on ${replacement.registrationNumber}`,
          message: `Go Drop Update: ${student.name} has been safely transferred to replacement bus ${replacement.registrationNumber} (${input.reason}). Track live at ${getParentPortalUrl()}.`,
          tripId: input.tripId,
          studentId: student.id,
          incidentId: incident.id,
        })
      }
    }

    this.persist()
    this.emit('workspace_sync', { entity: 'transfer', incidentId: incident.id })
    return { transferredCount: onboardJourneys.length, incident }
  }

  // --- GENERIC ENTITY UPSERTS (Students, Parents, Staff, Vehicles, Trips) ---
  public upsertStudent(input: Partial<StudentRecord> & { name: string }, parentInput?: Partial<ParentGuardian>): StudentRecord {
    let parentId = input.parentId || ''
    if (!parentId && parentInput?.name) {
      const createdParent = this.upsertParent({
        name: parentInput.name,
        phone: parentInput.phone || '',
        email: parentInput.email || '',
        relationship: (parentInput.relationship as ParentGuardian['relationship']) || 'Guardian',
        accountStatus: 'Pending activation',
      })
      parentId = createdParent.id
    }
    const existing = input.id ? this.state.students.find(s => s.id === input.id) : undefined
    const student: StudentRecord = {
      id: existing?.id || makeId('st'),
      schoolId: this.state.schoolId,
      name: input.name.trim(),
      admission: input.admission ?? existing?.admission ?? `GD-${Math.floor(1000 + Math.random() * 9000)}`,
      dob: input.dob ?? existing?.dob ?? '',
      gender: input.gender ?? existing?.gender ?? '',
      campusId: input.campusId ?? existing?.campusId ?? this.state.campuses[0]?.id ?? '',
      grade: input.grade ?? existing?.grade ?? '',
      parentId: parentId || existing?.parentId || '',
      pickupStationId: input.pickupStationId ?? existing?.pickupStationId ?? '',
      dropoffStationId: input.dropoffStationId ?? existing?.dropoffStationId ?? '',
      routeId: input.routeId ?? existing?.routeId ?? '',
      vehicleId: input.vehicleId ?? existing?.vehicleId ?? '',
      pickupLatitude: input.pickupLatitude ?? existing?.pickupLatitude,
      pickupLongitude: input.pickupLongitude ?? existing?.pickupLongitude,
      pickupAddress: input.pickupAddress ?? existing?.pickupAddress,
      notes: input.notes ?? existing?.notes ?? '',
      status: input.status ?? existing?.status ?? 'Active',
    }
    if (existing) {
      this.state.students = this.state.students.map(s => (s.id === student.id ? student : s))
    } else {
      this.state.students.push(student)
      // Automatically create a journey record if an active trip uses the student's route/vehicle
      const matchingTrip = this.state.trips.find(
        t => (t.routeId === student.routeId || t.vehicleId === student.vehicleId) && t.status !== 'Completed',
      )
      if (matchingTrip) {
        this.state.journeys.push({
          id: makeId('j'),
          studentId: student.id,
          tripId: matchingTrip.id,
          pickupStationId: student.pickupStationId,
          destinationCampusId: student.campusId || this.state.campuses[0]?.id || 'c1',
          currentVehicleId: matchingTrip.vehicleId,
          journeyStatus: 'Pickup scheduled',
          milestones: [
            {
              status: 'Pickup scheduled',
              timestamp: new Date().toISOString(),
              actor: 'System',
              note: 'Assigned to trip manifest automatically.',
            },
          ],
          attendanceEvents: [],
          transfers: [],
          startedAt: new Date().toISOString(),
        })
      }
    }
    this.persist()
    this.emit('workspace_sync', { entity: 'student', id: student.id })
    return student
  }

  public upsertParent(input: Partial<ParentGuardian> & { name: string }): ParentGuardian {
    const existing = input.id ? this.state.parents.find(p => p.id === input.id) : undefined
    const parent: ParentGuardian = {
      id: existing?.id || makeId('p'),
      schoolId: this.state.schoolId,
      name: input.name.trim(),
      phone: input.phone ?? existing?.phone ?? '',
      email: input.email ?? existing?.email ?? '',
      relationship: input.relationship ?? existing?.relationship ?? 'Guardian',
      accountStatus: input.accountStatus ?? existing?.accountStatus ?? 'Pending activation',
      smsEnabled: input.smsEnabled ?? existing?.smsEnabled ?? true,
      emailEnabled: input.emailEnabled ?? existing?.emailEnabled ?? true,
      lastLoginAt: existing?.lastLoginAt,
    }
    if (existing) {
      this.state.parents = this.state.parents.map(p => (p.id === parent.id ? parent : p))
    } else {
      this.state.parents.push(parent)
    }
    this.persist()
    this.emit('workspace_sync', { entity: 'parent', id: parent.id })
    return this.serializeParent(parent)
  }

  public upsertStaff(input: Partial<StaffMember> & { name: string }): StaffMember {
    const existing = input.id ? this.state.staff.find(f => f.id === input.id) : undefined
    const member: StaffMember = {
      id: existing?.id || makeId('f'),
      schoolId: this.state.schoolId,
      name: input.name.trim(),
      role: input.role ?? existing?.role ?? 'Driver',
      phone: input.phone ?? existing?.phone ?? '',
      status: input.status ?? existing?.status ?? 'Active',
    }
    if (existing) {
      this.state.staff = this.state.staff.map(f => (f.id === member.id ? member : f))
    } else {
      this.state.staff.push(member)
    }
    this.persist()
    this.emit('workspace_sync', { entity: 'staff', id: member.id })
    return member
  }

  public upsertVehicle(input: Partial<Vehicle> & { registrationNumber: string }): Vehicle {
    const existing = input.id ? this.state.vehicles.find(v => v.id === input.id) : undefined
    const vehicle: Vehicle = {
      id: existing?.id || makeId('v'),
      schoolId: this.state.schoolId,
      registrationNumber: input.registrationNumber.trim(),
      vehicleName: input.vehicleName ?? existing?.vehicleName ?? input.registrationNumber.trim(),
      seatingCapacity: Number(input.seatingCapacity ?? existing?.seatingCapacity ?? 30),
      gpsSource: input.gpsSource ?? existing?.gpsSource ?? 'Driver phone',
      status: input.status ?? existing?.status ?? 'Active',
      assignedDriverId: input.assignedDriverId ?? existing?.assignedDriverId,
      assignedMatronId: input.assignedMatronId ?? existing?.assignedMatronId,
    }
    if (existing) {
      this.state.vehicles = this.state.vehicles.map(v => (v.id === vehicle.id ? vehicle : v))
    } else {
      this.state.vehicles.push(vehicle)
    }
    this.persist()
    this.emit('workspace_sync', { entity: 'vehicle', id: vehicle.id })
    return vehicle
  }

  public upsertTrip(
    input: Partial<Trip> & { id?: string; name?: string; routeId?: string; vehicleId?: string },
  ): Trip {
    const existing = input.id ? this.state.trips.find(t => t.id === input.id) : undefined
    const routeId = input.routeId || existing?.routeId || this.state.routes[0]?.id || ''
    const route = this.state.routes.find(r => r.id === routeId) || this.state.routes[0]
    const vehicleId = input.vehicleId || existing?.vehicleId || this.state.vehicles[0]?.id || ''
    const nowIso = new Date().toISOString()
    const nextStatus = input.status ?? existing?.status ?? 'Scheduled'
    const tripName = (input.name ?? existing?.name ?? route?.name ?? 'Scheduled Trip').trim()
    const direction = input.direction ?? existing?.direction ?? route?.direction ?? 'MORNING'
    const baseCoords = route?.geometry?.coordinates || []
    const directionalGeometry: GeoLineString =
      existing?.routeGeometrySnapshot ??
      (direction === 'AFTERNOON' && route?.direction === 'MORNING' && baseCoords.length > 1
        ? { type: 'LineString', coordinates: [...baseCoords].reverse() }
        : route?.geometry ?? { type: 'LineString', coordinates: [] })
    const baseStops = [...(route?.orderedStationIds || [])]
    const directionalStops =
      existing?.orderedStationIdsSnapshot ??
      (direction === 'AFTERNOON' && route?.direction === 'MORNING'
        ? baseStops.reverse()
        : baseStops)

    const trip: Trip = {
      id: existing?.id || makeId('t'),
      schoolId: this.state.schoolId,
      name: tripName,
      direction,
      routeId: route?.id || routeId,
      routeVersionNumber: existing?.routeVersionNumber ?? route?.version ?? 1,
      routeGeometrySnapshot: directionalGeometry,
      orderedStationIdsSnapshot: directionalStops,
      vehicleId,
      driverId: input.driverId ?? existing?.driverId ?? '',
      matronId: input.matronId ?? existing?.matronId ?? '',
      scheduledStart: input.scheduledStart ?? existing?.scheduledStart ?? '07:00',
      scheduledEnd: input.scheduledEnd ?? existing?.scheduledEnd,
      actualStart:
        nextStatus === 'In progress' && !existing?.actualStart
          ? nowIso
          : existing?.actualStart,
      completedAt:
        nextStatus === 'Completed' && !existing?.completedAt
          ? nowIso
          : existing?.completedAt,
      date: input.date ?? existing?.date ?? nowIso.slice(0, 10),
      status: nextStatus,
      currentStationIndex: existing?.currentStationIndex ?? 0,
      deviationStatus: existing?.deviationStatus ?? 'On route',
      deviationDistanceMeters: existing?.deviationDistanceMeters ?? 0,
    }

    if (existing) {
      this.state.trips = this.state.trips.map(t => (t.id === trip.id ? trip : t))
    } else {
      this.state.trips.push(trip)
      // Automatically populate trip manifest journeys for students assigned to this route
      const routeStudents = this.state.students.filter(s => s.routeId === trip.routeId && s.status === 'Active')
      for (const st of routeStudents) {
        this.state.journeys.push({
          id: makeId('j'),
          studentId: st.id,
          tripId: trip.id,
          pickupStationId: st.pickupStationId,
          destinationCampusId: st.campusId || route?.destinationCampusId || 'c1',
          currentVehicleId: trip.vehicleId,
          journeyStatus: 'Pickup scheduled',
          milestones: [
            { status: 'Pickup scheduled', timestamp: nowIso, actor: 'Trip Engine' },
          ],
          attendanceEvents: [],
          transfers: [],
          startedAt: nowIso,
        })
      }
    }

    // If trip transitions to In progress and has no location yet for this trip, place bus at route start
    if (
      trip.status === 'In progress' &&
      trip.routeGeometrySnapshot.coordinates.length > 0 &&
      !this.state.vehicleLocations.some(l => l.tripId === trip.id)
    ) {
      const startCoord = trip.routeGeometrySnapshot.coordinates[0]
      this.ingestGpsLocation({
        vehicleId: trip.vehicleId,
        tripId: trip.id,
        latitude: startCoord[1],
        longitude: startCoord[0],
        speedKmh: 18,
        heading: 90,
        source: 'SIMULATOR',
      })
    }

    this.logAudit(
      'Transport Officer',
      'officer',
      existing ? 'TRIP_UPDATED' : 'TRIP_CREATED',
      'TRIP',
      trip.id,
      `${existing ? 'Updated' : 'Created'} trip ${trip.name} (${trip.status})`,
    )

    if (trip.status === 'In progress' && existing?.status !== 'In progress') {
      const reg =
        this.state.vehicles.find(v => v.id === trip.vehicleId)?.registrationNumber || trip.vehicleId
      const routeParents = new Set<string>()
      const routeStudents = this.state.students.filter(
        s => s.routeId === trip.routeId && s.status === 'Active',
      )
      for (const st of routeStudents) {
        if (st.parentId && !routeParents.has(st.parentId)) {
          routeParents.add(st.parentId)
          void this.notifyParent(st.parentId, {
            eventType: 'TRIP_STARTED',
            subject: `${trip.name} has departed (${reg})`,
            message: `Go Drop: ${trip.name} on bus ${reg} has started. Track ${st.name}'s live bus location at ${getParentPortalUrl()}.`,
            tripId: trip.id,
            studentId: st.id,
          })
        }
      }
    }

    this.persist()
    this.emit('workspace_sync', { entity: 'trip', id: trip.id })
    return trip
  }

  // --- SMS & EMAIL NOTIFICATIONS ---
  public async notifyParent(
    parentId: string,
    input: {
      eventType: NotificationEventType
      subject?: string
      message: string
      channels?: NotificationChannel[]
      tripId?: string
      studentId?: string
      incidentId?: string
      ignorePreferences?: boolean
    },
  ): Promise<NotificationLogEntry[]> {
    const parent = this.state.parents.find(p => p.id === parentId)
    if (!parent) return []

    const wantedChannels: NotificationChannel[] = input.channels?.length
      ? input.channels
      : ['SMS', 'EMAIL']
    const entries: NotificationLogEntry[] = []

    for (const channel of wantedChannels) {
      if (channel === 'SMS') {
        if (!input.ignorePreferences && parent.smsEnabled === false) continue
        if (!parent.phone?.trim()) continue
        const result = await dispatchSms({
          channel: 'SMS',
          to: parent.phone,
          message: input.message,
          eventType: input.eventType,
          metadata: { parentId: parent.id, tripId: input.tripId, studentId: input.studentId },
        })
        const entry: NotificationLogEntry = {
          id: makeId('ntf'),
          schoolId: this.state.schoolId,
          channel: 'SMS',
          eventType: input.eventType,
          recipientParentId: parent.id,
          recipientName: parent.name,
          recipientAddress: parent.phone,
          message: input.message,
          provider: result.provider,
          status: result.status,
          providerMessageId: result.providerMessageId,
          error: result.error,
          tripId: input.tripId,
          studentId: input.studentId,
          incidentId: input.incidentId,
          createdAt: new Date().toISOString(),
        }
        this.state.notifications.unshift(entry)
        entries.push(entry)
      } else if (channel === 'EMAIL') {
        if (!input.ignorePreferences && parent.emailEnabled === false) continue
        if (!parent.email?.trim()) continue
        const result = await dispatchEmail({
          channel: 'EMAIL',
          to: parent.email,
          subject: input.subject || 'Go Drop Transport Update',
          message: input.message,
          eventType: input.eventType,
          metadata: { parentId: parent.id, tripId: input.tripId, studentId: input.studentId },
        })
        const entry: NotificationLogEntry = {
          id: makeId('ntf'),
          schoolId: this.state.schoolId,
          channel: 'EMAIL',
          eventType: input.eventType,
          recipientParentId: parent.id,
          recipientName: parent.name,
          recipientAddress: parent.email,
          subject: input.subject || 'Go Drop Transport Update',
          message: input.message,
          provider: result.provider,
          status: result.status,
          providerMessageId: result.providerMessageId,
          error: result.error,
          tripId: input.tripId,
          studentId: input.studentId,
          incidentId: input.incidentId,
          createdAt: new Date().toISOString(),
        }
        this.state.notifications.unshift(entry)
        entries.push(entry)
      }
    }

    if (this.state.notifications.length > 250) {
      this.state.notifications.length = 250
    }
    if (entries.length > 0) {
      this.persist()
      this.emit('notification_event', { count: entries.length, eventType: input.eventType })
    }
    return entries
  }

  public async sendAdminBroadcast(input: {
    targetParentIds?: string[]
    routeId?: string
    channels: NotificationChannel[]
    subject: string
    message: string
    actor: string
  }): Promise<NotificationLogEntry[]> {
    let targetIds = input.targetParentIds?.length ? input.targetParentIds : []
    if (!targetIds.length && input.routeId) {
      const set = new Set<string>()
      for (const st of this.state.students) {
        if (st.routeId === input.routeId && st.parentId) set.add(st.parentId)
      }
      targetIds = Array.from(set)
    }
    if (!targetIds.length) {
      targetIds = this.state.parents.map(p => p.id)
    }

    const allEntries: NotificationLogEntry[] = []
    for (const pid of targetIds) {
      const sent = await this.notifyParent(pid, {
        eventType: 'ANNOUNCEMENT',
        channels: input.channels,
        subject: input.subject,
        message: input.message,
      })
      allEntries.push(...sent)
    }

    this.logAudit(
      input.actor,
      'admin',
      'NOTIFICATION_BROADCAST',
      'NOTIFICATION',
      allEntries[0]?.id || 'broadcast',
      `Dispatched ${allEntries.length} ${input.channels.join('/')} notifications (${input.subject})`,
    )
    this.persist()
    this.emit('workspace_sync', { entity: 'notification' })
    return allEntries
  }

  // --- PARENT CREDENTIAL ACCOUNTS & AUTH ---
  private findParentByIdentifier(identifier: string): ParentGuardian | undefined {
    const trimmed = identifier.trim()
    if (!trimmed) return undefined
    const lower = trimmed.toLowerCase()
    const digitsOnly = trimmed.replace(/\D/g, '')
    return this.state.parents.find(p => {
      if (p.email && p.email.trim().toLowerCase() === lower) return true
      if (digitsOnly.length >= 6 && p.phone.replace(/\D/g, '') === digitsOnly) return true
      return false
    })
  }

  public async issueParentCredentials(
    parentId: string,
    options?: { customPassword?: string; sendInvite?: boolean; actor?: string },
  ): Promise<
    | { parent: ParentGuardian; temporaryPasscode: string; notifications: NotificationLogEntry[] }
    | { error: string }
  > {
    const parent = this.state.parents.find(p => p.id === parentId)
    if (!parent) return { error: 'Parent record not found.' }
    if (!parent.email?.trim() && !parent.phone?.trim()) {
      return { error: 'Parent must have an email address or phone number before issuing login credentials.' }
    }

    const temporaryPasscode = options?.customPassword?.trim() || generateTempPasscode()
    if (temporaryPasscode.length < 6) {
      return { error: 'Passcode must be at least 6 characters.' }
    }

    this.state.parentCredentials[parent.id] = {
      passwordHash: hashPassword(temporaryPasscode),
      mustChangePassword: !options?.customPassword,
      updatedAt: new Date().toISOString(),
    }
    parent.accountStatus = options?.customPassword ? 'Active' : 'Invited'

    let notifications: NotificationLogEntry[] = []
    if (options?.sendInvite !== false) {
      const loginId = parent.email || parent.phone
      const portalUrl = getParentPortalUrl()
      notifications = await this.notifyParent(parent.id, {
        eventType: 'PARENT_INVITE',
        subject: `${this.state.schoolName} Parent Tracking Portal Credentials`,
        message: `Hello ${parent.name}, your Go Drop Parent Portal account is ready. Sign in at ${portalUrl} with ID: ${loginId} and temporary passcode: ${temporaryPasscode}`,
        ignorePreferences: true,
      })
    }

    this.logAudit(
      options?.actor || 'School Admin',
      'admin',
      'PARENT_CREDENTIALS_ISSUED',
      'PARENT',
      parent.id,
      `Issued login credentials for ${parent.name}`,
    )
    this.persist()
    this.emit('workspace_sync', { entity: 'parent', id: parent.id })
    return {
      parent: this.serializeParent(parent),
      temporaryPasscode,
      notifications,
    }
  }

  public authenticateParent(
    identifier: string,
    password: string,
  ): { parent: ParentGuardian; mustChangePassword: boolean } | { error: string } {
    const parent = this.findParentByIdentifier(identifier)
    if (!parent) {
      return { error: 'Invalid email/phone or password.' }
    }
    const cred = this.state.parentCredentials[parent.id]
    if (!cred || !verifyPassword(password, cred.passwordHash)) {
      return { error: 'Invalid email/phone or password.' }
    }

    parent.lastLoginAt = new Date().toISOString()
    parent.accountStatus = 'Active'
    this.logAudit(
      parent.name,
      'parent',
      'PARENT_LOGIN',
      'PARENT',
      parent.id,
      `Parent ${parent.name} signed in to tracking portal`,
    )
    this.persist()
    return {
      parent: this.serializeParent(parent),
      mustChangePassword: cred.mustChangePassword,
    }
  }

  public async activateParentAccount(input: {
    identifier: string
    admissionNumber: string
    newPassword: string
  }): Promise<{ parent: ParentGuardian } | { error: string }> {
    const parent = this.findParentByIdentifier(input.identifier)
    if (!parent) {
      return { error: 'No parent account matches that email or phone number.' }
    }
    const normalizedAdm = input.admissionNumber.trim().toLowerCase()
    const linkedMatch = this.state.students.some(
      s => s.parentId === parent.id && s.admission.trim().toLowerCase() === normalizedAdm,
    )
    if (!linkedMatch) {
      return { error: 'Student admission number does not match any child linked to this parent.' }
    }
    if (input.newPassword.trim().length < 6) {
      return { error: 'Password must be at least 6 characters.' }
    }

    this.state.parentCredentials[parent.id] = {
      passwordHash: hashPassword(input.newPassword.trim()),
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    }
    parent.accountStatus = 'Active'
    parent.lastLoginAt = new Date().toISOString()

    await this.notifyParent(parent.id, {
      eventType: 'PARENT_INVITE',
      subject: 'Your Go Drop Parent Portal account is now active',
      message: `Hello ${parent.name}, your Go Drop Parent Portal account has been activated. Sign in anytime at ${getParentPortalUrl()}.`,
      ignorePreferences: true,
    })

    this.logAudit(
      parent.name,
      'parent',
      'PARENT_ACTIVATED',
      'PARENT',
      parent.id,
      `Parent ${parent.name} activated portal credentials via student verification`,
    )
    this.persist()
    this.emit('workspace_sync', { entity: 'parent', id: parent.id })
    return { parent: this.serializeParent(parent) }
  }

  public updateParentAccountPreferences(
    parentId: string,
    input: { smsEnabled?: boolean; emailEnabled?: boolean; newPassword?: string },
  ): { parent: ParentGuardian } | { error: string } {
    const parent = this.state.parents.find(p => p.id === parentId)
    if (!parent) return { error: 'Parent account not found.' }

    if (typeof input.smsEnabled === 'boolean') parent.smsEnabled = input.smsEnabled
    if (typeof input.emailEnabled === 'boolean') parent.emailEnabled = input.emailEnabled
    if (input.newPassword) {
      if (input.newPassword.trim().length < 6) {
        return { error: 'Password must be at least 6 characters.' }
      }
      this.state.parentCredentials[parent.id] = {
        passwordHash: hashPassword(input.newPassword.trim()),
        mustChangePassword: false,
        updatedAt: new Date().toISOString(),
      }
      parent.accountStatus = 'Active'
    }

    this.persist()
    this.emit('workspace_sync', { entity: 'parent', id: parent.id })
    return { parent: this.serializeParent(parent) }
  }
}

const globalForStore = globalThis as unknown as { __goDropStore?: GoDropStore }

export const goDropStore = globalForStore.__goDropStore || new GoDropStore()
if (!globalForStore.__goDropStore) {
  globalForStore.__goDropStore = goDropStore
}
