'use client'

import { ArrowLeft, MapPin, Pencil, UserRound } from 'lucide-react'
import type { DemoData, DemoRecord } from '@/lib/demo-data'
import { MapboxMap } from './mapbox-map'

export function StudentProfile({ student, data, onBack, onEdit }: { student: DemoRecord; data: DemoData; onBack: () => void; onEdit: () => void }) {
  const parent = data.parents.find(item => item.id === student.parentId)
  const station = data.stations.find(item => item.name === student.pickup)
  const latitude = student.pickupLatitude || station?.latitude || ''
  const longitude = student.pickupLongitude || station?.longitude || ''
  const hasPoint = latitude.trim() !== '' && longitude.trim() !== '' && Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) && Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180
  const groups = [
    { title: 'Student information', items: [['Admission / student ID', student.admission], ['Date of birth', student.dob], ['Gender', student.gender], ['School / campus', student.campus], ['Class / grade', student.grade], ['Support or safety notes', student.notes]] },
    { title: 'Transport assignment', items: [['Pickup station', student.pickup], ['Drop-off station', student.dropoff], ['Assigned route', student.route], ['Assigned vehicle', student.vehicle], ['Pickup address', student.pickupAddress || station?.address], ['Pickup coordinates', hasPoint ? `${latitude}, ${longitude}` : '']] },
    { title: 'Parent / guardian', items: [['Name', parent?.name], ['Relationship', parent?.relationship], ['Phone', parent?.phone], ['Email', parent?.email], ['Account setup', parent?.accountStatus]] },
  ]
  return <>
    <div className="form-breadcrumb"><button onClick={onBack}><ArrowLeft size={16}/> Back to students</button></div>
    <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> STUDENT PROFILE · DEMO</div><h1>{student.name}</h1><p>{student.admission || 'No admission ID'} · {student.campus || 'No campus assigned'}</p></div><button className="primary-button" onClick={onEdit}><Pencil size={16}/> Edit student</button></div>
    <div className="student-profile-summary"><span className="student-profile-avatar"><UserRound size={24}/></span><div><strong>{student.name}</strong><p>{student.grade || 'Grade not assigned'} · {student.status || 'Status not set'}</p></div><span className="form-badge">DEMO RECORD</span></div>
    <div className="student-profile-layout"><div className="student-profile-sections">{groups.map(group => <section className="panel student-profile-panel" key={group.title}><h2>{group.title}</h2><dl className="detail-grid">{group.items.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not provided'}</dd></div>)}</dl></section>)}</div><section className="panel student-profile-map"><div className="panel-heading"><div><div className="section-kicker">PICKUP LOCATION</div><h2>Pickup point</h2><p>{student.pickupLatitude && student.pickupLongitude ? 'Coordinates saved on this profile.' : station && hasPoint ? 'Using the linked station coordinates.' : 'No coordinates saved for this student.'}</p></div><MapPin size={20}/></div>{hasPoint ? <div className="map-in-panel"><MapboxMap compact pointLabel="Planned pickup location" initialPoint={{latitude:Number(latitude),longitude:Number(longitude)}}/></div> : <p className="student-map-empty">Edit the student to select a pickup location on the map.</p>}<p className="student-map-note">This point is for planning only; it does not confirm a student&apos;s location or safety.</p></section></div>
  </>
}
