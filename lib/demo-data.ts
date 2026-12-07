import type { WorkspaceSnapshot } from './types'

export type DemoRecord = { id: string; name: string; [key: string]: string }
export type Collection =
  | 'students'
  | 'parents'
  | 'vehicles'
  | 'routes'
  | 'stations'
  | 'campuses'
  | 'trips'
  | 'staff'
  | 'incidents'
  | 'journeys'
export type DemoData = Record<Collection, DemoRecord[]>

export function workspaceToDemoData(ws: WorkspaceSnapshot): DemoData {
  const campusName = (id?: string) => ws.campuses.find(c => c.id === id)?.name || ''
  const stationName = (id?: string) => ws.stations.find(s => s.id === id)?.name || ''
  const routeName = (id?: string) => ws.routes.find(r => r.id === id)?.name || ''
  const vehicleReg = (id?: string) => ws.vehicles.find(v => v.id === id)?.registrationNumber || ''
  const staffName = (id?: string) => ws.staff.find(f => f.id === id)?.name || ''
  const studentName = (id?: string) => ws.students.find(s => s.id === id)?.name || ''
  const tripName = (id?: string) => ws.trips.find(t => t.id === id)?.name || ''

  return {
    campuses: ws.campuses.map(c => ({
      id: c.id,
      name: c.name,
      school: c.schoolName,
      address: c.address,
      region: c.region,
      district: c.district,
      ward: c.ward,
      radius: String(c.geofenceRadius),
      description: c.description,
      latitude: String(c.latitude),
      longitude: String(c.longitude),
      status: c.status,
    })),
    stations: ws.stations.map(s => ({
      id: s.id,
      name: s.name,
      code: s.code,
      type: s.stationType,
      campus: campusName(s.campusId),
      campusId: s.campusId,
      address: s.address,
      radius: String(s.geofenceRadius),
      description: s.description,
      instructions: s.safetyInstructions,
      latitude: String(s.latitude),
      longitude: String(s.longitude),
      status: s.status,
    })),
    routes: ws.routes.map(r => ({
      id: r.id,
      name: r.name,
      campus: campusName(r.campusId),
      direction: r.direction,
      start: stationName(r.startStationId),
      destination: campusName(r.destinationCampusId),
      status: r.status,
    })),
    vehicles: ws.vehicles.map(v => ({
      id: v.id,
      name: v.registrationNumber,
      vehicleName: v.vehicleName,
      capacity: String(v.seatingCapacity),
      gps: v.gpsSource,
      status: v.status,
    })),
    staff: ws.staff.map(f => ({
      id: f.id,
      name: f.name,
      role: f.role,
      phone: f.phone,
      status: f.status,
    })),
    parents: ws.parents.map(p => ({
      id: p.id,
      name: p.name,
      phone: p.phone,
      email: p.email,
      relationship: p.relationship,
      accountStatus: p.accountStatus,
      smsAlerts: p.smsEnabled === false ? 'Paused' : 'Enabled',
      emailAlerts: p.emailEnabled === false ? 'Paused' : 'Enabled',
      hasCredentials: p.hasCredentials ? 'Yes' : 'No',
      lastLoginAt: p.lastLoginAt || '',
    })),
    students: ws.students.map(s => ({
      id: s.id,
      name: s.name,
      admission: s.admission,
      dob: s.dob,
      gender: s.gender,
      campus: campusName(s.campusId),
      campusId: s.campusId,
      grade: s.grade,
      parentId: s.parentId,
      pickup: stationName(s.pickupStationId),
      pickupStationId: s.pickupStationId,
      dropoff: stationName(s.dropoffStationId),
      dropoffStationId: s.dropoffStationId,
      route: routeName(s.routeId),
      routeId: s.routeId,
      vehicle: vehicleReg(s.vehicleId),
      vehicleId: s.vehicleId,
      pickupLatitude: s.pickupLatitude != null ? String(s.pickupLatitude) : '',
      pickupLongitude: s.pickupLongitude != null ? String(s.pickupLongitude) : '',
      pickupAddress: s.pickupAddress || '',
      notes: s.notes,
      status: s.status,
    })),
    trips: ws.trips.map(t => ({
      id: t.id,
      name: t.name,
      direction: t.direction,
      start: t.scheduledStart,
      route: routeName(t.routeId),
      routeId: t.routeId,
      vehicle: vehicleReg(t.vehicleId),
      vehicleId: t.vehicleId,
      driver: staffName(t.driverId),
      driverId: t.driverId,
      attendant: staffName(t.matronId),
      matronId: t.matronId,
      status: t.status,
    })),
    journeys: ws.journeys.map(j => ({
      id: j.id,
      name: studentName(j.studentId),
      studentId: j.studentId,
      trip: tripName(j.tripId),
      tripId: j.tripId,
      pickup: stationName(j.pickupStationId),
      destination: campusName(j.destinationCampusId),
      vehicle: vehicleReg(j.currentVehicleId),
      status: j.journeyStatus,
      confirmation: j.milestones[j.milestones.length - 1]?.note || j.milestones[j.milestones.length - 1]?.actor || '',
    })),
    incidents: ws.incidents.map(i => ({
      id: i.id,
      name: i.title,
      type: i.incidentType,
      severity: i.severity,
      vehicle: vehicleReg(i.vehicleId),
      trip: tripName(i.tripId),
      description: i.description,
      status: i.status,
    })),
  }
}

export const initialDemoData: DemoData = {
  campuses: [],
  stations: [],
  routes: [],
  vehicles: [],
  staff: [],
  parents: [],
  students: [],
  trips: [],
  journeys: [],
  incidents: [],
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
