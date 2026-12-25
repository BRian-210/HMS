from datetime import date, datetime, timezone
from uuid import uuid4

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class TenantOwned:
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id"), index=True)


def new_id() -> str:
    return str(uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Facility(Base):
    __tablename__ = "facilities"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(160))
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class UserAccount(Base):
    __tablename__ = "user_accounts"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(160))
    password_hash: Mapped[str] = mapped_column(String(512))
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class FacilityMembership(Base):
    __tablename__ = "facility_memberships"
    __table_args__ = (UniqueConstraint("user_id", "facility_id"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("user_accounts.id"), index=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id"), index=True)
    role: Mapped[str] = mapped_column(String(40))
    is_active: Mapped[bool] = mapped_column(default=True)


class LoginSession(Base):
    __tablename__ = "login_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("user_accounts.id"), index=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Department(TenantOwned, Base):
    __tablename__ = "departments"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_departments_facility_id"),
        UniqueConstraint("facility_id", "name", name="uq_departments_facility_name"),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(100), index=True)
    lead_name: Mapped[str] = mapped_column(String(160), default="")
    staff_count: Mapped[int] = mapped_column(Integer, default=0)
    bed_capacity: Mapped[int] = mapped_column(Integer, default=0)
    beds_occupied: Mapped[int] = mapped_column(Integer, default=0)


class Patient(TenantOwned, Base):
    __tablename__ = "patients"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_patients_facility_id"),
        UniqueConstraint("facility_id", "medical_record_number", name="uq_patients_facility_mrn"),
        ForeignKeyConstraint(
            ["facility_id", "department_id"],
            ["departments.facility_id", "departments.id"],
            name="fk_patients_facility_department",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    medical_record_number: Mapped[str] = mapped_column(String(32), index=True)
    full_name: Mapped[str] = mapped_column(String(160), index=True)
    date_of_birth: Mapped[date | None] = mapped_column(Date, nullable=True)
    phone: Mapped[str] = mapped_column(String(40), default="")
    email: Mapped[str] = mapped_column(String(254), default="")
    emergency_contact_name: Mapped[str] = mapped_column(String(160), default="")
    emergency_contact_phone: Mapped[str] = mapped_column(String(40), default="")
    department_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class StaffMember(TenantOwned, Base):
    __tablename__ = "staff_members"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_staff_members_facility_id"),
        UniqueConstraint("facility_id", "email", name="uq_staff_members_facility_email"),
        ForeignKeyConstraint(
            ["facility_id", "department_id"],
            ["departments.facility_id", "departments.id"],
            name="fk_staff_members_facility_department",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    full_name: Mapped[str] = mapped_column(String(160), index=True)
    role: Mapped[str] = mapped_column(String(100))
    department_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    email: Mapped[str] = mapped_column(String(254))
    shift_status: Mapped[str] = mapped_column(String(32), default="off_shift")


class Appointment(TenantOwned, Base):
    __tablename__ = "appointments"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_appointments_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_appointments_facility_patient",
        ),
        ForeignKeyConstraint(
            ["facility_id", "department_id"],
            ["departments.facility_id", "departments.id"],
            name="fk_appointments_facility_department",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    department_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    clinician_name: Mapped[str] = mapped_column(String(160), default="")
    scheduled_date: Mapped[date] = mapped_column(Date, index=True)
    scheduled_time: Mapped[str] = mapped_column(String(5))
    visit_type: Mapped[str] = mapped_column(String(100), default="Consultation")
    status: Mapped[str] = mapped_column(String(32), default="confirmed")
    notes: Mapped[str] = mapped_column(Text, default="")


class LabResult(TenantOwned, Base):
    __tablename__ = "lab_results"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_lab_results_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_lab_results_facility_patient",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    test_name: Mapped[str] = mapped_column(String(160))
    result_status: Mapped[str] = mapped_column(String(32), default="pending")
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    result_summary: Mapped[str] = mapped_column(Text, default="")


class Bed(TenantOwned, Base):
    __tablename__ = "beds"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_beds_facility_id"),
        UniqueConstraint("facility_id", "label", name="uq_beds_facility_label"),
        ForeignKeyConstraint(
            ["facility_id", "department_id"],
            ["departments.facility_id", "departments.id"],
            name="fk_beds_facility_department",
        ),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_beds_facility_patient",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    label: Mapped[str] = mapped_column(String(40))
    room: Mapped[str] = mapped_column(String(40))
    department_id: Mapped[str] = mapped_column(String(36), index=True)
    status: Mapped[str] = mapped_column(String(24), default="available")
    patient_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class Admission(TenantOwned, Base):
    __tablename__ = "admissions"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_admissions_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_admissions_facility_patient",
        ),
        ForeignKeyConstraint(
            ["facility_id", "bed_id"],
            ["beds.facility_id", "beds.id"],
            name="fk_admissions_facility_bed",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    bed_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    admission_date: Mapped[date] = mapped_column(Date, default=date.today)
    discharge_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    reason: Mapped[str] = mapped_column(String(240), default="")
    status: Mapped[str] = mapped_column(String(24), default="admitted")


class ClinicalRecord(TenantOwned, Base):
    __tablename__ = "clinical_records"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_clinical_records_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_clinical_records_facility_patient",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    clinician_name: Mapped[str] = mapped_column(String(160), default="")
    diagnosis: Mapped[str] = mapped_column(String(240), default="")
    clinical_notes: Mapped[str] = mapped_column(Text, default="")
    allergies: Mapped[str] = mapped_column(Text, default="")
    blood_pressure: Mapped[str] = mapped_column(String(24), default="")
    temperature_c: Mapped[str] = mapped_column(String(12), default="")
    heart_rate: Mapped[str] = mapped_column(String(12), default="")
    weight_kg: Mapped[str] = mapped_column(String(12), default="")
    treatment_plan: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Medication(TenantOwned, Base):
    __tablename__ = "medications"
    __table_args__ = (UniqueConstraint("facility_id", "id", name="uq_medications_facility_id"),)
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(160), index=True)
    strength: Mapped[str] = mapped_column(String(60), default="")
    category: Mapped[str] = mapped_column(String(100), default="")
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    reorder_level: Mapped[int] = mapped_column(Integer, default=20)
    unit_price: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    location: Mapped[str] = mapped_column(String(100), default="Central pharmacy")
    supplier_name: Mapped[str] = mapped_column(String(160), default="")
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)


class Prescription(TenantOwned, Base):
    __tablename__ = "prescriptions"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_prescriptions_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_prescriptions_facility_patient",
        ),
        ForeignKeyConstraint(
            ["facility_id", "medication_id"],
            ["medications.facility_id", "medications.id"],
            name="fk_prescriptions_facility_medication",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    medication_id: Mapped[str] = mapped_column(String(36))
    prescribed_by: Mapped[str] = mapped_column(String(160), default="")
    dosage: Mapped[str] = mapped_column(String(160), default="")
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(32), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class Invoice(TenantOwned, Base):
    __tablename__ = "invoices"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_invoices_facility_id"),
        UniqueConstraint("facility_id", "invoice_number", name="uq_invoices_facility_number"),
        ForeignKeyConstraint(
            ["facility_id", "patient_id"],
            ["patients.facility_id", "patients.id"],
            name="fk_invoices_facility_patient",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_number: Mapped[str] = mapped_column(String(32), index=True)
    patient_id: Mapped[str] = mapped_column(String(36), index=True)
    description: Mapped[str] = mapped_column(String(200))
    total: Mapped[float] = mapped_column(Numeric(10, 2))
    amount_paid: Mapped[float] = mapped_column(Numeric(10, 2), default=0)
    status: Mapped[str] = mapped_column(String(32), default="unpaid")
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)


class InvoicePayment(TenantOwned, Base):
    __tablename__ = "invoice_payments"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_invoice_payments_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "invoice_id"],
            ["invoices.facility_id", "invoices.id"],
            name="fk_invoice_payments_facility_invoice",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_id: Mapped[str] = mapped_column(String(36), index=True)
    amount: Mapped[float] = mapped_column(Numeric(10, 2))
    method: Mapped[str] = mapped_column(String(24), default="cash")
    reference: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class InsuranceClaim(TenantOwned, Base):
    __tablename__ = "insurance_claims"
    __table_args__ = (
        UniqueConstraint("facility_id", "id", name="uq_insurance_claims_facility_id"),
        ForeignKeyConstraint(
            ["facility_id", "invoice_id"],
            ["invoices.facility_id", "invoices.id"],
            name="fk_insurance_claims_facility_invoice",
        ),
    )
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    invoice_id: Mapped[str] = mapped_column(String(36), index=True)
    insurer: Mapped[str] = mapped_column(String(160))
    policy_number: Mapped[str] = mapped_column(String(100), default="")
    claim_number: Mapped[str] = mapped_column(String(100), default="")
    amount: Mapped[float] = mapped_column(Numeric(10, 2))
    status: Mapped[str] = mapped_column(String(24), default="submitted")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AuditEvent(TenantOwned, Base):
    __tablename__ = "audit_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_id)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("user_accounts.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(200))
    resource: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, index=True)
