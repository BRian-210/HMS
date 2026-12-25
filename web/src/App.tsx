import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BedDouble, CalendarDays,
  Check, ChevronDown, Clock3, ClipboardList, DollarSign, DoorOpen, FlaskConical, HeartPulse,
  LayoutDashboard, Menu, MoreHorizontal, Pill, Plus, Search, Settings, ShieldCheck,
  Stethoscope, UsersRound, X
} from 'lucide-react'

type Page = 'Overview' | 'Patients' | 'Appointments' | 'Electronic medical records' | 'Admissions' | 'Departments' | 'Staff' | 'Administration' | 'Pharmacy' | 'Laboratory' | 'Bed management' | 'Billing'
type UserRole = 'System Administrator' | 'Hospital Administrator' | 'Receptionist' | 'Doctor' | 'Nurse' | 'Laboratory Technician' | 'Pharmacist' | 'Accountant'
type ApiUser = { id: string; email: string; full_name: string; role: string; facility_name: string }
type Patient = { name: string; id: string; initials: string; color: string; department: string; doctor: string; status: string; time: string; apiId?: string; phone?: string; email?: string; dateOfBirth?: string; emergencyContactName?: string; emergencyContactPhone?: string }
type Appointment = { name: string; initials: string; color: string; detail: string; time: string; status: string; id?: string; apiId?: string; scheduledDate?: string }
type ApiPatient = { id: string; medical_record_number: string; full_name: string; department_id: string | null; phone?: string; email?: string; date_of_birth?: string | null; emergency_contact_name?: string; emergency_contact_phone?: string }
type ApiDepartment = { id: string; name: string; lead_name: string; staff_count: number; bed_capacity: number; beds_occupied: number }
type ApiStaff = { id: string; full_name: string; role: string; department_id: string | null; email: string; shift_status: string }
type ApiAppointment = { id: string; patient_id: string; department_id: string | null; clinician_name: string; scheduled_date: string; scheduled_time: string; visit_type: string; status: string }
type ApiMedication = { id: string; name: string; strength: string; category: string; quantity: number; reorder_level: number; unit_price: number; location: string; supplier_name?: string; expiry_date?: string | null }
type ApiPrescription = { id: string; patient_id: string; medication_id: string; prescribed_by: string; dosage: string; quantity: number; status: string; created_at: string }
type PrescriptionDraft = { patient_id: string; medication_id: string; prescribed_by: string; dosage: string; quantity: number }
type ApiLab = { id: string; patient_id: string; test_name: string; result_status: string; collected_at: string }
type ApiBed = { id: string; label: string; room: string; department_id: string; status: string; patient_id: string | null }
type ApiInvoice = { id: string; invoice_number: string; patient_id: string; description: string; total: number; amount_paid: number; status: string; due_date: string | null }
type ApiPayment = { id: string; invoice_id: string; amount: number; method: string; reference: string; created_at: string }
type ApiInsuranceClaim = { id: string; invoice_id: string; insurer: string; policy_number: string; claim_number: string; amount: number; status: string; notes: string; created_at: string }
type ApiSummary = { patient_count: number; appointments_today: number; available_beds: number; bed_capacity: number; pending_labs: number; low_stock_items: number }
type ApiClinicalRecord = { id: string; patient_id: string; clinician_name: string; diagnosis: string; clinical_notes: string; allergies: string; blood_pressure: string; temperature_c: string; heart_rate: string; weight_kg: string; treatment_plan: string; created_at: string }
type ApiAdmission = { id: string; patient_id: string; bed_id: string | null; admission_date: string; discharge_date: string | null; reason: string; status: string }

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:8000'
async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: 'include' })
  if (response.status === 401 && path !== '/api/auth/login') window.dispatchEvent(new Event('northstar:unauthenticated'))
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}
const todayInput = (date = new Date()) => { const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 10) }
const todayLabel = (date = new Date(), options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) => new Intl.DateTimeFormat('en-US', options).format(date)

const nav: { label: Page; icon: typeof LayoutDashboard; badge?: string }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Patients', icon: UsersRound },
  { label: 'Appointments', icon: CalendarDays }, { label: 'Departments', icon: Stethoscope },
  { label: 'Electronic medical records', icon: ClipboardList }, { label: 'Admissions', icon: DoorOpen },
  { label: 'Staff', icon: ShieldCheck }, { label: 'Administration', icon: Settings }, { label: 'Pharmacy', icon: Pill }, { label: 'Billing', icon: DollarSign },
]
const rolePages: Record<UserRole, Page[]> = {
  'System Administrator': nav.map(item => item.label).concat(['Laboratory', 'Bed management']),
  'Hospital Administrator': nav.map(item => item.label).filter(item => item !== 'Administration').concat(['Laboratory', 'Bed management']),
  Receptionist: ['Overview', 'Patients', 'Appointments', 'Admissions'],
  Doctor: ['Overview', 'Patients', 'Appointments', 'Electronic medical records', 'Laboratory', 'Pharmacy'],
  Nurse: ['Overview', 'Patients', 'Appointments', 'Electronic medical records', 'Admissions', 'Bed management'],
  'Laboratory Technician': ['Overview', 'Patients', 'Laboratory'],
  Pharmacist: ['Overview', 'Patients', 'Pharmacy'],
  Accountant: ['Overview', 'Patients', 'Billing'],
}
const roleByApiName: Record<string, UserRole> = {
  system_admin: 'System Administrator',
  facility_admin: 'Hospital Administrator',
  receptionist: 'Receptionist',
  doctor: 'Doctor',
  nurse: 'Nurse',
  laboratory_technician: 'Laboratory Technician',
  pharmacist: 'Pharmacist',
  accountant: 'Accountant',
}
function Avatar({ initials, color, small = false }: { initials: string; color: string; small?: boolean }) {
  return <span className={`avatar ${color} ${small ? 'avatar-small' : ''}`}>{initials}</span>
}

function SignInPage({ email, password, error, loading, onEmail, onPassword, onSubmit }: {
  email: string
  password: string
  error: string
  loading: boolean
  onEmail: (value: string) => void
  onPassword: (value: string) => void
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void
}) {
  return <main className="auth-screen">
    <form className="auth-card" onSubmit={onSubmit}>
      <div className="brand"><span className="brand-mark"><Activity size={20} strokeWidth={2.5} /></span><span>northstar<span className="brand-health">health</span></span></div>
      <h1>Sign in to your hospital</h1>
      <p>Use your hospital account to access patient and operations data.</p>
      <label>Email address<input required autoComplete="username" type="email" value={email} onChange={event => onEmail(event.target.value)} /></label>
      <label>Password<input required autoComplete="current-password" type="password" value={password} onChange={event => onPassword(event.target.value)} /></label>
      {error && <span className="form-error" role="alert">{error}</span>}
      <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </main>
}

function App() {
  const [page, setPage] = useState<Page>('Overview')
  const [principal, setPrincipal] = useState<ApiUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [authError, setAuthError] = useState('')
  const [signInEmail, setSignInEmail] = useState('')
  const [signInPassword, setSignInPassword] = useState('')
  const [signInLoading, setSignInLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [range, setRange] = useState('Last 7 days')
  const [scheduleDate, setScheduleDate] = useState(todayInput())
  const [showModal, setShowModal] = useState(false)
  const [showPatientModal, setShowPatientModal] = useState(false)
  const [showPrescriptionModal, setShowPrescriptionModal] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const [toast, setToast] = useState('')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [apiLive, setApiLive] = useState(false)
  const [summary, setSummary] = useState<ApiSummary | null>(null)
  const [patientRecords, setPatientRecords] = useState<Patient[]>([])
  const [departmentRecords, setDepartmentRecords] = useState<ApiDepartment[]>([])
  const [staffRecords, setStaffRecords] = useState<ApiStaff[]>([])
  const [medicationRecords, setMedicationRecords] = useState<ApiMedication[]>([])
  const [prescriptionRecords, setPrescriptionRecords] = useState<ApiPrescription[]>([])
  const [labRecords, setLabRecords] = useState<ApiLab[]>([])
  const [bedRecords, setBedRecords] = useState<ApiBed[]>([])
  const [invoiceRecords, setInvoiceRecords] = useState<ApiInvoice[]>([])
  const [paymentRecords, setPaymentRecords] = useState<ApiPayment[]>([])
  const [claimRecords, setClaimRecords] = useState<ApiInsuranceClaim[]>([])
  const [clinicalRecords, setClinicalRecords] = useState<ApiClinicalRecord[]>([])
  const [admissionRecords, setAdmissionRecords] = useState<ApiAdmission[]>([])
  const role = principal ? roleByApiName[principal.role] : undefined

  useEffect(() => {
    let active = true
    const handleUnauthenticated = () => {
      setPrincipal(null)
      setAuthError('Your session has expired. Sign in again.')
    }
    window.addEventListener('northstar:unauthenticated', handleUnauthenticated)
    void apiRequest<ApiUser>('/api/auth/me')
      .then(user => { if (active) setPrincipal(user) })
      .catch(error => {
        if (active && !String(error).includes('(401)')) setAuthError('The sign-in service is unavailable. Try again shortly.')
      })
      .finally(() => { if (active) setAuthChecked(true) })
    return () => {
      active = false
      window.removeEventListener('northstar:unauthenticated', handleUnauthenticated)
    }
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!principal || !role) {
        setApiLive(false)
        return
      }
      setApiLive(false)
      setSummary(null)
      setPatientRecords([])
      setDepartmentRecords([])
      setStaffRecords([])
      setMedicationRecords([])
      setPrescriptionRecords([])
      setLabRecords([])
      setBedRecords([])
      setInvoiceRecords([])
      setPaymentRecords([])
      setClaimRecords([])
      setClinicalRecords([])
      setAdmissionRecords([])
      setAppointments([])
      try {
        const administrator = role === 'System Administrator' || role === 'Hospital Administrator'
        const isOneOf = (...roles: UserRole[]) => administrator || roles.includes(role)
        const [overview, apiPeople, apiDepts, apiAppts, apiStaff, apiMeds, apiPrescriptions, apiLabs, apiBeds, apiInvoices, apiClinical, apiAdmissions, apiPayments, apiClaims] = await Promise.all([
          apiRequest<ApiSummary>('/api/dashboard'),
          apiRequest<ApiPatient[]>('/api/patients'),
          apiRequest<ApiDepartment[]>('/api/departments'),
          isOneOf('Receptionist', 'Doctor', 'Nurse') ? apiRequest<ApiAppointment[]>(`/api/appointments?day=${scheduleDate}`) : Promise.resolve([] as ApiAppointment[]),
          isOneOf('Doctor', 'Nurse') ? apiRequest<ApiStaff[]>('/api/staff') : Promise.resolve([] as ApiStaff[]),
          isOneOf('Doctor', 'Nurse', 'Pharmacist') ? apiRequest<ApiMedication[]>('/api/pharmacy') : Promise.resolve([] as ApiMedication[]),
          isOneOf('Doctor', 'Nurse', 'Pharmacist') ? apiRequest<ApiPrescription[]>('/api/prescriptions') : Promise.resolve([] as ApiPrescription[]),
          isOneOf('Doctor', 'Nurse', 'Laboratory Technician') ? apiRequest<ApiLab[]>('/api/lab-results') : Promise.resolve([] as ApiLab[]),
          isOneOf('Doctor', 'Nurse') ? apiRequest<ApiBed[]>('/api/beds') : Promise.resolve([] as ApiBed[]),
          isOneOf('Accountant') ? apiRequest<ApiInvoice[]>('/api/invoices') : Promise.resolve([] as ApiInvoice[]),
          isOneOf('Doctor', 'Nurse') ? apiRequest<ApiClinicalRecord[]>('/api/clinical-records') : Promise.resolve([] as ApiClinicalRecord[]),
          isOneOf('Receptionist', 'Doctor', 'Nurse') ? apiRequest<ApiAdmission[]>('/api/admissions') : Promise.resolve([] as ApiAdmission[]),
          isOneOf('Accountant') ? apiRequest<ApiPayment[]>('/api/payments') : Promise.resolve([] as ApiPayment[]),
          isOneOf('Accountant') ? apiRequest<ApiInsuranceClaim[]>('/api/insurance-claims') : Promise.resolve([] as ApiInsuranceClaim[]),
        ])
        if (!active) return
        setSummary(overview); setApiLive(true); setDepartmentRecords(apiDepts); setStaffRecords(apiStaff); setMedicationRecords(apiMeds); setPrescriptionRecords(apiPrescriptions); setLabRecords(apiLabs); setBedRecords(apiBeds); setInvoiceRecords(apiInvoices); setClinicalRecords(apiClinical); setAdmissionRecords(apiAdmissions); setPaymentRecords(apiPayments); setClaimRecords(apiClaims)
        const deptNames: Record<string, string> = {}
        const leadNames: Record<string, string> = {}
        apiDepts.forEach(d => { deptNames[d.id] = d.name; leadNames[d.id] = d.lead_name })
        const colors = ['lilac', 'peach', 'mint', 'blue', 'rose', 'gold']
        const apiPatientMap = new Map<string, Patient>(apiPeople.map((p, i) => [p.id, { name: p.full_name, id: p.medical_record_number, apiId: p.id, initials: p.full_name.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase(), color: colors[i % colors.length], department: p.department_id ? deptNames[p.department_id] || 'General care' : 'General care', doctor: p.department_id ? leadNames[p.department_id] || 'Care team' : 'Care team', status: 'Checked in', time: '', phone: p.phone, email: p.email, dateOfBirth: p.date_of_birth || '', emergencyContactName: p.emergency_contact_name, emergencyContactPhone: p.emergency_contact_phone }] as const))
        setPatientRecords([...apiPatientMap.values()])
        setAppointments(apiAppts.map((a, i) => { const p = apiPatientMap.get(a.patient_id); return { name: p?.name || 'Patient', initials: p?.initials || 'PT', color: p?.color || colors[i % colors.length], detail: `${a.department_id ? deptNames[a.department_id] || 'General care' : 'General care'} · ${a.visit_type}`, time: a.scheduled_time, status: a.status.replaceAll('_', ' ').replace(/\b\w/g, x => x.toUpperCase()), apiId: a.id, scheduledDate: a.scheduled_date } }))
      } catch { if (active) setApiLive(false) }
    }
    void load()
    return () => { active = false }
  }, [scheduleDate, principal?.id, role])
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3000); return () => clearTimeout(timer) }, [toast])

  const filteredPatients = useMemo(() => patientRecords.filter(p => `${p.name} ${p.id} ${p.department} ${p.doctor} ${p.phone || ''} ${p.emergencyContactName || ''}`.toLowerCase().includes(query.toLowerCase())), [patientRecords, query])
  const filteredAppointments = useMemo(() => appointments.filter(a => `${a.name} ${a.detail} ${a.status}`.toLowerCase().includes(query.toLowerCase())), [appointments, query])
  const scopedAppointments = filteredAppointments
  const scopedClinical = clinicalRecords
  const scopedInvoices = invoiceRecords
  const notify = (message: string) => setToast(message)

  const openPage = (next: Page) => { setPage(next); setMobileMenu(false); setQuery(''); if (next === 'Overview') setScheduleDate(todayInput()) }
  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSignInLoading(true)
    setAuthError('')
    try {
      const user = await apiRequest<ApiUser>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: signInEmail, password: signInPassword }),
      })
      if (!roleByApiName[user.role]) throw new Error('Unsupported account role')
      setPrincipal(user)
      setPage('Overview')
      setSignInPassword('')
    } catch {
      setAuthError('Sign-in failed. Check your account details or contact your administrator.')
    } finally {
      setSignInLoading(false)
    }
  }
  const signOut = async () => {
    try {
      await apiRequest<void>('/api/auth/logout', { method: 'POST' })
      setPrincipal(null)
      setAuthError('')
    } catch {
      notify('Could not sign out. Please try again.')
    }
  }

  if (!authChecked) return <main className="auth-screen"><span>Checking your secure session…</span></main>
  if (!principal || !role) return <SignInPage email={signInEmail} password={signInPassword} error={authError} loading={signInLoading} onEmail={setSignInEmail} onPassword={setSignInPassword} onSubmit={event => void signIn(event)} />

  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
      <div className="brand"><span className="brand-mark"><Activity size={20} strokeWidth={2.5} /></span><span>northstar<span className="brand-health">health</span></span></div>
      <div className="workspace-label">HOSPITAL WORKSPACE</div>
      <button className="hospital-switch" onClick={() => notify(`You are viewing ${principal.facility_name}`)}>
        <span className="hospital-symbol"><Plus size={17} strokeWidth={3} /></span><span className="hospital-name">{principal.facility_name}<small>hospital campus</small></span><ChevronDown size={15} className="muted-icon" />
      </button>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.filter(item => rolePages[role].includes(item.label)).map(item => { const Icon = item.icon; const badge = item.label === 'Patients' && apiLive ? summary?.patient_count.toLocaleString() : item.label === 'Appointments' && apiLive ? summary?.appointments_today.toString() : item.badge; return <button key={item.label} className={`nav-link ${page === item.label ? 'active' : ''}`} onClick={() => openPage(item.label)}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{badge && <span className="nav-badge">{badge}</span>}</button> })}</nav>
      {(rolePages[role].includes('Laboratory') || rolePages[role].includes('Bed management')) && <><div className="nav-label nav-label-lower">CLINICAL TOOLS</div>
      {rolePages[role].includes('Laboratory') && <button className={`nav-link ${page === 'Laboratory' ? 'active' : ''}`} onClick={() => openPage('Laboratory')}><FlaskConical size={18} strokeWidth={1.8} /><span>Laboratory</span><span className="live-dot" /></button>}
      {rolePages[role].includes('Bed management') && <button className={`nav-link ${page === 'Bed management' ? 'active' : ''}`} onClick={() => openPage('Bed management')}><BedDouble size={18} strokeWidth={1.8} /><span>Bed management</span></button>}</>}
      <div className="sidebar-spacer" />
      <div className="support-card"><span className="support-icon"><Activity size={16} /></span><strong>Need a hand?</strong><p>Our support team is here to help.</p><button onClick={() => notify('Support request started')}>Contact support <ArrowRight size={14} /></button></div>
      {role === 'System Administrator' && <button className={`nav-link settings-link ${page === 'Administration' ? 'active' : ''}`} onClick={() => openPage('Administration')}><Settings size={18} strokeWidth={1.8} /><span>System administration</span></button>}
      <div className="sidebar-profile"><Avatar initials={principal.full_name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()} color="profile" /><span className="profile-name">{principal.full_name}<small>{role}</small></span><MoreHorizontal size={18} className="muted-icon" /></div>
    </aside>

    {mobileMenu && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)} />}
    <main className="main-area">
      <header className="topbar">
        <button className="icon-button menu-trigger" aria-label="Open navigation" onClick={() => setMobileMenu(true)}><Menu size={19} /></button>
        <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{page}</strong></div>
        <div className="topbar-actions">
          <label className="global-search"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search anything..." /><kbd>⌘ K</kbd></label>
          <div className="notification-wrap"><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setShowNotifications(!showNotifications)}><Bell size={18} /><i /></button>{showNotifications && <div className="notification-popover"><strong>Notifications</strong><p><span className="notification-dot" /> 3 new lab results are ready for review.</p><p><span className="notification-dot peach-dot" /> Pharmacy stock is running low on 2 items.</p><button onClick={() => { setShowNotifications(false); notify('Notifications marked as read') }}>Mark all as read</button></div>}</div>
          <div className="topbar-divider" /><button className="secondary-button" onClick={() => void signOut()}>Sign out</button>
        </div>
      </header>

      {page === 'Overview' && (role === 'Hospital Administrator' ? <Dashboard userName={principal.full_name} range={range} setRange={setRange} onCreate={() => setShowModal(true)} appointments={appointments.filter(a => !a.scheduledDate || a.scheduledDate === scheduleDate)} patients={patientRecords} departments={departmentRecords} onPage={openPage} summary={summary} /> : <RoleDashboard role={role} onPage={openPage} onCreate={() => setShowModal(true)} patients={patientRecords} appointments={appointments} labs={labRecords} medications={medicationRecords} invoices={invoiceRecords} admissions={admissionRecords} clinical={clinicalRecords} beds={bedRecords} staff={staffRecords} />)}
      {page === 'Patients' && <PatientsPage items={filteredPatients} canCreate={role === 'System Administrator' || role === 'Hospital Administrator' || role === 'Receptionist'} onCreate={() => setShowPatientModal(true)} summary={summary} />}
      {page === 'Appointments' && <AppointmentsPage items={scopedAppointments.filter(a => !a.scheduledDate || a.scheduledDate === scheduleDate)} date={scheduleDate} onDate={setScheduleDate} canCreate={role !== 'Nurse' && role !== 'Laboratory Technician' && role !== 'Pharmacist' && role !== 'Accountant'} onCreate={() => setShowModal(true)} onStatus={async (appointment, next) => {
        try { if (apiLive && appointment.apiId) await apiRequest<ApiAppointment>(`/api/appointments/${appointment.apiId}`, { method: 'PATCH', body: JSON.stringify({ status: next.toLowerCase().replaceAll(' ', '_') }) }); setAppointments(curr => curr.map(a => appointment.apiId ? a.apiId === appointment.apiId ? { ...a, status: next } : a : a.name === appointment.name && a.time === appointment.time ? { ...a, status: next } : a)); notify(`Appointment marked ${next.toLowerCase()}`) }
        catch { notify('Could not update appointment status.') }
      }} />}
      {page === 'Electronic medical records' && <ClinicalRecordsPage data={scopedClinical} patients={patientRecords} live={apiLive} clinician={principal.full_name} onUpdate={setClinicalRecords} />}
      {page === 'Admissions' && <AdmissionsPage data={admissionRecords} patients={patientRecords} beds={bedRecords} departments={departmentRecords} live={apiLive} canManage={role !== 'Receptionist'} onUpdate={setAdmissionRecords} onBedsUpdate={setBedRecords} />}
      {page === 'Departments' && <LiveDepartmentsPage data={departmentRecords} live={apiLive} />}
      {page === 'Staff' && <LiveStaffPage data={staffRecords} departments={departmentRecords} live={apiLive} onUpdate={setStaffRecords} />}
      {page === 'Administration' && <AdministrationPage staff={staffRecords} live={apiLive} />}
      {page === 'Pharmacy' && <LivePharmacyPage data={medicationRecords} prescriptions={prescriptionRecords} patients={patientRecords} live={apiLive} canRestock={role === 'System Administrator' || role === 'Hospital Administrator' || role === 'Pharmacist'} canPrescribe={role === 'System Administrator' || role === 'Hospital Administrator' || role === 'Doctor'} onUpdate={setMedicationRecords} onCreate={() => setShowPrescriptionModal(true)} />}
      {page === 'Laboratory' && <LaboratoryPage data={labRecords} patients={patientRecords} live={apiLive} canRequest={role !== 'Laboratory Technician'} onUpdate={setLabRecords} />}
      {page === 'Bed management' && <BedsPage data={bedRecords} departments={departmentRecords} patients={patientRecords} live={apiLive} onUpdate={setBedRecords} />}
      {page === 'Billing' && <BillingPage data={scopedInvoices} patients={patientRecords} payments={paymentRecords} claims={claimRecords} live={apiLive} onUpdate={setInvoiceRecords} onPaymentsUpdate={setPaymentRecords} onClaimsUpdate={setClaimRecords} />}

      <footer className="page-footer"><span>© {new Date().getFullYear()} Northstar Health</span><span><i className={`api-dot ${apiLive ? 'api-live' : ''}`} />{apiLive ? 'Connected to hospital API' : 'Hospital API unavailable'} <span className="footer-divider">·</span> Need help? <button onClick={() => notify('Support request started')}>Contact support</button></span></footer>
    </main>
    {showModal && <AppointmentModal prefillName="" lockPatient={false} onClose={() => setShowModal(false)} onSave={async (a, patientName, department, scheduledDate) => {
      try {
        if (apiLive) {
          const existing = await apiRequest<ApiPatient[]>(`/api/patients?q=${encodeURIComponent(patientName)}`)
          let patient = existing.find(p => p.full_name.toLowerCase() === patientName.toLowerCase())
          const dept = departmentRecords.find(d => d.name === department)
          if (!patient) patient = await apiRequest<ApiPatient>('/api/patients', { method: 'POST', body: JSON.stringify({ medical_record_number: `NS-${Date.now().toString().slice(-8)}`, full_name: patientName, department_id: dept?.id || null }) })
          const saved = await apiRequest<ApiAppointment>('/api/appointments', { method: 'POST', body: JSON.stringify({ patient_id: patient.id, department_id: dept?.id || null, clinician_name: dept?.lead_name || 'Care team', scheduled_date: scheduledDate, scheduled_time: a.time, visit_type: a.detail.split(' · ').slice(1).join(' · ') || 'Consultation' }) })
          a = { ...a, name: patient.full_name, id: patient.medical_record_number, apiId: saved.id, scheduledDate: saved.scheduled_date, time: saved.scheduled_time, status: saved.status.replaceAll('_', ' ') }
          if (!existing.some(p => p.id === patient.id)) { const initials = patient.full_name.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase(); setPatientRecords(curr => [{ name: patient.full_name, id: patient.medical_record_number, apiId: patient.id, initials, color: 'blue', department, doctor: dept?.lead_name || 'Care team', status: 'Registered', time: '' }, ...curr]); setSummary(curr => curr ? { ...curr, patient_count: curr.patient_count + 1 } : curr) }
        }
        a = { ...a, scheduledDate }; setScheduleDate(scheduledDate); setAppointments(curr => [a, ...curr]); setSummary(curr => curr && scheduledDate === todayInput() ? { ...curr, appointments_today: curr.appointments_today + 1 } : curr); setShowModal(false); setPage('Appointments'); notify('Appointment scheduled successfully')
      } catch { notify('Could not save appointment. Check the patient and schedule details.') }
    }} />}
    {showPatientModal && <PatientModal onClose={() => setShowPatientModal(false)} departments={departmentRecords} onSave={async person => {
      try {
        const dept = departmentRecords.find(d => d.name === person.department)
        if (!apiLive) throw new Error('Hospital API is unavailable')
        const saved = await apiRequest<ApiPatient>('/api/patients', { method: 'POST', body: JSON.stringify({ full_name: person.name, medical_record_number: person.mrn || `NS-${Date.now().toString().slice(-8)}`, date_of_birth: person.dateOfBirth || null, phone: person.phone, email: person.email, emergency_contact_name: person.emergencyContactName, emergency_contact_phone: person.emergencyContactPhone, department_id: dept?.id || null }) })
        const initials = person.name.split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase()
        setPatientRecords(curr => [{ name: person.name, id: saved?.medical_record_number || person.mrn || `NS-${Date.now().toString().slice(-8)}`, apiId: saved?.id, initials, color: 'blue', department: person.department || 'General care', doctor: dept?.lead_name || 'Care team', status: 'Registered', time: '', dateOfBirth: person.dateOfBirth, phone: person.phone, email: person.email, emergencyContactName: person.emergencyContactName, emergencyContactPhone: person.emergencyContactPhone }, ...curr]); setSummary(curr => curr ? { ...curr, patient_count: curr.patient_count + 1 } : curr)
        setShowPatientModal(false); notify('Patient registered successfully')
      } catch { notify('Could not register patient. Check the medical record number.') }
    }} />}
    {showPrescriptionModal && <PrescriptionModal patients={patientRecords} medications={medicationRecords} onClose={() => setShowPrescriptionModal(false)} onSave={async draft => {
      try {
        let saved: ApiPrescription
        if (apiLive) {
          if (!draft.patient_id || !draft.medication_id) throw new Error('Select a patient and medication')
          saved = await apiRequest<ApiPrescription>('/api/prescriptions', { method: 'POST', body: JSON.stringify(draft) })
          const [updatedMeds, updatedPrescriptions, updatedSummary] = await Promise.all([apiRequest<ApiMedication[]>('/api/pharmacy'), apiRequest<ApiPrescription[]>('/api/prescriptions'), apiRequest<ApiSummary>('/api/dashboard')])
          setMedicationRecords(updatedMeds); setPrescriptionRecords(updatedPrescriptions); setSummary(updatedSummary)
        } else throw new Error('Hospital API is unavailable')
        setShowPrescriptionModal(false); notify('Prescription added and medication stock updated')
      } catch { notify('Could not create prescription. Check the patient and available stock.') }
    }} />}
    {toast && <div className="toast"><span><Check size={15} /></span>{toast}<button aria-label="Dismiss" onClick={() => setToast('')}><X size={15} /></button></div>}
  </div>
}

function Dashboard({ userName, range, setRange, onCreate, appointments, patients: patientData, departments, onPage, summary }: { userName: string; range: string; setRange: (s: string) => void; onCreate: () => void; appointments: Appointment[]; patients: Patient[]; departments: ApiDepartment[]; onPage: (p: Page) => void; summary: ApiSummary | null }) {
  return <div className="page-content">
    <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> {todayLabel(new Date(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toUpperCase()}</div><h1>Good morning, {userName.split(' ')[0]} <span className="wave">✳</span></h1><p className="page-subtitle">Here’s what’s happening across your hospital today.</p></div><button className="primary-button" onClick={onCreate}><Plus size={17} /> New appointment</button></div>

    <section className="stats-grid" aria-label="Hospital overview">
      <StatCard label="Total patients" value={String(summary?.patient_count ?? 0)} delta="Live" up note="registered patients" icon={<UsersRound size={18} />} tone="blue" spark="M0 31 C10 27 11 18 20 23 S31 31 40 17 S53 23 63 11 S78 16 90 3" />
      <StatCard label="Appointments today" value={String(summary?.appointments_today ?? 0)} delta="Live" up note="scheduled today" icon={<CalendarDays size={18} />} tone="violet" spark="M0 29 C9 24 12 30 20 18 S33 26 43 12 S54 24 63 15 S76 21 90 5" />
      <StatCard label="Available beds" value={String(summary?.available_beds ?? 0)} suffix={` / ${summary?.bed_capacity ?? 0}`} delta={summary ? `${Math.round(((summary.bed_capacity - summary.available_beds) / Math.max(summary.bed_capacity, 1)) * 100)}%` : '0%'} note="occupancy rate" icon={<BedDouble size={18} />} tone="mint" spark="M0 8 C8 19 12 9 22 21 S34 14 42 26 S53 15 63 21 S76 12 90 29" />
      <StatCard label="Pending lab results" value={String(summary?.pending_labs ?? 0)} delta={`${summary?.low_stock_items ?? 0} low stock`} note="items need attention" icon={<FlaskConical size={18} />} tone="amber" spark="M0 24 C9 17 12 24 21 16 S33 23 42 11 S53 17 64 8 S78 13 90 1" />
    </section>

    <section className="dashboard-grid">
      <div className="panel visits-panel"><div className="panel-heading"><div><h2>Patient visits</h2><p>Patient volume across the hospital</p></div><select className="range-select" value={range} onChange={e => setRange(e.target.value)}><option>Last 7 days</option><option>Last 30 days</option><option>This year</option></select></div>
        <div className="chart-summary"><strong>{summary?.patient_count ?? 0}</strong><span className="chart-period">registered patients</span></div>
        <div className="chart-wrap"><div className="chart-y-labels"><span>400</span><span>300</span><span>200</span><span>100</span><span>0</span></div><svg className="visits-chart" viewBox="0 0 700 205" preserveAspectRatio="none" role="img" aria-label="Patient visits trend rises through the week"><defs><linearGradient id="area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#5b7cf5" stopOpacity=".16"/><stop offset="100%" stopColor="#5b7cf5" stopOpacity="0"/></linearGradient></defs><path d="M0 151 C30 144 46 123 78 132 S125 121 155 137 S200 114 232 111 S274 96 309 117 S359 101 386 89 S433 99 466 70 S510 88 540 62 S589 78 619 49 S669 52 700 27 L700 205 L0 205 Z" fill="url(#area)"/><path d="M0 151 C30 144 46 123 78 132 S125 121 155 137 S200 114 232 111 S274 96 309 117 S359 101 386 89 S433 99 466 70 S510 88 540 62 S589 78 619 49 S669 52 700 27" fill="none" stroke="#5b7cf5" strokeWidth="3" strokeLinecap="round"/><path d="M0 172 C35 166 44 157 78 161 S128 147 155 159 S199 145 232 149 S276 139 309 145 S356 131 386 140 S434 128 466 131 S509 122 540 130 S591 111 619 121 S670 104 700 112" fill="none" stroke="#55c3a5" strokeWidth="2" strokeDasharray="5 6" strokeLinecap="round" opacity=".8"/><circle cx="619" cy="49" r="5" fill="white" stroke="#5b7cf5" strokeWidth="3"/></svg><div className="chart-x-labels">{Array.from({length:7}, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return <span key={i}>{new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d)}</span> })}</div></div>
        <div className="chart-legend"><span><i className="legend-blue" /> This week</span><span><i className="legend-mint" /> Previous week</span><button onClick={() => onPage('Patients')}>View patient report <ArrowRight size={14} /></button></div>
      </div>
      <div className="panel departments-panel"><div className="panel-heading"><div><h2>Department overview</h2><p>Capacity and staffing across departments</p></div><button className="more-button" aria-label="More department options"><MoreHorizontal size={20} /></button></div><div className="department-total"><strong>{departments.length}</strong><span>departments</span></div><div className="department-list">{departments.map((department, index) => { const pct = department.bed_capacity ? Math.round(department.beds_occupied / department.bed_capacity * 100) : 0; const colors = ['var(--blue)', 'var(--violet)', 'var(--mint)', 'var(--amber)', 'var(--rose)']; return <div className="department-row" key={department.id}><div className="department-meta"><span>{department.name}</span><strong>{department.staff_count}<small> staff</small></strong></div><div className="progress-track"><i style={{ width: `${Math.min(pct, 100)}%`, background: colors[index % colors.length] }} /></div></div> })}{departments.length === 0 && <div className="empty-state">No departments have been added.</div>}</div><button className="text-link department-link" onClick={() => onPage('Departments')}>View all departments <ArrowRight size={14} /></button></div>
    </section>

    <section className="lower-grid">
      <div className="panel patient-panel"><div className="panel-heading"><div><h2>Recent patients</h2><p>Latest patient activity across all departments</p></div><button className="text-link" onClick={() => onPage('Patients')}>View all <ArrowRight size={14} /></button></div><div className="table-scroll"><table><thead><tr><th>PATIENT</th><th>DEPARTMENT</th><th>ATTENDING DOCTOR</th><th>STATUS</th><th>TIME</th><th /></tr></thead><tbody>{patientData.slice(0, 4).map(p => <tr key={p.id}><td><div className="patient-name"><Avatar initials={p.initials} color={p.color} /><span><strong>{p.name}</strong><small>{p.id}</small></span></div></td><td>{p.department}</td><td>{p.doctor}</td><td><Status status={p.status} /></td><td className="time-cell">{p.time || '—'}</td><td><button className="row-more" aria-label={`More options for ${p.name}`}><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div></div>
      <div className="panel appointments-panel"><div className="panel-heading"><div><h2>Today’s appointments</h2><p>{todayLabel(new Date(), { weekday: 'long', month: 'short', day: 'numeric' })}</p></div><button className="text-link" onClick={() => onPage('Appointments')}>View all <ArrowRight size={14} /></button></div><div className="appointment-list">{appointments.slice(0, 4).map((a, i) => <div className="appointment-row" key={`${a.name}${i}`}><div className="appointment-time"><strong>{a.time}</strong><span>AM</span></div><div className="timeline-rail"><i /></div><Avatar initials={a.initials} color={a.color} /><div className="appointment-info"><strong>{a.name}</strong><span>{a.detail}</span></div><span className={`appt-dot appt-${i}`} /></div>)}</div></div>
    </section>
  </div>
}

function RoleDashboard({ role, onPage, onCreate, patients: people, appointments, labs, medications, invoices, admissions, clinical, beds, staff }: { role: UserRole; onPage: (p: Page) => void; onCreate: () => void; patients: Patient[]; appointments: Appointment[]; labs: ApiLab[]; medications: ApiMedication[]; invoices: ApiInvoice[]; admissions: ApiAdmission[]; clinical: ApiClinicalRecord[]; beds: ApiBed[]; staff: ApiStaff[] }) {
  const pendingLabs = labs.filter(item => item.result_status === 'pending').length
  const lowStock = medications.filter(item => item.quantity <= item.reorder_level).length
  const outstanding = invoices.reduce((sum, invoice) => sum + invoice.total - invoice.amount_paid, 0)
  const activeAdmissions = admissions.filter(item => item.status === 'admitted').length
  const metrics: [string, string, string][] = role === 'System Administrator'
    ? [['Dashboard profiles', String(Object.keys(rolePages).length), 'Administration'], ['Staff directory', String(staff.length), 'Staff'], ['Workspace modules', String(rolePages[role].length - 1), 'Administration']]
    : role === 'Doctor'
    ? [['Today’s appointments', String(appointments.length), 'Appointments'], ['Clinical encounters', String(clinical.length), 'Electronic medical records'], ['Results to review', String(labs.filter(item => item.result_status === 'ready').length), 'Laboratory']]
    : role === 'Nurse'
      ? [['Current inpatients', String(activeAdmissions), 'Admissions'], ['Beds available', String(beds.filter(item => item.status === 'available').length), 'Bed management'], ['Recent clinical records', String(clinical.length), 'Electronic medical records']]
      : role === 'Laboratory Technician'
        ? [['Tests awaiting processing', String(pendingLabs), 'Laboratory'], ['Results ready for review', String(labs.filter(item => item.result_status === 'ready').length), 'Laboratory'], ['Patients in directory', String(people.length), 'Patients']]
        : role === 'Pharmacist'
          ? [['Items below reorder level', String(lowStock), 'Pharmacy'], ['Active prescriptions', String(medications.length), 'Pharmacy'], ['Patients in directory', String(people.length), 'Patients']]
          : role === 'Accountant'
            ? [['Outstanding balance', `$${outstanding.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 'Billing'], ['Invoices to follow up', String(invoices.filter(invoice => invoice.status !== 'paid').length), 'Billing'], ['Payments recorded', String(invoices.filter(invoice => invoice.amount_paid > 0).length), 'Billing']]
            : [['Patients registered', String(people.length), 'Patients'], ['Appointments today', String(appointments.length), 'Appointments'], ['Current admissions', String(activeAdmissions), 'Admissions']]
  const actions = role === 'System Administrator' ? ['Administration', 'Staff', 'Departments', 'Overview'] as Page[] : rolePages[role].filter(item => item !== 'Overview').slice(0, 4)
  const roleTitle = role === 'System Administrator' ? 'System administration' : `${role} workspace`
  const subtitle = role === 'System Administrator' ? 'Review assigned workspace access and system configuration.' : `Your ${role.toLowerCase()} worklist and key tasks for today.`
  return <div className="page-content subpage role-dashboard"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> {todayLabel()}</div><h1>{roleTitle}</h1><p className="page-subtitle">{subtitle}</p></div>{rolePages[role].includes('Appointments') && <button className="primary-button" onClick={onCreate}><Plus size={17} /> New appointment</button>}</div>
    <div className="metric-strip role-metrics">{metrics.map(([label, value, target]) => <button key={label} onClick={() => onPage(target as Page)}><span>{label}</span><strong>{value}</strong></button>)}</div>
          <section className="panel role-workspace"><div className="panel-heading"><div><h2>Work areas</h2><p>Open a workspace to continue</p></div><span className="status status-on-shift"><i />{role}</span></div><div className="role-action-grid">{actions.map((item, index) => <button className="role-action" key={item} onClick={() => onPage(item)}><span className={`role-action-icon tone-${index % 4}`}>{item === 'Appointments' ? <CalendarDays size={18} /> : item === 'Electronic medical records' ? <ClipboardList size={18} /> : item === 'Admissions' ? <DoorOpen size={18} /> : item === 'Laboratory' ? <FlaskConical size={18} /> : item === 'Pharmacy' ? <Pill size={18} /> : item === 'Billing' ? <DollarSign size={18} /> : item === 'Bed management' ? <BedDouble size={18} /> : <UsersRound size={18} />}</span><strong>{item}</strong><span>Open workspace <ArrowRight size={14} /></span></button>)}</div></section>
          <section className="panel role-queue"><div className="panel-heading"><div><h2>{role === 'System Administrator' ? 'Assigned role capabilities' : role === 'Laboratory Technician' ? 'Tests awaiting processing' : role === 'Pharmacist' ? 'Stock needing attention' : role === 'Accountant' ? 'Invoices requiring follow-up' : role === 'Nurse' ? 'Current admissions' : 'Today’s appointments'}</h2><p>Current records from your facility</p></div></div>
            {role === 'System Administrator' ? <SimpleQueue rows={Object.entries(rolePages).map(([name, pages]) => [name, `${pages.length} workspaces`, 'Configured'])} empty="No role profiles configured." />
        : role === 'Laboratory Technician' ? <SimpleQueue rows={labs.filter(item => item.result_status !== 'reviewed').slice(0, 5).map(item => [people.find(person => person.apiId === item.patient_id)?.name || 'Patient', item.test_name, item.result_status])} empty="No lab tests need action." />
        : role === 'Pharmacist' ? <SimpleQueue rows={medications.filter(item => item.quantity <= item.reorder_level).slice(0, 5).map(item => [item.name, `${item.quantity} units`, 'Reorder'])} empty="All listed medicines are above reorder level." />
          : role === 'Accountant' ? <SimpleQueue rows={invoices.filter(item => item.status !== 'paid').slice(0, 5).map(item => [item.invoice_number, item.description, `$${(item.total - item.amount_paid).toFixed(2)} due`])} empty="No outstanding invoices." />
            : role === 'Nurse' ? <SimpleQueue rows={admissions.filter(item => item.status === 'admitted').slice(0, 5).map(item => [people.find(person => person.apiId === item.patient_id)?.name || 'Patient', item.reason || 'Inpatient care', item.admission_date])} empty="No current admissions." />
              : <SimpleQueue rows={appointments.slice(0, 5).map(item => [item.name, item.detail, `${item.time} · ${item.status}`])} empty="No appointments scheduled in this view." />}</section>
  </div>
}

function SimpleQueue({ rows, empty }: { rows: string[][]; empty: string }) {
  return rows.length ? <div className="role-queue-list">{rows.map((row, index) => <div className="role-queue-row" key={`${row[0]}-${index}`}><span className="queue-index">{String(index + 1).padStart(2, '0')}</span><strong>{row[0]}</strong><span>{row[1]}</span><Status status={row[2]} /></div>)}</div> : <div className="empty-state">{empty}</div>
}

function AdministrationPage({ staff, live }: { staff: ApiStaff[]; live: boolean }) {
  const roles = Object.entries(rolePages) as [UserRole, Page[]][]
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> SYSTEM CONTROLS</div><h1>Administration</h1><p className="page-subtitle">Review workspace profiles, staff records, and system readiness.</p></div><span className={`status ${live ? 'status-on-shift' : 'status-pending'}`}><i />{live ? 'API connected' : 'API unavailable'}</span></div>
    <div className="metric-strip"><div><span>Role profiles</span><strong>{roles.length}</strong></div><div><span>Staff records</span><strong>{staff.length}</strong></div><div><span>Authentication</span><strong>Enabled</strong></div><div><span>Audit trail</span><strong>Enabled</strong></div></div>
    <div className="admin-notice"><ShieldCheck size={18} /><div><strong>Permissions are enforced by the API</strong><p>Accounts, facility memberships, role permissions, and audit events are checked server-side on every protected request.</p></div></div>
    <div className="panel directory-panel admin-panel"><div className="panel-heading"><div><h2>Role and workspace map</h2><p>API-enforced access for this account’s facility.</p></div></div><div className="table-scroll"><table><thead><tr><th>ROLE</th><th>VISIBLE WORKSPACES</th><th>COUNT</th></tr></thead><tbody>{roles.map(([name, pages]) => <tr key={name}><td><strong>{name}</strong></td><td>{pages.filter(item => item !== 'Overview').join(' · ')}</td><td>{pages.length - 1}</td></tr>)}</tbody></table></div></div>
    <div className="panel directory-panel admin-panel"><div className="panel-heading"><div><h2>Staff directory</h2><p>Roster records do not include login accounts or credentials.</p></div></div><div className="table-scroll"><table><thead><tr><th>STAFF MEMBER</th><th>JOB ROLE</th><th>EMAIL</th><th>SHIFT</th></tr></thead><tbody>{staff.map(person => <tr key={person.id}><td><strong>{person.full_name}</strong></td><td>{person.role}</td><td>{person.email}</td><td><Status status={person.shift_status.replaceAll('_', ' ').replace(/\b\w/g, value => value.toUpperCase())} /></td></tr>)}</tbody></table>{live && staff.length === 0 && <div className="empty-state">No staff records have been added.</div>}</div></div>
  </div>
}

function ClinicalRecordsPage({ data, patients: people, live, clinician, onUpdate }: { data: ApiClinicalRecord[]; patients: Patient[]; live: boolean; clinician: string; onUpdate: React.Dispatch<React.SetStateAction<ApiClinicalRecord[]>> }) {
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const records = data
  const personName = (id: string) => people.find(person => person.apiId === id || person.id === id)?.name || 'Patient record'
  const saveRecord = async (draft: Omit<ApiClinicalRecord, 'id' | 'created_at'>) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      const saved = await apiRequest<ApiClinicalRecord>('/api/clinical-records', { method: 'POST', body: JSON.stringify(draft) })
      onUpdate(curr => [saved, ...curr]); setError(''); setShowForm(false)
    } catch { setError('Could not save the encounter. Check the patient details and try again.') }
  }
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> CLINICAL WORKSPACE</div><h1>Electronic medical records</h1><p className="page-subtitle">Document diagnoses, clinical notes, allergies, vitals, and treatment plans.</p></div><button className="primary-button" onClick={() => setShowForm(true)}><Plus size={17} /> New encounter</button></div>
    <div className="metric-strip"><div><span>Encounters recorded</span><strong>{records.length}</strong></div><div><span>Patients with records</span><strong>{new Set(records.map(item => item.patient_id)).size}</strong></div><div><span>Care team</span><strong>{new Set(records.map(item => item.clinician_name)).size}</strong></div><div><span>Allergy alerts</span><strong className="warning-value">{records.filter(item => item.allergies && !/none known/i.test(item.allergies)).length}</strong></div></div>
    {error && <div className="inline-error">{error}</div>}
    <div className="clinical-record-list">{records.map(record => <article className="panel clinical-record" key={record.id}><div className="clinical-record-head"><div><span className="record-date">{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(record.created_at))}</span><h2>{record.diagnosis || 'Clinical encounter'}</h2><p>{personName(record.patient_id)} · {record.clinician_name || clinician}</p></div><span className="clinical-mark"><HeartPulse size={18} /></span></div><div className="clinical-vitals">{[['Blood pressure', record.blood_pressure && `${record.blood_pressure} mmHg`], ['Temperature', record.temperature_c && `${record.temperature_c} °C`], ['Heart rate', record.heart_rate && `${record.heart_rate} bpm`], ['Weight', record.weight_kg && `${record.weight_kg} kg`]].filter(([, value]) => value).map(([label, value]) => <div key={label as string}><span>{label}</span><strong>{value}</strong></div>)}</div><div className="clinical-detail-grid"><div><span>Clinical notes</span><p>{record.clinical_notes || 'No notes recorded.'}</p></div><div><span>Allergies</span><p className={record.allergies && !/none known/i.test(record.allergies) ? 'allergy-alert' : ''}>{record.allergies || 'Not recorded'}</p></div><div><span>Treatment plan</span><p>{record.treatment_plan || 'No treatment plan recorded.'}</p></div></div></article>)}{records.length === 0 && <div className="panel empty-state">No clinical encounters are recorded yet.</div>}</div>
    {showForm && <ClinicalRecordForm patients={people} clinician={clinician} onClose={() => { setShowForm(false); setError('') }} onSave={saveRecord} />}
  </div>
}

function ClinicalRecordForm({ patients: people, clinician, onClose, onSave }: { patients: Patient[]; clinician: string; onClose: () => void; onSave: (record: Omit<ApiClinicalRecord, 'id' | 'created_at'>) => void }) {
  const [patient, setPatient] = useState(people[0]?.apiId || people[0]?.id || '')
  const [diagnosis, setDiagnosis] = useState('')
  const [notes, setNotes] = useState('')
  const [allergies, setAllergies] = useState('')
  const [bloodPressure, setBloodPressure] = useState('')
  const [temperature, setTemperature] = useState('')
  const [heartRate, setHeartRate] = useState('')
  const [weight, setWeight] = useState('')
  const [plan, setPlan] = useState('')
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal clinical-modal"><div className="modal-heading"><span className="modal-icon"><ClipboardList size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>New clinical encounter</h2><p>Record the visit in the patient’s longitudinal chart.</p><form onSubmit={event => { event.preventDefault(); onSave({ patient_id: patient, clinician_name: clinician, diagnosis, clinical_notes: notes, allergies, blood_pressure: bloodPressure, temperature_c: temperature, heart_rate: heartRate, weight_kg: weight, treatment_plan: plan }) }}><label>Patient<select required value={patient} onChange={event => setPatient(event.target.value)}>{people.map(person => <option key={person.id} value={person.apiId || person.id}>{person.name} · {person.id}</option>)}</select></label><label>Diagnosis<input required value={diagnosis} onChange={event => setDiagnosis(event.target.value)} placeholder="e.g. Seasonal asthma" /></label><label>Clinical notes<textarea required value={notes} onChange={event => setNotes(event.target.value)} placeholder="Symptoms, exam findings, and assessment" /></label><label>Allergies<input value={allergies} onChange={event => setAllergies(event.target.value)} placeholder="List allergies or enter None known" /></label><div className="form-row"><label>Blood pressure<input value={bloodPressure} onChange={event => setBloodPressure(event.target.value)} placeholder="120/80" /></label><label>Temperature °C<input value={temperature} onChange={event => setTemperature(event.target.value)} placeholder="36.8" /></label></div><div className="form-row"><label>Heart rate bpm<input value={heartRate} onChange={event => setHeartRate(event.target.value)} placeholder="72" /></label><label>Weight kg<input value={weight} onChange={event => setWeight(event.target.value)} placeholder="68.4" /></label></div><label>Treatment plan<textarea value={plan} onChange={event => setPlan(event.target.value)} placeholder="Medication, advice, and follow-up" /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} /> Save encounter</button></div></form></section></div>
}

function AdmissionsPage({ data, patients: people, beds, departments: depts, live, canManage, onUpdate, onBedsUpdate }: { data: ApiAdmission[]; patients: Patient[]; beds: ApiBed[]; departments: ApiDepartment[]; live: boolean; canManage: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiAdmission[]>>; onBedsUpdate: React.Dispatch<React.SetStateAction<ApiBed[]>> }) {
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const admissions = data
  const active = admissions.filter(admission => admission.status === 'admitted')
  const availableBeds = beds.filter(bed => bed.status === 'available')
  const name = (id: string) => people.find(person => person.apiId === id || person.id === id)?.name || 'Patient record'
  const bed = (id: string | null) => beds.find(item => item.id === id)
  const create = async (payload: { patient_id: string; bed_id: string | null; admission_date: string; reason: string }) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      const saved = await apiRequest<ApiAdmission>('/api/admissions', { method: 'POST', body: JSON.stringify(payload) })
      onUpdate(curr => [saved, ...curr]);
      onBedsUpdate(await apiRequest<ApiBed[]>('/api/beds'))
      setShowForm(false); setError('')
    } catch { setError('Could not admit the patient. Confirm that the bed is still available.') }
  }
  const discharge = async (admission: ApiAdmission) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      const saved = await apiRequest<ApiAdmission>(`/api/admissions/${admission.id}/discharge`, { method: 'PATCH' })
      onUpdate(curr => curr.map(item => item.id === admission.id ? saved : item))
      onBedsUpdate(await apiRequest<ApiBed[]>('/api/beds'))
      setError('')
    } catch { setError('Could not discharge this admission.') }
  }
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> INPATIENT CARE</div><h1>Admissions</h1><p className="page-subtitle">Track inpatient stays, assign beds, and complete discharges.</p></div>{canManage && <button className="primary-button" onClick={() => setShowForm(true)}><Plus size={17} /> Admit patient</button>}</div><div className="metric-strip"><div><span>Current inpatients</span><strong>{active.length}</strong></div><div><span>Available beds</span><strong>{availableBeds.length}</strong></div><div><span>Admissions in view</span><strong>{admissions.length}</strong></div><div><span>Discharged</span><strong>{admissions.filter(item => item.status === 'discharged').length}</strong></div></div>{error && <div className="inline-error">{error}</div>}
    <div className="panel directory-panel"><div className="panel-heading"><div><h2>Inpatient census</h2><p>Admission and discharge activity across wards</p></div><span className="bed-occupancy">{active.length} active</span></div><div className="table-scroll"><table><thead><tr><th>PATIENT</th><th>WARD / BED</th><th>ADMISSION DATE</th><th>REASON</th><th>STATUS</th><th>DISCHARGE DATE</th>{canManage && <th>ACTION</th>}</tr></thead><tbody>{admissions.map(admission => { const assigned = bed(admission.bed_id); return <tr key={admission.id}><td><strong>{name(admission.patient_id)}</strong></td><td>{assigned ? `${depts.find(dept => dept.id === assigned.department_id)?.name || 'Ward'} · ${assigned.label}` : 'Unassigned'}</td><td>{admission.admission_date}</td><td>{admission.reason || '—'}</td><td><Status status={admission.status} /></td><td>{admission.discharge_date || '—'}</td>{canManage && <td><button className="stock-button" disabled={admission.status !== 'admitted'} onClick={() => void discharge(admission)}>{admission.status === 'admitted' ? 'Discharge' : 'Completed'}</button></td>}</tr> })}</tbody></table>{admissions.length === 0 && <div className="empty-state">No admissions recorded yet.</div>}</div></div>
    {showForm && canManage && <AdmissionForm patients={people} beds={availableBeds} onClose={() => setShowForm(false)} onSave={create} />}
  </div>
}

function AdmissionForm({ patients: people, beds, onClose, onSave }: { patients: Patient[]; beds: ApiBed[]; onClose: () => void; onSave: (payload: { patient_id: string; bed_id: string | null; admission_date: string; reason: string }) => void }) {
  const [patient, setPatient] = useState(people[0]?.apiId || people[0]?.id || '')
  const [bed, setBed] = useState('')
  const [date, setDate] = useState(todayInput())
  const [reason, setReason] = useState('')
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><div className="modal-heading"><span className="modal-icon"><DoorOpen size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>Admit patient</h2><p>Open an inpatient stay and assign an available bed.</p><form onSubmit={event => { event.preventDefault(); onSave({ patient_id: patient, bed_id: bed || null, admission_date: date, reason }) }}><label>Patient<select required value={patient} onChange={event => setPatient(event.target.value)}>{people.map(person => <option key={person.id} value={person.apiId || person.id}>{person.name} · {person.id}</option>)}</select></label><label>Available bed<select value={bed} onChange={event => setBed(event.target.value)}><option value="">Leave unassigned</option>{beds.map(item => <option key={item.id} value={item.id}>{item.label} · Room {item.room}</option>)}</select></label><div className="form-row"><label>Admission date<input required type="date" value={date} onChange={event => setDate(event.target.value)} /></label><label>Reason for admission<input value={reason} onChange={event => setReason(event.target.value)} placeholder="e.g. Observation" /></label></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} /> Confirm admission</button></div></form></section></div>
}

function StatCard({ label, value, suffix, delta, up, note, icon, tone, spark }: { label: string; value: string; suffix?: string; delta: string; up?: boolean; note: string; icon: React.ReactNode; tone: string; spark: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${tone}`}>{icon}</span></div><div className="stat-value">{value}<small>{suffix}</small></div><div className="stat-bottom"><span className={`stat-delta ${up ? 'positive' : ''}`}>{up && <ArrowUpRight size={13} />}{!up && tone === 'mint' && <ArrowDownRight size={13} />}{delta}</span><span>{note}</span></div><svg className={`sparkline spark-${tone}`} viewBox="0 0 90 35" preserveAspectRatio="none"><path d={spark} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg></div>
}

function Status({ status }: { status: string }) {
  const cls = status.toLowerCase().replaceAll(' ', '-')
  return <span className={`status status-${cls}`}><i />{status}</span>
}

function PatientsPage({ items, canCreate, onCreate, summary }: { items: Patient[]; canCreate: boolean; onCreate: () => void; summary: ApiSummary | null }) {
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> PATIENT DIRECTORY</div><h1>Patients</h1><p className="page-subtitle">Manage patient records and coordinate care.</p></div>{canCreate && <button className="primary-button" onClick={onCreate}><Plus size={17} /> Register patient</button>}</div><div className="metric-strip"><div><span>Total registered</span><strong>{summary?.patient_count.toLocaleString() ?? '0'}</strong></div><div><span>Appointments today</span><strong>{summary?.appointments_today ?? 0}</strong></div><div><span>In current view</span><strong>{items.length}</strong></div><div><span>New this month</span><strong>0</strong></div></div><div className="panel directory-panel"><div className="panel-heading"><div><h2>All patients</h2><p>Search by name, patient ID or department</p></div><button className="secondary-button" onClick={() => window.print()}><ArrowDownRight size={16} /> Export list</button></div><div className="table-scroll"><table><thead><tr><th>PATIENT</th><th>PATIENT ID</th><th>PHONE</th><th>EMERGENCY CONTACT</th><th>DEPARTMENT</th><th>ATTENDING DOCTOR</th><th>STATUS</th><th>LAST VISIT</th></tr></thead><tbody>{items.map(p => <tr key={p.id}><td><div className="patient-name"><Avatar initials={p.initials} color={p.color} /><strong>{p.name}</strong></div></td><td>{p.id}</td><td>{p.phone || '—'}</td><td>{p.emergencyContactName ? `${p.emergencyContactName}${p.emergencyContactPhone ? ` · ${p.emergencyContactPhone}` : ''}` : '—'}</td><td>{p.department}</td><td>{p.doctor}</td><td><Status status={p.status} /></td><td className="time-cell">{p.time ? `Today, ${p.time}` : '—'}</td></tr>)}</tbody></table>{items.length === 0 && <div className="empty-state">No patients match your search.</div>}</div><div className="table-foot"><span>Showing <strong>{items.length}</strong> patient records</span><div><button disabled>Previous</button><button className="page-number">1</button><button>2</button><button>3</button><button>Next</button></div></div></div></div>
}

function AppointmentsPage({ items, date, onDate, canCreate, onCreate, onStatus }: { items: Appointment[]; date: string; onDate: (date: string) => void; canCreate: boolean; onCreate: () => void; onStatus: (a: Appointment, status: string) => void }) {
  const completed = items.filter(a => a.status.toLowerCase() === 'completed').length
  const selectedDay = new Date(`${date}T12:00:00`)
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> SCHEDULE & COORDINATION</div><h1>Appointments</h1><p className="page-subtitle">Keep care moving on schedule across hospital departments.</p></div>{canCreate && <button className="primary-button" onClick={onCreate}><Plus size={17} /> New appointment</button>}</div><div className="schedule-toolbar"><div className="schedule-date"><button aria-label="Previous day" onClick={() => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - 1); onDate(todayInput(d)) }}><ArrowRight className="flip-icon" size={16} /></button><strong>{todayLabel(selectedDay)}</strong><button aria-label="Next day" onClick={() => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + 1); onDate(todayInput(d)) }}><ArrowRight size={16} /></button><input className="schedule-date-input" type="date" value={date} onChange={e => onDate(e.target.value)} aria-label="Select schedule date" /></div><div className="schedule-modes"><button className="selected">Day</button><button disabled>Week</button><button disabled>Month</button></div></div><div className="schedule-layout"><div className="panel schedule-board"><div className="schedule-summary"><span><i className="legend-blue" /> Scheduled <strong>{items.length}</strong></span><span><i className="schedule-green" /> Completed <strong>{completed}</strong></span><span><i className="schedule-orange" /> Waiting <strong>{items.length - completed}</strong></span></div>{items.map((a, i) => <div className="schedule-item" key={a.apiId || `${a.name}-${a.time}`}><div className="schedule-hour">{a.time}<small>local</small></div><div className={`schedule-event event-${i % 4}`}><Avatar initials={a.initials} color={a.color} small /><div><strong>{a.name}</strong><span>{a.detail}</span></div><select className="status-select" value={a.status.toLowerCase().replaceAll(' ', '_')} onChange={e => onStatus(a, e.target.value.replaceAll('_', ' '))}><option value="confirmed">Confirmed</option><option value="checked_in">Checked in</option><option value="in_progress">In progress</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></div></div>)}{items.length === 0 && <div className="empty-state">No appointments match your search.</div>}</div><div className="panel day-summary"><h2>Selected day</h2><p>{todayLabel(selectedDay, { weekday: 'long', month: 'short', day: 'numeric' })}</p><div className="summary-number"><strong>{items.length}</strong><span>appointments scheduled</span></div><div className="summary-progress"><span style={{ width: `${items.length ? completed / items.length * 100 : 0}%` }} /></div><div className="summary-split"><span>Completed <strong>{completed}</strong></span><span>Remaining <strong>{items.length - completed}</strong></span></div><div className="summary-note"><Clock3 size={16} /><span>Schedule updates are saved to the hospital record.</span></div>{canCreate && <button className="secondary-button full-button" onClick={onCreate}>Add appointment</button>}</div></div></div>
}



function AppointmentModal({ onClose, onSave, prefillName = '', lockPatient = false }: { onClose: () => void; onSave: (a: Appointment, patientName: string, department: string, scheduledDate: string) => void; prefillName?: string; lockPatient?: boolean }) {
  const [name, setName] = useState(prefillName)
  const [department, setDepartment] = useState('Cardiology')
  const [time, setTime] = useState('11:30')
  const [scheduledDate, setScheduledDate] = useState(todayInput())
  const [error, setError] = useState('')
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!name.trim()) { setError('Enter the patient’s name to continue.'); return } const initials = name.trim().split(/\s+/).slice(0, 2).map(n => n[0]?.toUpperCase()).join(''); onSave({ name: name.trim(), initials, color: 'blue', detail: `${department} · Consultation`, time, status: 'Confirmed' }, name.trim(), department, scheduledDate) }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><span className="modal-icon"><CalendarDays size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="modal-title">Schedule appointment</h2><p>Add a new patient visit to the hospital schedule.</p><form onSubmit={submit}><label>Patient name<input autoFocus readOnly={lockPatient} value={name} onChange={e => { setName(e.target.value); setError('') }} placeholder="e.g. Olivia Rhye" /></label><label>Department<select value={department} onChange={e => setDepartment(e.target.value)}><option>Cardiology</option><option>Neurology</option><option>Pediatrics</option><option>Orthopedics</option><option>Emergency care</option><option>Laboratory</option></select></label><div className="form-row"><label>Date<input type="date" value={scheduledDate} onChange={e => setScheduledDate(e.target.value)} /></label><label>Time<input type="time" value={time} onChange={e => setTime(e.target.value)} /></label></div>{error && <span className="form-error">{error}</span>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={16} /> Schedule visit</button></div></form></section></div>
}

function PatientModal({ onClose, onSave, departments: depts }: { onClose: () => void; onSave: (person: { name: string; mrn: string; department: string; dateOfBirth: string; phone: string; email: string; emergencyContactName: string; emergencyContactPhone: string }) => void; departments: ApiDepartment[] }) {
  const [name, setName] = useState(''); const [mrn, setMrn] = useState(''); const [department, setDepartment] = useState(depts[0]?.name || 'Cardiology'); const [dateOfBirth, setDateOfBirth] = useState(''); const [phone, setPhone] = useState(''); const [email, setEmail] = useState(''); const [emergencyContactName, setEmergencyContactName] = useState(''); const [emergencyContactPhone, setEmergencyContactPhone] = useState(''); const [error, setError] = useState('')
  const names = depts.length ? depts.map(d => d.name) : ['Cardiology', 'Neurology', 'Pediatrics', 'Orthopedics', 'Emergency care', 'Laboratory']
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (name.trim().length < 2) { setError('Enter the patient’s full name.'); return } onSave({ name: name.trim(), mrn: mrn.trim(), department, dateOfBirth, phone: phone.trim(), email: email.trim(), emergencyContactName: emergencyContactName.trim(), emergencyContactPhone: emergencyContactPhone.trim() }) }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="modal patient-modal" role="dialog" aria-modal="true" aria-labelledby="patient-modal-title"><div className="modal-heading"><span className="modal-icon"><UsersRound size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="patient-modal-title">Register patient</h2><p>Create a patient record with contact and emergency details.</p><form onSubmit={submit}><label>Full name<input autoFocus required value={name} onChange={e => { setName(e.target.value); setError('') }} placeholder="Patient full name" /></label><label>Medical record number <span className="optional-label">Optional · generated automatically</span><input value={mrn} onChange={e => setMrn(e.target.value)} placeholder="e.g. NS-10521" /></label><div className="form-row"><label>Date of birth<input type="date" value={dateOfBirth} onChange={e => setDateOfBirth(e.target.value)} /></label><label>Primary department<select value={department} onChange={e => setDepartment(e.target.value)}>{names.map(x => <option key={x}>{x}</option>)}</select></label></div><div className="form-row"><label>Phone<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Patient phone" /></label><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Patient email" /></label></div><div className="form-row"><label>Emergency contact<input value={emergencyContactName} onChange={e => setEmergencyContactName(e.target.value)} placeholder="Contact name" /></label><label>Emergency phone<input type="tel" value={emergencyContactPhone} onChange={e => setEmergencyContactPhone(e.target.value)} placeholder="Contact phone" /></label></div>{error && <span className="form-error">{error}</span>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={16} /> Create patient record</button></div></form></section></div>
}

function PrescriptionModal({ patients: people, medications, onClose, onSave }: { patients: Patient[]; medications: ApiMedication[]; onClose: () => void; onSave: (draft: PrescriptionDraft) => void }) {
  const medicationOptions = medications.length ? medications : [{ id: 'ator', name: 'Atorvastatin', strength: '20mg', category: '', quantity: 126, reorder_level: 40, unit_price: 9.5, location: 'Central pharmacy' }, { id: 'amox', name: 'Amoxicillin', strength: '500mg', category: '', quantity: 248, reorder_level: 60, unit_price: 8.5, location: 'Central pharmacy' }]
  const [patientId, setPatientId] = useState(people[0]?.apiId || people[0]?.id || '')
  const [medicationId, setMedicationId] = useState(medicationOptions[0]?.id || '')
  const [prescribedBy, setPrescribedBy] = useState('Dr. Emily Carter')
  const [dosage, setDosage] = useState('Once daily')
  const [quantity, setQuantity] = useState('30')
  const [error, setError] = useState('')
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (!patientId || !medicationId || !dosage.trim()) { setError('Complete all prescription fields.'); return } const item = medicationOptions.find(m => m.id === medicationId); if (Number(quantity) > (item?.quantity || 0)) { setError('Requested quantity exceeds available stock.'); return } onSave({ patient_id: patientId, medication_id: medicationId, prescribed_by: prescribedBy, dosage: dosage.trim(), quantity: Number(quantity) }) }
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="rx-modal-title"><div className="modal-heading"><span className="modal-icon"><Pill size={19} /></span><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div><h2 id="rx-modal-title">Create prescription</h2><p>Issue a patient prescription and deduct stock from pharmacy.</p><form onSubmit={submit}><label>Patient<select value={patientId} onChange={e => setPatientId(e.target.value)}>{people.map(p => <option key={p.apiId || p.id} value={p.apiId || p.id}>{p.name} · {p.id}</option>)}</select></label><label>Medication<select value={medicationId} onChange={e => setMedicationId(e.target.value)}>{medicationOptions.map(m => <option key={m.id} value={m.id}>{m.name} · {m.strength} · {m.quantity} in stock</option>)}</select></label><label>Prescribed by<input value={prescribedBy} onChange={e => setPrescribedBy(e.target.value)} /></label><div className="form-row"><label>Dosage<input value={dosage} onChange={e => setDosage(e.target.value)} placeholder="e.g. 20mg once daily" /></label><label>Quantity<input type="number" min="1" value={quantity} onChange={e => setQuantity(e.target.value)} /></label></div>{error && <span className="form-error">{error}</span>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={16} /> Issue prescription</button></div></form></section></div>
}

export default App

function LiveDepartmentsPage({ data, live }: { data: ApiDepartment[]; live: boolean }) {
  const records = data; const colors = ['blue', 'violet', 'mint', 'amber', 'rose', 'lilac']
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> HOSPITAL ORGANIZATION</div><h1>Departments</h1><p className="page-subtitle">Teams, clinical leadership and bed capacity across Northstar.</p></div><button className="secondary-button" onClick={() => window.print()}><ArrowDownRight size={16} /> Export directory</button></div><div className="department-cards">{records.map((d, i) => <div className="panel department-card" key={d.id}><div className={`dept-icon ${colors[i % colors.length]}`}><Stethoscope size={18} /></div><div className="dept-card-title"><div><h2>{d.name}</h2><span>Department</span></div><button className="more-button" aria-label={`More ${d.name} options`}><MoreHorizontal size={19} /></button></div><div className="dept-lead"><Avatar initials={d.lead_name.split(/\s+/).slice(-2).map(x => x[0]).join('').toUpperCase()} color={colors[i % colors.length]} small /><span>Department lead<strong>{d.lead_name}</strong></span></div><div className="dept-stats"><div><span>Staff</span><strong>{d.staff_count}</strong></div><div><span>Beds occupied</span><strong>{d.beds_occupied}</strong></div><div><span>Bed capacity</span><strong>{d.bed_capacity || '—'}</strong></div></div><div className="dept-foot"><span><i className="live-dot" /> Active</span><span>{d.bed_capacity ? `${Math.round(d.beds_occupied / d.bed_capacity * 100)}% occupied` : 'Outpatient service'}</span></div></div>)}</div></div>
}

function LiveStaffPage({ data, departments: depts, live, onUpdate }: { data: ApiStaff[]; departments: ApiDepartment[]; live: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiStaff[]>> }) {
  const people = data; const onShift = people.filter(p => p.shift_status === 'on_shift').length; const colors = ['lilac', 'peach', 'mint', 'blue', 'rose', 'gold']
  const setShift = async (person: ApiStaff, shift_status: string) => { try { if (!live) throw new Error('Hospital API is unavailable'); const updated = await apiRequest<ApiStaff>(`/api/staff/${person.id}/shift`, { method: 'PATCH', body: JSON.stringify({ shift_status }) }); onUpdate(curr => curr.map(item => item.id === person.id ? updated : item)) } catch { /* Keep the last confirmed shift status. */ } }
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> PEOPLE & OPERATIONS</div><h1>Staff</h1><p className="page-subtitle">Staffing overview for the hospital campus. Update shift status from the roster.</p></div><button className="secondary-button" onClick={() => window.print()}><ArrowDownRight size={16} /> Export roster</button></div><div className="metric-strip"><div><span>Staff on roster</span><strong>{data.length}</strong></div><div><span>On shift</span><strong>{onShift}</strong></div><div><span>Departments</span><strong>{depts.length}</strong></div><div><span>Open shifts</span><strong className="warning-value">06</strong></div></div><div className="panel directory-panel"><div className="panel-heading"><div><h2>Today’s staff</h2><p>{todayLabel(new Date(), { weekday: 'long', month: 'short', day: 'numeric' })} · hospital campus</p></div><span className="status status-on-shift"><i/>Shift roster</span></div><div className="table-scroll"><table><thead><tr><th>TEAM MEMBER</th><th>ROLE & DEPARTMENT</th><th>EMAIL</th><th>STATUS</th></tr></thead><tbody>{people.map((p, i) => <tr key={p.id}><td><div className="patient-name"><Avatar initials={p.full_name.split(/\s+/).slice(-2).map(x => x[0]).join('').toUpperCase()} color={colors[i % colors.length]} /><strong>{p.full_name}</strong></div></td><td>{p.role} · {depts.find(d => d.id === p.department_id)?.name || 'Clinical team'}</td><td>{p.email}</td><td><select className="status-select" value={p.shift_status} onChange={event => void setShift(p, event.target.value)}><option value="on_shift">On shift</option><option value="on_break">On break</option><option value="off_shift">Off shift</option></select></td></tr>)}</tbody></table>{live && people.length === 0 && <div className="empty-state">No staff records have been added.</div>}</div><div className="table-foot"><span>Showing <strong>{people.length}</strong> staff records</span><span>Campus: <strong>Central</strong></span></div></div></div>
}

function LivePharmacyPage({ data, prescriptions, patients, live, canRestock, canPrescribe, onUpdate, onCreate }: { data: ApiMedication[]; prescriptions: ApiPrescription[]; patients: Patient[]; live: boolean; canRestock: boolean; canPrescribe: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiMedication[]>>; onCreate: () => void }) {
  const [restockItem, setRestockItem] = useState<ApiMedication | null>(null)
  const [error, setError] = useState('')
  const inventory = data
  const activeRx: ApiPrescription[] = prescriptions
  const low = inventory.filter(m => m.quantity <= m.reorder_level).length
  const expiring = inventory.filter(item => item.expiry_date && new Date(item.expiry_date).getTime() < Date.now() + 90 * 86400000).length
  const restock = async (item: ApiMedication, change: number, supplier: string, expiryDate: string) => { try { if (!live) throw new Error('Hospital API is unavailable'); const updated = await apiRequest<ApiMedication>(`/api/pharmacy/${item.id}/stock`, { method: 'PATCH', body: JSON.stringify({ change, supplier_name: supplier, expiry_date: expiryDate }) }); onUpdate(curr => curr.map(x => x.id === updated.id ? updated : x)); setRestockItem(null); setError('') } catch { setError('Could not update stock. Check the quantity, supplier, and expiry date.') } }
  const patientName = (id: string) => patients.find(p => p.apiId === id || p.id === id)?.name || 'Patient record'
  const medicationName = (id: string) => inventory.find(m => m.id === id)?.name || 'Medication'
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> MEDICATION & INVENTORY</div><h1>Pharmacy</h1><p className="page-subtitle">Manage medicine stock, suppliers, expiry dates, and prescriptions.</p></div>{canPrescribe && <button className="primary-button" onClick={onCreate}><Plus size={16} /> New prescription</button>}</div><div className="metric-strip"><div><span>Listed medications</span><strong>{inventory.length}</strong></div><div><span>Low stock items</span><strong className="warning-value">{low}</strong></div><div><span>Expiring within 90 days</span><strong className="warning-value">{expiring}</strong></div><div><span>Active prescriptions</span><strong>{activeRx.filter(p => p.status === 'active').length}</strong></div></div>{error && <div className="inline-error">{error}</div>}<div className="panel directory-panel"><div className="panel-heading"><div><h2>Medication inventory</h2><p>Record stock changes with the supplier and the expiry date.</p></div><button className="secondary-button" onClick={() => window.print()}><ArrowDownRight size={16} /> Export stock</button></div><div className="table-scroll"><table><thead><tr><th>MEDICATION</th><th>CATEGORY</th><th>IN STOCK</th><th>REORDER AT</th><th>SUPPLIER</th><th>EXPIRY</th><th>STATUS</th>{canRestock && <th>ACTION</th>}</tr></thead><tbody>{inventory.map((m, i) => { const expired = !!m.expiry_date && new Date(m.expiry_date).getTime() < Date.now(); return <tr key={m.id}><td><div className="patient-name"><Avatar initials={m.name.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()} color={['mint', 'blue', 'amber', 'rose', 'lilac'][i % 5]} /><span><strong>{m.name}</strong><small>{m.strength}</small></span></div></td><td>{m.category}</td><td><strong>{m.quantity}</strong> units</td><td>{m.reorder_level}</td><td>{m.supplier_name || '—'}</td><td>{m.expiry_date || '—'}</td><td><Status status={expired ? 'Expired' : m.quantity <= m.reorder_level ? 'Low stock' : 'Healthy'} /></td>{canRestock && <td><button className="stock-button" onClick={() => setRestockItem(m)}>Update stock</button></td>}</tr> })}</tbody></table></div></div><div className="panel directory-panel secondary-module"><div className="panel-heading"><div><h2>Recent prescriptions</h2><p>Patient orders linked to the pharmacy inventory.</p></div><span className="status status-on-shift"><i/>Prescription queue</span></div><div className="table-scroll"><table><thead><tr><th>PATIENT</th><th>MEDICATION</th><th>DOSAGE</th><th>PRESCRIBED BY</th><th>QUANTITY</th><th>STATUS</th></tr></thead><tbody>{activeRx.map(rx => <tr key={rx.id}><td>{patientName(rx.patient_id)}</td><td>{medicationName(rx.medication_id)}</td><td>{rx.dosage}</td><td>{rx.prescribed_by}</td><td>{rx.quantity}</td><td><Status status={rx.status.replace(/\b\w/g, x => x.toUpperCase())} /></td></tr>)}</tbody></table></div></div>{restockItem && canRestock && <RestockForm item={restockItem} onClose={() => setRestockItem(null)} onSave={(change, supplier, expiryDate) => restock(restockItem, change, supplier, expiryDate)} />}</div>
}

function RestockForm({ item, onClose, onSave }: { item: ApiMedication; onClose: () => void; onSave: (change: number, supplier: string, expiryDate: string) => void }) {
  const [change, setChange] = useState('10')
  const [supplier, setSupplier] = useState(item.supplier_name || '')
  const [expiryDate, setExpiryDate] = useState(item.expiry_date || '')
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><div className="modal-heading"><span className="modal-icon"><Pill size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>Update medication stock</h2><p>{item.name} · current stock {item.quantity}</p><form onSubmit={event => { event.preventDefault(); onSave(Number(change), supplier.trim(), expiryDate) }}><label>Quantity to add<input required type="number" min="1" max="100000" value={change} onChange={event => setChange(event.target.value)} /></label><label>Supplier<input required value={supplier} onChange={event => setSupplier(event.target.value)} placeholder="Supplier name" /></label><label>Expiry date<input required type="date" value={expiryDate} onChange={event => setExpiryDate(event.target.value)} /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={15} /> Add stock</button></div></form></section></div>
}
function LaboratoryPage({ data, patients: people, live, canRequest, onUpdate }: { data: ApiLab[]; patients: Patient[]; live: boolean; canRequest: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiLab[]>> }) {
  const [showRequest, setShowRequest] = useState(false)
  const [error, setError] = useState('')
  const rows = data
  const changeStatus = async (item: ApiLab) => { const next = item.result_status === 'pending' ? 'ready' : 'reviewed'; try { if (!live) throw new Error('Hospital API is unavailable'); const updated = await apiRequest<ApiLab>(`/api/lab-results/${item.id}`, { method: 'PATCH', body: JSON.stringify({ result_status: next }) }); onUpdate(curr => curr.map(x => x.id === item.id ? updated : x)) } catch { /* Keep the last confirmed result state. */ } }
  const patientName = (id: string) => people.find(p => p.apiId === id || p.id === id)?.name || 'Patient record'
  const requestTest = async (patientId: string, testName: string) => { try { if (!live) throw new Error('Hospital API is unavailable'); const saved = await apiRequest<ApiLab>('/api/lab-results', { method: 'POST', body: JSON.stringify({ patient_id: patientId, test_name: testName }) }); onUpdate(curr => [saved, ...curr]); setShowRequest(false); setError('') } catch { setError('Could not add this test request. Check the patient and test name.') } }
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> DIAGNOSTICS & RESULTS</div><h1>Laboratory</h1><p className="page-subtitle">Request tests, track specimens, and review patient results.</p></div>{canRequest && <button className="primary-button" onClick={() => setShowRequest(true)}><Plus size={16} /> Request test</button>}</div><div className="metric-strip"><div><span>Results in queue</span><strong>{rows.filter(x => x.result_status === 'pending').length}</strong></div><div><span>Ready to review</span><strong>{rows.filter(x => x.result_status === 'ready').length}</strong></div><div><span>Reviewed today</span><strong>{rows.filter(x => x.result_status === 'reviewed').length}</strong></div><div><span>Department</span><strong>Laboratory</strong></div></div>{error && <div className="inline-error">{error}</div>}<div className="panel directory-panel"><div className="panel-heading"><div><h2>Recent lab results</h2><p>Patient-linked requests and results from the shared laboratory queue</p></div><span className="status status-ready"><i/>Queue active</span></div><div className="table-scroll"><table><thead><tr><th>PATIENT</th><th>TEST</th><th>COLLECTED</th><th>RESULT STATUS</th><th>ACTION</th></tr></thead><tbody>{rows.map((lab, i) => <tr key={lab.id}><td><div className="patient-name"><Avatar initials={patientName(lab.patient_id).split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()} color={['lilac', 'peach', 'mint'][i % 3]} /><strong>{patientName(lab.patient_id)}</strong></div></td><td>{lab.test_name}</td><td>{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(lab.collected_at))}</td><td><Status status={lab.result_status.replace(/\b\w/g, x => x.toUpperCase())} /></td><td><button className="stock-button" disabled={lab.result_status === 'reviewed'} onClick={() => void changeStatus(lab)}>{lab.result_status === 'pending' ? 'Mark ready' : lab.result_status === 'ready' ? 'Review result' : 'Reviewed'}</button></td></tr>)}</tbody></table></div></div>{showRequest && canRequest && <LabRequestForm patients={people} onClose={() => setShowRequest(false)} onSave={requestTest} />}</div>
}

function LabRequestForm({ patients: people, onClose, onSave }: { patients: Patient[]; onClose: () => void; onSave: (patientId: string, testName: string) => void }) {
  const [patient, setPatient] = useState(people[0]?.apiId || people[0]?.id || '')
  const [testName, setTestName] = useState('')
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><div className="modal-heading"><span className="modal-icon"><FlaskConical size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>Request laboratory test</h2><p>Create a test request in the laboratory queue.</p><form onSubmit={event => { event.preventDefault(); onSave(patient, testName.trim()) }}><label>Patient<select required value={patient} onChange={event => setPatient(event.target.value)}>{people.map(person => <option key={person.id} value={person.apiId || person.id}>{person.name} · {person.id}</option>)}</select></label><label>Test name<input required minLength={2} value={testName} onChange={event => setTestName(event.target.value)} placeholder="e.g. Complete blood count" /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={15} /> Add to lab queue</button></div></form></section></div>
}

function BedsPage({ data, departments: depts, patients: people, live, onUpdate }: { data: ApiBed[]; departments: ApiDepartment[]; patients: Patient[]; live: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiBed[]>> }) {
  const beds = data; const available = beds.filter(b => b.status === 'available').length; const occupied = beds.filter(b => b.status === 'occupied').length; const cleaning = beds.filter(b => b.status === 'cleaning').length
  const update = async (bed: ApiBed, next: ApiBed) => { try { if (!live) throw new Error('Hospital API is unavailable'); const saved = await apiRequest<ApiBed>(`/api/beds/${bed.id}`, { method: 'PATCH', body: JSON.stringify({ status: next.status, patient_id: next.patient_id }) }); onUpdate(curr => curr.map(x => x.id === bed.id ? saved : x)) } catch { /* Keep the last confirmed bed assignment. */ } }
  const patientName = (id: string | null) => people.find(p => p.apiId === id || p.id === id)?.name || ''
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> CAPACITY & ADMISSIONS</div><h1>Bed management</h1><p className="page-subtitle">See availability and manage room turnover across the hospital.</p></div><span className="status status-on-shift"><i/>Live capacity</span></div><div className="metric-strip"><div><span>Total beds</span><strong>{beds.length}</strong></div><div><span>Available</span><strong>{available}</strong></div><div><span>Occupied</span><strong>{occupied}</strong></div><div><span>Cleaning</span><strong>{cleaning}</strong></div></div><div className="panel directory-panel"><div className="panel-heading"><div><h2>Current bed board</h2><p>{depts.length ? 'Assignments are saved to the hospital system.' : 'No departments or beds are currently configured.'}</p></div><span className="bed-occupancy">{beds.length ? Math.round(occupied / beds.length * 100) : 0}% occupancy</span></div><div className="bed-grid">{beds.map(bed => { const assigned = patientName(bed.patient_id); const dept = depts.find(d => d.id === bed.department_id)?.name || (bed.label.startsWith('C') ? 'Cardiology' : bed.label.startsWith('N') ? 'Neurology' : 'Orthopedics'); return <article className={`bed-card bed-${bed.status}`} key={bed.id}><div className="bed-card-top"><strong>{bed.label}</strong><Status status={bed.status.replace(/\b\w/g, x => x.toUpperCase())} /></div><span className="bed-room">Room {bed.room} · {dept}</span><div className="bed-assignment">{assigned ? <><Avatar initials={assigned.split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()} color="lilac" small/><span>{assigned}</span></> : <span className="bed-empty">No patient assigned</span>}</div>{bed.status === 'available' ? <select className="bed-select" value="" onChange={e => { const p = people.find(x => (x.apiId || x.id) === e.target.value); if (p) void update(bed, { ...bed, status: 'occupied', patient_id: p.apiId || p.id }) }}><option value="">Assign patient…</option>{people.map(p => <option key={p.id} value={p.apiId || p.id}>{p.name}</option>)}</select> : <button className="stock-button" onClick={() => void update(bed, { ...bed, status: bed.status === 'occupied' ? 'cleaning' : 'available', patient_id: null })}>{bed.status === 'occupied' ? 'Release to cleaning' : 'Mark ready'}</button>}</article> })}</div></div></div>
}

function BillingPage({ data, patients: people, payments, claims, live, onUpdate, onPaymentsUpdate, onClaimsUpdate }: { data: ApiInvoice[]; patients: Patient[]; payments: ApiPayment[]; claims: ApiInsuranceClaim[]; live: boolean; onUpdate: React.Dispatch<React.SetStateAction<ApiInvoice[]>>; onPaymentsUpdate: React.Dispatch<React.SetStateAction<ApiPayment[]>>; onClaimsUpdate: React.Dispatch<React.SetStateAction<ApiInsuranceClaim[]>> }) {
  const invoices = data
  const visibleClaims = claims.filter(claim => invoices.some(invoice => invoice.id === claim.invoice_id))
  const due = invoices.reduce((sum, item) => sum + item.total - item.amount_paid, 0)
  const received = invoices.reduce((sum, item) => sum + item.amount_paid, 0)
  const [paymentInvoice, setPaymentInvoice] = useState<ApiInvoice | null>(null)
  const [showClaimForm, setShowClaimForm] = useState(false)
  const [error, setError] = useState('')
  const name = (id: string) => people.find(person => person.apiId === id || person.id === id)?.name || 'Patient record'
  const recordPayment = async (invoice: ApiInvoice, amount: number, method: string, reference: string) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      await apiRequest<ApiInvoice>(`/api/invoices/${invoice.id}/payments`, { method: 'POST', body: JSON.stringify({ amount: amount.toFixed(2), method, reference }) })
      const [nextInvoices, nextPayments] = await Promise.all([apiRequest<ApiInvoice[]>('/api/invoices'), apiRequest<ApiPayment[]>('/api/payments')])
      onUpdate(nextInvoices); onPaymentsUpdate(nextPayments)
      setPaymentInvoice(null); setError('')
    } catch { setError('Could not record payment. Check the amount and invoice balance.') }
  }
  const createClaim = async (payload: { invoice_id: string; insurer: string; policy_number: string; claim_number: string; amount: number; notes: string }) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      const saved = await apiRequest<ApiInsuranceClaim>('/api/insurance-claims', { method: 'POST', body: JSON.stringify(payload) })
      onClaimsUpdate(curr => [saved, ...curr]); setShowClaimForm(false); setError('')
    } catch { setError('Could not submit the claim. Check the invoice balance and claim amount.') }
  }
  const updateClaim = async (claim: ApiInsuranceClaim, nextStatus: string) => {
    try {
      if (!live) throw new Error('Hospital API is unavailable')
      await apiRequest<ApiInsuranceClaim>(`/api/insurance-claims/${claim.id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) })
      const [nextClaims, nextInvoices, nextPayments] = await Promise.all([apiRequest<ApiInsuranceClaim[]>('/api/insurance-claims'), apiRequest<ApiInvoice[]>('/api/invoices'), apiRequest<ApiPayment[]>('/api/payments')])
      onClaimsUpdate(nextClaims); onUpdate(nextInvoices); onPaymentsUpdate(nextPayments)
      setError('')
    } catch { setError('Could not update claim status. Check the remaining invoice balance.') }
  }
  return <div className="page-content subpage"><div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-line" /> REVENUE CYCLE</div><h1>Billing</h1><p className="page-subtitle">Track invoices, cash and M-Pesa references, and insurance claims.</p></div><div className="billing-actions"><button className="secondary-button" onClick={() => window.print()}><ArrowDownRight size={16} /> Export ledger</button><button className="primary-button" onClick={() => setShowClaimForm(true)}><Plus size={16} /> Submit claim</button></div></div>
    <div className="metric-strip"><div><span>Invoices in view</span><strong>{invoices.length}</strong></div><div><span>Collected</span><strong>${received.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></div><div><span>Outstanding</span><strong className="warning-value">${due.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></div><div><span>Claims pending</span><strong>{visibleClaims.filter(claim => claim.status === 'submitted').length}</strong></div></div>{error && <div className="inline-error">{error}</div>}
    <div className="panel directory-panel"><div className="panel-heading"><div><h2>Patient invoices</h2><p>Record a payment or submit an insurer claim against the balance.</p></div><span className="status status-on-shift"><i/>Ledger current</span></div><div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>PATIENT</th><th>DESCRIPTION</th><th>TOTAL</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th>DUE</th><th>ACTION</th></tr></thead><tbody>{invoices.map(invoice => <tr key={invoice.id}><td><strong>{invoice.invoice_number}</strong></td><td>{name(invoice.patient_id)}</td><td>{invoice.description}</td><td>${invoice.total.toFixed(2)}</td><td>${invoice.amount_paid.toFixed(2)}</td><td><strong>${(invoice.total - invoice.amount_paid).toFixed(2)}</strong></td><td><Status status={invoice.status.replaceAll('_', ' ').replace(/\b\w/g, value => value.toUpperCase())} /></td><td>{invoice.due_date || '—'}</td><td><button className="stock-button" disabled={invoice.status === 'paid'} onClick={() => setPaymentInvoice(invoice)}>{invoice.status === 'paid' ? 'Settled' : 'Record payment'}</button></td></tr>)}</tbody></table></div></div>
    <div className="panel directory-panel billing-lower"><div className="panel-heading"><div><h2>Insurance claims</h2><p>Submitted claims and insurer settlement status</p></div><span className="bed-occupancy">{visibleClaims.length} claims</span></div><div className="table-scroll"><table><thead><tr><th>CLAIM</th><th>INVOICE</th><th>INSURER</th><th>POLICY</th><th>AMOUNT</th><th>STATUS</th><th>UPDATE</th></tr></thead><tbody>{visibleClaims.map(claim => <tr key={claim.id}><td>{claim.claim_number || 'Pending reference'}</td><td>{invoices.find(invoice => invoice.id === claim.invoice_id)?.invoice_number || 'Invoice'}</td><td>{claim.insurer}</td><td>{claim.policy_number || '—'}</td><td>${claim.amount.toFixed(2)}</td><td><Status status={claim.status} /></td><td><select className="status-select" value={claim.status} onChange={event => void updateClaim(claim, event.target.value)}><option value={claim.status}>{claim.status.replace(/\b\w/g, value => value.toUpperCase())}</option>{claim.status === 'submitted' && <><option value="approved">Approved</option><option value="rejected">Rejected</option></>}{claim.status === 'approved' && <><option value="paid">Paid</option><option value="rejected">Rejected</option></>}</select></td></tr>)}</tbody></table>{visibleClaims.length === 0 && <div className="empty-state">No insurer claims have been submitted.</div>}</div></div>
    <div className="panel directory-panel billing-lower"><div className="panel-heading"><div><h2>Recent payments</h2><p>Method and transaction references on recorded payments</p></div></div><div className="table-scroll"><table><thead><tr><th>INVOICE</th><th>METHOD</th><th>REFERENCE</th><th>AMOUNT</th><th>RECORDED</th></tr></thead><tbody>{payments.filter(payment => invoices.some(invoice => invoice.id === payment.invoice_id)).map(payment => <tr key={payment.id}><td>{invoices.find(invoice => invoice.id === payment.invoice_id)?.invoice_number || 'Invoice'}</td><td>{payment.method.toUpperCase()}</td><td>{payment.reference || '—'}</td><td>${payment.amount.toFixed(2)}</td><td>{new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(payment.created_at))}</td></tr>)}</tbody></table>{payments.length === 0 && <div className="empty-state">No payments have been recorded.</div>}</div></div>
    {paymentInvoice && <PaymentForm invoice={paymentInvoice} onClose={() => setPaymentInvoice(null)} onSave={(amount, method, reference) => recordPayment(paymentInvoice, amount, method, reference)} />}
    {showClaimForm && <InsuranceClaimForm invoices={invoices.filter(invoice => invoice.total > invoice.amount_paid)} onClose={() => setShowClaimForm(false)} onSave={createClaim} />}
  </div>
}

function PaymentForm({ invoice, onClose, onSave }: { invoice: ApiInvoice; onClose: () => void; onSave: (amount: number, method: string, reference: string) => void }) {
  const [amount, setAmount] = useState((invoice.total - invoice.amount_paid).toFixed(2))
  const [method, setMethod] = useState('cash')
  const [reference, setReference] = useState('')
  const [error, setError] = useState('')
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><div className="modal-heading"><span className="modal-icon"><DollarSign size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>Record payment</h2><p>{invoice.invoice_number} · balance ${(invoice.total - invoice.amount_paid).toFixed(2)}</p><form onSubmit={event => { event.preventDefault(); const value = Number(amount); if (value <= 0 || value > invoice.total - invoice.amount_paid) { setError('Enter an amount within the remaining invoice balance.'); return } if (method === 'mpesa' && !reference.trim()) { setError('Enter the M-Pesa transaction reference.'); return } onSave(value, method, reference.trim()) }}><label>Amount<input required type="number" min="0.01" max={invoice.total - invoice.amount_paid} step="0.01" value={amount} onChange={event => setAmount(event.target.value)} /></label><label>Payment method<select value={method} onChange={event => setMethod(event.target.value)}><option value="cash">Cash</option><option value="card">Card</option><option value="mpesa">M-Pesa (record reference)</option></select></label><label>{method === 'mpesa' ? 'M-Pesa transaction reference' : 'Reference'}<input required={method === 'mpesa'} value={reference} onChange={event => setReference(event.target.value)} placeholder={method === 'mpesa' ? 'e.g. QKL7AB12CD' : 'Optional receipt or reference'} /></label>{error && <span className="form-error">{error}</span>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Check size={15} /> Record payment</button></div></form></section></div>
}

function InsuranceClaimForm({ invoices, onClose, onSave }: { invoices: ApiInvoice[]; onClose: () => void; onSave: (claim: { invoice_id: string; insurer: string; policy_number: string; claim_number: string; amount: number; notes: string }) => void }) {
  const [invoiceId, setInvoiceId] = useState(invoices[0]?.id || '')
  const [insurer, setInsurer] = useState('')
  const [policy, setPolicy] = useState('')
  const [claimNumber, setClaimNumber] = useState('')
  const [amount, setAmount] = useState('')
  const [notes, setNotes] = useState('')
  const invoice = invoices.find(item => item.id === invoiceId)
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><section className="modal"><div className="modal-heading"><span className="modal-icon"><ShieldCheck size={19} /></span><button className="icon-button" aria-label="Close" onClick={onClose}><X size={17} /></button></div><h2>Submit insurance claim</h2><p>Track the claim against the patient invoice; insurer submission is tracked in the hospital system.</p><form onSubmit={event => { event.preventDefault(); onSave({ invoice_id: invoiceId, insurer, policy_number: policy, claim_number: claimNumber, amount: Number(amount), notes }) }}><label>Invoice<select required value={invoiceId} onChange={event => setInvoiceId(event.target.value)}>{invoices.map(item => <option key={item.id} value={item.id}>{item.invoice_number} · balance ${(item.total - item.amount_paid).toFixed(2)}</option>)}</select></label><label>Insurer<input required value={insurer} onChange={event => setInsurer(event.target.value)} placeholder="Insurance provider" /></label><div className="form-row"><label>Policy number<input value={policy} onChange={event => setPolicy(event.target.value)} /></label><label>Claim reference<input value={claimNumber} onChange={event => setClaimNumber(event.target.value)} /></label></div><label>Claim amount<input required type="number" min="0.01" max={invoice ? invoice.total - invoice.amount_paid : undefined} step="0.01" value={amount} onChange={event => setAmount(event.target.value)} /></label><label>Notes<textarea value={notes} onChange={event => setNotes(event.target.value)} placeholder="Optional claim details" /></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button"><Plus size={15} /> Submit claim</button></div></form></section></div>
}


