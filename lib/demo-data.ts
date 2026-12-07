export type DemoRecord = { id: string; name: string; [key: string]: string }
export type Collection = 'students' | 'parents' | 'vehicles' | 'routes' | 'stations' | 'campuses' | 'trips' | 'staff' | 'incidents' | 'journeys'
export type DemoData = Record<Collection, DemoRecord[]>

export const initialDemoData: DemoData = {
  campuses: [{ id: 'c1', name: 'Greenfield Academy — Main Campus', address: 'Mikocheni, Dar es Salaam', status: 'Active', latitude: '-6.7732', longitude: '39.2583' }],
  stations: [{ id: 's1', name: 'Mwenge', code: 'ST-001', type: 'Both', campus: 'Greenfield Academy — Main Campus', status: 'Active', latitude: '-6.7697', longitude: '39.2328' }, { id: 's2', name: 'Mbezi Beach', code: 'ST-002', type: 'Both', campus: 'Greenfield Academy — Main Campus', status: 'Active', latitude: '-6.7082', longitude: '39.2200' }],
  routes: [{ id: 'r1', name: 'North Morning Route', campus: 'Greenfield Academy — Main Campus', direction: 'Morning', start: 'Mbezi Beach', destination: 'Greenfield Academy — Main Campus', status: 'Active' }],
  vehicles: [{ id: 'v1', name: 'T 456 ABC', vehicleName: 'Bus 01', capacity: '35', status: 'Active', gps: 'Driver phone' }, { id: 'v2', name: 'T 782 DEF', vehicleName: 'Bus 02', capacity: '30', status: 'Active', gps: 'GPS device' }],
  staff: [{ id: 'f1', name: 'Joseph M.', role: 'Driver', phone: '+255 700 000 101', status: 'Active' }, { id: 'f2', name: 'Amina K.', role: 'Matron', phone: '+255 700 000 102', status: 'Active' }],
  parents: [{ id: 'p1', name: 'Grace Joseph', phone: '+255 700 000 201', email: 'grace@example.test', relationship: 'Mother', accountStatus: 'Pending setup (demo)' }],
  students: [{ id: 'st1', name: 'Daniel Joseph', admission: 'GD-1001', campus: 'Greenfield Academy — Main Campus', grade: 'Grade 4', gender: 'Male', parentId: 'p1', pickup: 'Mwenge', dropoff: 'Mwenge', route: 'North Morning Route', vehicle: 'T 456 ABC', status: 'Active' }],
  trips: [{ id: 't1', name: 'Morning school run', direction: 'Morning', route: 'North Morning Route', vehicle: 'T 456 ABC', driver: 'Joseph M.', attendant: 'Amina K.', status: 'Scheduled', start: '07:00' }],
  journeys: [{ id: 'j1', name: 'Daniel Joseph', trip: 'Morning school run', pickup: 'Mwenge', destination: 'Greenfield Academy — Main Campus', status: 'Expected at pickup', confirmation: 'Not confirmed' }],
  incidents: [{ id: 'i1', name: 'Delayed departure', type: 'Delay', severity: 'Low', vehicle: 'T 456 ABC', trip: 'Morning school run', status: 'Open', description: 'Illustrative demo record only.' }],
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
