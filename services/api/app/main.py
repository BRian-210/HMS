from contextlib import asynccontextmanager
from datetime import date
from decimal import Decimal

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from .database import engine, get_session
from .models import Admission, Appointment, Bed, ClinicalRecord, Department, Facility, FacilityMembership, InsuranceClaim, Invoice, InvoicePayment, LabResult, LoginSession, Medication, Patient, Prescription, StaffMember, UserAccount, utc_now
from .security import (
    ALLOWED_ORIGINS,
    SESSION_COOKIE,
    DUMMY_PASSWORD_HASH,
    _token_digest,
    clear_login_cookie,
    create_login_session,
    enforce_request_access,
    verify_password,
)
from .schemas import (
    AdmissionCreate, AdmissionRead, AppointmentCreate, AppointmentRead, AppointmentUpdate, BedRead, BedUpdate,
    ClinicalRecordCreate, ClinicalRecordRead, DepartmentCreate, DepartmentRead, DepartmentUpdate, InsuranceClaimCreate, InsuranceClaimRead, InsuranceClaimUpdate,
    InvoiceRead, LabCreate, LabRead, LabStatusUpdate, LoginRequest, MedicationRead,
    PatientCreate, PatientRead, PatientSummaryRead, PaymentCreate, PaymentRead, PrescriptionCreate, PrescriptionRead, StaffRead, StaffShiftUpdate, StockAdjustment,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await engine.dispose()


app = FastAPI(
    title="Northstar Hospital Management System API",
    version="0.2.0",
    lifespan=lifespan,
    dependencies=[Depends(enforce_request_access)],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(ALLOWED_ORIGINS),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)


@app.post("/api/auth/login")
async def login(payload: LoginRequest, response: Response, session: AsyncSession = Depends(get_session)):
    email = payload.email.strip().lower()
    user = await session.scalar(
        select(UserAccount)
        .where(UserAccount.email == email)
        .execution_options(allow_unscoped=True)
    )
    password_valid = verify_password(
        payload.password,
        user.password_hash if user else DUMMY_PASSWORD_HASH,
    )
    if not user or not password_valid:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    memberships = (
        await session.scalars(
            select(FacilityMembership)
            .where(FacilityMembership.user_id == user.id, FacilityMembership.is_active.is_(True))
            .execution_options(allow_unscoped=True)
        )
    ).all()
    if not user.is_active or len(memberships) != 1:
        raise HTTPException(status_code=401, detail="Account is inactive or not assigned to one facility")

    membership = memberships[0]
    facility = await session.scalar(
        select(Facility)
        .where(Facility.id == membership.facility_id)
        .execution_options(allow_unscoped=True)
    )
    if not facility:
        raise HTTPException(status_code=401, detail="Account facility is unavailable")

    await create_login_session(user, membership, session, response)
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": membership.role,
        "facility_name": facility.name,
    }


@app.get("/api/auth/me")
async def current_user(request: Request):
    principal = request.state.principal
    return {
        "id": principal.user_id,
        "email": principal.email,
        "full_name": principal.full_name,
        "role": principal.role,
        "facility_name": principal.facility_name,
    }


@app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, response: Response, session: AsyncSession = Depends(get_session)):
    token = request.cookies.get(SESSION_COOKIE)
    auth_session = await session.scalar(
        select(LoginSession)
        .where(LoginSession.token_hash == _token_digest(token))
        .execution_options(allow_unscoped=True)
    )
    if auth_session and auth_session.revoked_at is None:
        auth_session.revoked_at = utc_now()
        await session.commit()
    clear_login_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@app.get("/health")
async def health():
    return {"status": "ok", "service": "northstar-hms-api"}


@app.get("/api/dashboard")
async def dashboard_summary(session: AsyncSession = Depends(get_session)):
    today = date.today()
    patient_count = await session.scalar(select(func.count()).select_from(Patient)) or 0
    visits_today = await session.scalar(select(func.count()).select_from(Appointment).where(Appointment.scheduled_date == today)) or 0
    available_beds = await session.scalar(select(func.count()).select_from(Bed).where(Bed.status == "available")) or 0
    bed_capacity = await session.scalar(select(func.count()).select_from(Bed)) or 0
    pending_labs = await session.scalar(select(func.count()).select_from(LabResult).where(LabResult.result_status == "pending")) or 0
    low_stock = await session.scalar(select(func.count()).select_from(Medication).where(Medication.quantity <= Medication.reorder_level)) or 0
    return {"patient_count": patient_count, "appointments_today": visits_today, "available_beds": available_beds, "bed_capacity": bed_capacity, "pending_labs": pending_labs, "low_stock_items": low_stock}


@app.get("/api/patients", response_model=list[PatientRead | PatientSummaryRead])
async def list_patients(request: Request, q: str | None = Query(default=None, max_length=100), limit: int = Query(default=50, ge=1, le=200), session: AsyncSession = Depends(get_session)):
    query = select(Patient).order_by(Patient.full_name).limit(limit)
    if q:
        query = query.where(Patient.full_name.ilike(f"%{q}%") | Patient.medical_record_number.ilike(f"%{q}%"))
    patients = (await session.scalars(query)).all()
    if request.state.principal.role in {"laboratory_technician", "pharmacist", "accountant"}:
        return [PatientSummaryRead.model_validate(patient) for patient in patients]
    return patients


@app.post("/api/patients", response_model=PatientRead, status_code=status.HTTP_201_CREATED)
async def create_patient(payload: PatientCreate, session: AsyncSession = Depends(get_session)):
    if payload.department_id and not await session.get(Department, payload.department_id):
        raise HTTPException(status_code=404, detail="Department not found")
    patient = Patient(**payload.model_dump())
    session.add(patient)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(status_code=409, detail="That medical record number is already in use") from exc
    await session.refresh(patient)
    return patient


@app.get("/api/appointments", response_model=list[AppointmentRead])
async def list_appointments(day: date | None = None, session: AsyncSession = Depends(get_session)):
    query = select(Appointment).order_by(Appointment.scheduled_date, Appointment.scheduled_time)
    if day:
        query = query.where(Appointment.scheduled_date == day)
    return (await session.scalars(query)).all()


@app.post("/api/appointments", response_model=AppointmentRead, status_code=status.HTTP_201_CREATED)
async def create_appointment(payload: AppointmentCreate, session: AsyncSession = Depends(get_session)):
    if not await session.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    if payload.department_id and not await session.get(Department, payload.department_id):
        raise HTTPException(status_code=404, detail="Department not found")
    conflict = await session.scalar(select(Appointment.id).where(Appointment.clinician_name == payload.clinician_name, Appointment.scheduled_date == payload.scheduled_date, Appointment.scheduled_time == payload.scheduled_time, Appointment.status.not_in(["cancelled", "completed"])))
    if conflict:
        raise HTTPException(status_code=409, detail="That clinician already has an appointment at this time")
    appointment = Appointment(**payload.model_dump(), status="confirmed")
    session.add(appointment)
    await session.commit()
    await session.refresh(appointment)
    return appointment


@app.patch("/api/appointments/{appointment_id}", response_model=AppointmentRead)
async def update_appointment(appointment_id: str, payload: AppointmentUpdate, session: AsyncSession = Depends(get_session)):
    appointment = await session.get(Appointment, appointment_id)
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
    appointment.status = payload.status
    await session.commit()
    await session.refresh(appointment)
    return appointment


@app.get("/api/departments", response_model=list[DepartmentRead])
async def list_departments(session: AsyncSession = Depends(get_session)):
    return (await session.scalars(select(Department).order_by(Department.name))).all()


@app.post("/api/departments", response_model=DepartmentRead, status_code=status.HTTP_201_CREATED)
async def create_department(payload: DepartmentCreate, session: AsyncSession = Depends(get_session)):
    department = Department(**payload.model_dump())
    session.add(department)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(status_code=409, detail="A department with that name already exists") from exc
    await session.refresh(department)
    return department


@app.patch("/api/departments/{department_id}", response_model=DepartmentRead)
async def update_department(department_id: str, payload: DepartmentUpdate, session: AsyncSession = Depends(get_session)):
    department = await session.get(Department, department_id)
    if not department:
        raise HTTPException(status_code=404, detail="Department not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(department, field, value)
    try:
        await session.commit()
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(status_code=409, detail="A department with that name already exists") from exc
    await session.refresh(department)
    return department


@app.get("/api/staff", response_model=list[StaffRead])
async def list_staff(department_id: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(StaffMember).order_by(StaffMember.full_name)
    if department_id:
        query = query.where(StaffMember.department_id == department_id)
    return (await session.scalars(query)).all()


@app.patch("/api/staff/{staff_id}/shift", response_model=StaffRead)
async def update_staff_shift(staff_id: str, payload: StaffShiftUpdate, session: AsyncSession = Depends(get_session)):
    staff_member = await session.get(StaffMember, staff_id)
    if not staff_member:
        raise HTTPException(status_code=404, detail="Staff member not found")
    staff_member.shift_status = payload.shift_status
    await session.commit()
    await session.refresh(staff_member)
    return staff_member


@app.get("/api/lab-results", response_model=list[LabRead])
async def list_lab_results(result_status: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(LabResult).order_by(LabResult.collected_at.desc())
    if result_status:
        query = query.where(LabResult.result_status == result_status)
    return (await session.scalars(query)).all()


@app.post("/api/lab-results", response_model=LabRead, status_code=status.HTTP_201_CREATED)
async def create_lab_request(payload: LabCreate, session: AsyncSession = Depends(get_session)):
    if not await session.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    result = LabResult(patient_id=payload.patient_id, test_name=payload.test_name, result_status="pending")
    session.add(result)
    await session.commit()
    await session.refresh(result)
    return result


@app.patch("/api/lab-results/{result_id}", response_model=LabRead)
async def update_lab_result(result_id: str, payload: LabStatusUpdate, session: AsyncSession = Depends(get_session)):
    result = await session.get(LabResult, result_id)
    if not result:
        raise HTTPException(status_code=404, detail="Lab result not found")
    result.result_status = payload.result_status
    await session.commit()
    await session.refresh(result)
    return result


@app.get("/api/beds", response_model=list[BedRead])
async def list_beds(department_id: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(Bed).order_by(Bed.label)
    if department_id:
        query = query.where(Bed.department_id == department_id)
    return (await session.scalars(query)).all()


@app.patch("/api/beds/{bed_id}", response_model=BedRead)
async def update_bed(bed_id: str, payload: BedUpdate, session: AsyncSession = Depends(get_session)):
    bed = await session.get(Bed, bed_id)
    if not bed:
        raise HTTPException(status_code=404, detail="Bed not found")
    if payload.patient_id and not await session.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    if payload.status == "occupied" and not payload.patient_id and not bed.patient_id:
        raise HTTPException(status_code=422, detail="Assign a patient before marking this bed occupied")
    was_occupied = bed.status == "occupied"
    will_be_occupied = payload.status == "occupied"
    bed.status = payload.status
    bed.patient_id = payload.patient_id if payload.status == "occupied" else None
    if was_occupied != will_be_occupied:
        department = await session.get(Department, bed.department_id)
        if department:
            department.beds_occupied = max(0, department.beds_occupied + (1 if will_be_occupied else -1))
    await session.commit()
    await session.refresh(bed)
    return bed


@app.get("/api/admissions", response_model=list[AdmissionRead])
async def list_admissions(admission_status: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(Admission).order_by(Admission.admission_date.desc())
    if admission_status:
        query = query.where(Admission.status == admission_status)
    return (await session.scalars(query)).all()


@app.post("/api/admissions", response_model=AdmissionRead, status_code=status.HTTP_201_CREATED)
async def create_admission(payload: AdmissionCreate, session: AsyncSession = Depends(get_session)):
    if not await session.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    bed = await session.get(Bed, payload.bed_id) if payload.bed_id else None
    if payload.bed_id and not bed:
        raise HTTPException(status_code=404, detail="Bed not found")
    if bed and bed.status != "available":
        raise HTTPException(status_code=409, detail="That bed is not available")
    admission = Admission(**payload.model_dump(), status="admitted")
    if bed:
        bed.status = "occupied"
        bed.patient_id = payload.patient_id
        department = await session.get(Department, bed.department_id)
        if department:
            department.beds_occupied += 1
    session.add(admission)
    await session.commit()
    await session.refresh(admission)
    return admission


@app.patch("/api/admissions/{admission_id}/discharge", response_model=AdmissionRead)
async def discharge_admission(admission_id: str, session: AsyncSession = Depends(get_session)):
    admission = await session.get(Admission, admission_id)
    if not admission:
        raise HTTPException(status_code=404, detail="Admission not found")
    if admission.status == "discharged":
        return admission
    admission.status = "discharged"
    admission.discharge_date = date.today()
    if admission.bed_id:
        bed = await session.get(Bed, admission.bed_id)
        if bed and bed.patient_id == admission.patient_id:
            bed.status = "cleaning"
            bed.patient_id = None
            department = await session.get(Department, bed.department_id)
            if department:
                department.beds_occupied = max(0, department.beds_occupied - 1)
    await session.commit()
    await session.refresh(admission)
    return admission


@app.get("/api/clinical-records", response_model=list[ClinicalRecordRead])
async def list_clinical_records(patient_id: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(ClinicalRecord).order_by(ClinicalRecord.created_at.desc())
    if patient_id:
        query = query.where(ClinicalRecord.patient_id == patient_id)
    return (await session.scalars(query)).all()


@app.post("/api/clinical-records", response_model=ClinicalRecordRead, status_code=status.HTTP_201_CREATED)
async def create_clinical_record(payload: ClinicalRecordCreate, session: AsyncSession = Depends(get_session)):
    if not await session.get(Patient, payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient not found")
    record = ClinicalRecord(**payload.model_dump())
    session.add(record)
    await session.commit()
    await session.refresh(record)
    return record


@app.get("/api/pharmacy", response_model=list[MedicationRead])
async def list_medications(q: str | None = Query(default=None, max_length=100), session: AsyncSession = Depends(get_session)):
    query = select(Medication).order_by(Medication.name)
    if q:
        query = query.where(Medication.name.ilike(f"%{q}%") | Medication.category.ilike(f"%{q}%"))
    return (await session.scalars(query)).all()


@app.patch("/api/pharmacy/{medication_id}/stock", response_model=MedicationRead)
async def adjust_stock(medication_id: str, payload: StockAdjustment, session: AsyncSession = Depends(get_session)):
    medication = await session.get(Medication, medication_id)
    if not medication:
        raise HTTPException(status_code=404, detail="Medication not found")
    new_quantity = medication.quantity + payload.change
    if new_quantity < 0:
        raise HTTPException(status_code=422, detail="Stock cannot be reduced below zero")
    medication.quantity = new_quantity
    if payload.supplier_name is not None:
        medication.supplier_name = payload.supplier_name
    if payload.expiry_date is not None:
        medication.expiry_date = payload.expiry_date
    await session.commit()
    await session.refresh(medication)
    return medication


@app.get("/api/prescriptions", response_model=list[PrescriptionRead])
async def list_prescriptions(patient_id: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(Prescription).order_by(Prescription.created_at.desc())
    if patient_id:
        query = query.where(Prescription.patient_id == patient_id)
    return (await session.scalars(query)).all()


@app.post("/api/prescriptions", response_model=PrescriptionRead, status_code=status.HTTP_201_CREATED)
async def create_prescription(payload: PrescriptionCreate, session: AsyncSession = Depends(get_session)):
    patient = await session.get(Patient, payload.patient_id)
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    medication = await session.get(Medication, payload.medication_id)
    if not medication:
        raise HTTPException(status_code=404, detail="Medication not found")
    if medication.quantity < payload.quantity:
        raise HTTPException(status_code=409, detail="Insufficient medication stock")
    medication.quantity -= payload.quantity
    prescription = Prescription(**payload.model_dump(), status="active")
    session.add(prescription)
    await session.commit()
    await session.refresh(prescription)
    return prescription


@app.get("/api/invoices", response_model=list[InvoiceRead])
async def list_invoices(invoice_status: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(Invoice).order_by(Invoice.due_date)
    if invoice_status:
        query = query.where(Invoice.status == invoice_status)
    return (await session.scalars(query)).all()


@app.post("/api/invoices/{invoice_id}/payments", response_model=InvoiceRead)
async def record_payment(invoice_id: str, payload: PaymentCreate, session: AsyncSession = Depends(get_session)):
    invoice = await session.scalar(select(Invoice).where(Invoice.id == invoice_id).with_for_update())
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    payment = Decimal(payload.amount)
    balance = Decimal(invoice.total) - Decimal(invoice.amount_paid)
    if payment > balance:
        raise HTTPException(status_code=422, detail="Payment exceeds the invoice balance")
    invoice.amount_paid = Decimal(invoice.amount_paid) + payment
    invoice.status = "paid" if invoice.amount_paid >= invoice.total else "partially_paid"
    session.add(InvoicePayment(invoice_id=invoice.id, amount=payment, method=payload.method, reference=payload.reference))
    await session.commit()
    await session.refresh(invoice)
    return invoice


@app.get("/api/payments", response_model=list[PaymentRead])
async def list_payments(invoice_id: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(InvoicePayment).order_by(InvoicePayment.created_at.desc())
    if invoice_id:
        query = query.where(InvoicePayment.invoice_id == invoice_id)
    return (await session.scalars(query)).all()


@app.get("/api/insurance-claims", response_model=list[InsuranceClaimRead])
async def list_insurance_claims(claim_status: str | None = None, session: AsyncSession = Depends(get_session)):
    query = select(InsuranceClaim).order_by(InsuranceClaim.created_at.desc())
    if claim_status:
        query = query.where(InsuranceClaim.status == claim_status)
    return (await session.scalars(query)).all()


@app.post("/api/insurance-claims", response_model=InsuranceClaimRead, status_code=status.HTTP_201_CREATED)
async def create_insurance_claim(payload: InsuranceClaimCreate, session: AsyncSession = Depends(get_session)):
    invoice = await session.scalar(select(Invoice).where(Invoice.id == payload.invoice_id).with_for_update())
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")
    remaining = Decimal(invoice.total) - Decimal(invoice.amount_paid)
    reserved = await session.scalar(select(func.coalesce(func.sum(InsuranceClaim.amount), 0)).where(InsuranceClaim.invoice_id == invoice.id, InsuranceClaim.status.in_(["submitted", "approved"]))) or Decimal("0")
    if Decimal(payload.amount) + Decimal(reserved) > remaining:
        raise HTTPException(status_code=422, detail="Claim exceeds the invoice balance")
    claim = InsuranceClaim(**payload.model_dump(), status="submitted")
    session.add(claim)
    await session.commit()
    await session.refresh(claim)
    return claim


@app.patch("/api/insurance-claims/{claim_id}", response_model=InsuranceClaimRead)
async def update_insurance_claim(claim_id: str, payload: InsuranceClaimUpdate, session: AsyncSession = Depends(get_session)):
    claim = await session.scalar(select(InsuranceClaim).where(InsuranceClaim.id == claim_id).with_for_update())
    if not claim:
        raise HTTPException(status_code=404, detail="Insurance claim not found")
    transitions = {"submitted": {"approved", "rejected"}, "approved": {"paid", "rejected"}, "rejected": set(), "paid": set()}
    if payload.status != claim.status and payload.status not in transitions[claim.status]:
        raise HTTPException(status_code=409, detail=f"Claim cannot move from {claim.status} to {payload.status}")
    if payload.status == "paid" and claim.status != "paid":
        invoice = await session.scalar(select(Invoice).where(Invoice.id == claim.invoice_id).with_for_update())
        if not invoice:
            raise HTTPException(status_code=404, detail="Invoice not found")
        amount = Decimal(claim.amount)
        remaining = Decimal(invoice.total) - Decimal(invoice.amount_paid)
        if amount > remaining:
            raise HTTPException(status_code=409, detail="Claim payment exceeds the remaining invoice balance")
        invoice.amount_paid = Decimal(invoice.amount_paid) + amount
        invoice.status = "paid" if invoice.amount_paid >= invoice.total else "partially_paid"
        session.add(InvoicePayment(invoice_id=invoice.id, amount=amount, method="insurance", reference=claim.claim_number or claim.policy_number))
    claim.status = payload.status
    if payload.notes is not None:
        claim.notes = payload.notes
    await session.commit()
    await session.refresh(claim)
    return claim
