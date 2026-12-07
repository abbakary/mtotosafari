'use client'

import { useState } from 'react'
import { ArrowLeft, Download, Upload } from 'lucide-react'
import { newId, type DemoData, type DemoRecord } from '@/lib/demo-data'

const headers = ['name','admission','dob','gender','campus','grade','pickup','dropoff','route','vehicle','pickupLatitude','pickupLongitude','notes','status','guardianName','guardianPhone','guardianEmail','guardianRelationship'] as const
type Header = typeof headers[number]
type Row = Record<Header, string>
const example = ['Example Student','GD-1002','2015-04-12','Female','Greenfield Academy — Main Campus','Grade 4','Mwenge','Mwenge','North Morning Route','T 456 ABC','-6.7697','39.2328','','Active','Grace Joseph','+255 700 000 201','grace@example.test','Mother']
const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false, afterQuote = false
  text = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (char === '"') { quoted = false; afterQuote = true }
      else cell += char
    } else if (afterQuote && char !== ',' && char !== '\n' && char !== '\r') {
      throw new Error('Unexpected character after a closing quote.')
    } else if (char === '"') {
      if (cell) throw new Error('Unexpected quote in a field.')
      quoted = true
    } else if (char === ',') { row.push(cell); cell = ''; afterQuote = false }
    else if (char === '\n' || char === '\r') {
      row.push(cell); rows.push(row); row = []; cell = ''; afterQuote = false
      if (char === '\r' && text[i + 1] === '\n') i++
    } else cell += char
  }
  if (quoted) throw new Error('A quoted field is not closed.')
  if (cell || row.length || afterQuote) { row.push(cell); rows.push(row) }
  return rows.filter(values => values.some(value => value.trim()))
}
function checkRow(row: Row, data: DemoData, admissions: Set<string>, guardians: Map<string,string>): string[] {
  const errors: string[] = []
  if (!row.name) errors.push('Name is required')
  if (!row.admission) errors.push('Admission ID is required')
  else if (admissions.has(row.admission.toLowerCase())) errors.push('Admission ID already exists or is repeated')
  else admissions.add(row.admission.toLowerCase())
  if (!row.guardianName || !row.guardianPhone) errors.push('Guardian name and phone are required')
  const phone = row.guardianPhone.toLowerCase()
  if (phone && guardians.has(phone) && guardians.get(phone) !== row.guardianName.toLowerCase()) errors.push('Guardian phone belongs to a different name')
  else if (phone && row.guardianName) guardians.set(phone, row.guardianName.toLowerCase())
  const links: [Header, keyof DemoData][] = [['campus','campuses'],['pickup','stations'],['dropoff','stations'],['route','routes'],['vehicle','vehicles']]
  links.forEach(([key, collection]) => { if (row[key] && !data[collection].some(item => item.name === row[key])) errors.push(`${key} must match an existing record`) })
  const allowed: Partial<Record<Header,string[]>> = { gender:['Female','Male','Another identity','Prefer not to say'], grade:['Pre-primary','Grade 1','Grade 2','Grade 3','Grade 4','Grade 5','Grade 6','Grade 7','Other'], status:['Active','Inactive'], guardianRelationship:['Mother','Father','Guardian','Other'] }
  for (const [key, options] of Object.entries(allowed) as [Header,string[]][]) if (row[key] && !options.includes(row[key])) errors.push(`Invalid ${key}`)
  if (row.dob && (!/^\d{4}-\d{2}-\d{2}$/.test(row.dob) || !Number.isFinite(Date.parse(row.dob)) || new Date(row.dob).toISOString().slice(0, 10) !== row.dob)) errors.push('Date of birth must be a valid YYYY-MM-DD date')
  if (row.guardianEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.guardianEmail)) errors.push('Invalid guardian email')
  if (Boolean(row.pickupLatitude) !== Boolean(row.pickupLongitude) || (row.pickupLatitude && (!Number.isFinite(Number(row.pickupLatitude)) || Math.abs(Number(row.pickupLatitude)) > 90)) || (row.pickupLongitude && (!Number.isFinite(Number(row.pickupLongitude)) || Math.abs(Number(row.pickupLongitude)) > 180))) errors.push('Provide valid latitude and longitude together')
  return errors
}

export function StudentImport({ data, setData, onPersistRows, onBack }: { data: DemoData; setData: React.Dispatch<React.SetStateAction<DemoData>>; onPersistRows?: (rows: Row[]) => Promise<void>; onBack: () => void }) {
  const [rows, setRows] = useState<Row[]>([])
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const admissions = new Set(data.students.map(student => student.admission?.toLowerCase()).filter(Boolean))
  const guardians = new Map(data.parents.filter(parent => parent.phone).map(parent => [parent.phone.toLowerCase(), parent.name.toLowerCase()]))
  const errors = rows.map(row => checkRow(row, data, admissions, guardians))
  function download() {
    const content = '\uFEFF' + [headers, example].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
    const url = URL.createObjectURL(new Blob([content], {type:'text/csv;charset=utf-8'}))
    const link = document.createElement('a'); link.href = url; link.download = 'go-drop-student-import-template.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  async function loadFile(file?: File) {
    setRows([]); setError(''); setSuccess(''); setFileName(file?.name || '')
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 1024 * 1024) { setError('Choose a CSV file no larger than 1 MB.'); return }
    try {
      const parsed = parseCsv(await file.text())
      if (!parsed.length || parsed[0].length !== headers.length || headers.some((header, index) => parsed[0][index].trim() !== header)) throw new Error('The column headers must match the downloaded template exactly and in order.')
      if (parsed.length < 2) throw new Error('Add at least one student row before uploading.')
      if (parsed.length > 501) throw new Error('A file can contain at most 500 student rows.')
      if (parsed.slice(1).some(row => row.length !== headers.length)) throw new Error('Every row must have the same number of columns as the template.')
      setRows(parsed.slice(1).map(values => Object.fromEntries(headers.map((header, index) => [header, values[index].trim()])) as Row))
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not read the CSV file.') }
  }
  async function importRows() {
    if (!rows.length || errors.some(row => row.length)) return
    if (onPersistRows) {
      await onPersistRows(rows)
    } else {
      setData(previous => {
        const parents = [...previous.parents]
        const students: DemoRecord[] = rows.map(row => {
          let parent = parents.find(item => item.phone?.toLowerCase() === row.guardianPhone.toLowerCase())
          if (!parent) { parent = {id:newId(), name:row.guardianName, phone:row.guardianPhone, email:row.guardianEmail, relationship:row.guardianRelationship || 'Guardian', accountStatus:'Pending setup (demo)'}; parents.push(parent) }
          const {guardianName, guardianPhone, guardianEmail, guardianRelationship, ...student} = row
          return {...student, id:newId(), parentId:parent.id, status:student.status || 'Active'}
        })
        return {...previous, students:[...previous.students,...students], parents}
      })
    }
    setSuccess(`${rows.length} ${rows.length === 1 ? 'student' : 'students'} imported into the central database.`); setRows([]); setFileName('')
  }
  return <><div className="form-breadcrumb"><button onClick={onBack}><ArrowLeft size={16}/> Back to students</button></div><div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> STUDENTS · DEMO</div><h1>Import students</h1><p>Prepare a CSV, review the rows, and add them to this demo workspace.</p></div></div>
    <div className="setup-notice"><div><strong>Use fictional information only</strong><p>Imported records are temporary and reset on reload. No file is sent to a server.</p></div></div>
    <section className="panel import-panel"><div className="import-step"><span className="import-icon"><Download size={20}/></span><div><h2>Download the template</h2><p>The CSV contains column headers and one fictional example. Replace the example before importing.</p><button type="button" className="outline-button" onClick={download}><Download size={16}/> Download CSV template</button></div></div><div className="import-guide"><strong>Before you upload</strong><ul><li>Keep the headers and their order unchanged. Save your file as CSV.</li><li>Name, admission ID, guardian name and guardian phone are required. Dates use YYYY-MM-DD.</li><li>Campus, station, route and vehicle names must exactly match existing demo records. Leave optional fields blank if not assigned.</li><li>Use both pickup coordinates or leave both blank. Existing guardians are matched by phone; otherwise a demo guardian is created.</li><li>Accepted gender, grade, status and relationship values match the student form. Maximum 500 rows, 1 MB.</li></ul></div><div className="import-step"><span className="import-icon"><Upload size={20}/></span><div><h2>Choose your completed CSV</h2><p>Review any issues below before adding records.</p><label className="import-file-label">CSV file<input type="file" accept=".csv,text/csv" onChange={event => { void loadFile(event.target.files?.[0]); event.target.value = '' }}/></label>{fileName && <p>Selected: {fileName}</p>}</div></div>{error && <p className="import-error" role="alert">{error}</p>}{success && <p className="import-success" role="status">{success}</p>}{rows.length > 0 && <div className="import-preview"><h2>Review {rows.length} {rows.length === 1 ? 'student' : 'students'}</h2><p>{errors.some(row => row.length) ? 'Fix the errors in your CSV and upload it again. No rows will be imported until all are valid.' : 'All rows are ready to import.'}</p><div className="table-wrap"><table><thead><tr><th>Row</th><th>Student</th><th>Admission ID</th><th>Validation</th></tr></thead><tbody>{rows.map((row,index) => <tr key={index}><td>{index + 2}</td><td>{row.name || '—'}</td><td>{row.admission || '—'}</td><td>{errors[index].length ? errors[index].join('; ') : 'Ready'}</td></tr>)}</tbody></table></div><button type="button" className="primary-button" disabled={errors.some(row => row.length)} onClick={importRows}>Import {rows.length} {rows.length === 1 ? 'student' : 'students'}</button></div>}</section></>
}
