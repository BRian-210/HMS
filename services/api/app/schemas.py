from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class ReadModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PatientCreate(BaseModel):
    medical_record_number: str = Field(min_length=3, max_length=32)
    full_name: str = Field(min_length=2, max_length=160)
    date_of_birth: date | None = None
    phone: str = ""
    email: str = ""
    emergency_contact_name: str = Field(default="", max_length=160)
    emergency_contact_phone: str = Field(default="", max_length=40)
    department_id: str | None = None


class PatientRead(PatientCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str


class PatientSummaryRead(ReadModel):
    id: str
    medical_record_number: str
    full_name: str
    department_id: str | None


class AppointmentCreate(BaseModel):
    patient_id: str
    department_id: str | None = None
    clinician_name: str = ""
    scheduled_date: date
    scheduled_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    visit_type: str = "Consultation"
    notes: str = ""


class AppointmentRead(AppointmentCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str
    status: str


class AppointmentUpdate(BaseModel):
    status: str = Field(pattern=r"^(confirmed|checked_in|in_progress|completed|cancelled)$")


class DepartmentRead(ReadModel):
    id: str
    name: str
    lead_name: str
    staff_count: int
    bed_capacity: int
    beds_occupied: int


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    lead_name: str = Field(default="", max_length=160)
    bed_capacity: int = Field(default=0, ge=0, le=100000)


class DepartmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    lead_name: str | None = Field(default=None, max_length=160)
    bed_capacity: int | None = Field(default=None, ge=0, le=100000)


class StaffRead(ReadModel):
    id: str
    full_name: str
    role: str
    department_id: str | None
    email: str
    shift_status: str


class StaffShiftUpdate(BaseModel):
    shift_status: str = Field(pattern=r"^(on_shift|on_break|off_shift)$")


class LabRead(ReadModel):
    id: str
    patient_id: str
    test_name: str
    result_status: str
    collected_at: datetime
    result_summary: str


class LabCreate(BaseModel):
    patient_id: str
    test_name: str = Field(min_length=2, max_length=160)


class LabStatusUpdate(BaseModel):
    result_status: str = Field(pattern=r"^(pending|ready|reviewed)$")


class BedRead(ReadModel):
    id: str
    label: str
    room: str
    department_id: str
    status: str
    patient_id: str | None


class BedUpdate(BaseModel):
    status: str = Field(pattern=r"^(available|occupied|cleaning)$")
    patient_id: str | None = None


class AdmissionCreate(BaseModel):
    patient_id: str
    bed_id: str | None = None
    admission_date: date = Field(default_factory=date.today)
    reason: str = Field(default="", max_length=240)


class AdmissionRead(ReadModel):
    id: str
    patient_id: str
    bed_id: str | None
    admission_date: date
    discharge_date: date | None
    reason: str
    status: str


class ClinicalRecordCreate(BaseModel):
    patient_id: str
    clinician_name: str = Field(default="", max_length=160)
    diagnosis: str = Field(default="", max_length=240)
    clinical_notes: str = ""
    allergies: str = ""
    blood_pressure: str = Field(default="", max_length=24)
    temperature_c: str = Field(default="", max_length=12)
    heart_rate: str = Field(default="", max_length=12)
    weight_kg: str = Field(default="", max_length=12)
    treatment_plan: str = ""


class ClinicalRecordRead(ReadModel):
    id: str
    patient_id: str
    clinician_name: str
    diagnosis: str
    clinical_notes: str
    allergies: str
    blood_pressure: str
    temperature_c: str
    heart_rate: str
    weight_kg: str
    treatment_plan: str
    created_at: datetime


class MedicationRead(ReadModel):
    id: str
    name: str
    strength: str
    category: str
    quantity: int
    reorder_level: int
    unit_price: float
    location: str
    supplier_name: str
    expiry_date: date | None


class StockAdjustment(BaseModel):
    change: int = Field(ne=0, ge=-100000, le=100000)
    supplier_name: str | None = Field(default=None, max_length=160)
    expiry_date: date | None = None


class PrescriptionRead(ReadModel):
    id: str
    patient_id: str
    medication_id: str
    prescribed_by: str
    dosage: str
    quantity: int
    status: str
    created_at: datetime


class PrescriptionCreate(BaseModel):
    patient_id: str
    medication_id: str
    prescribed_by: str = Field(min_length=2, max_length=160)
    dosage: str = Field(min_length=2, max_length=160)
    quantity: int = Field(gt=0, le=1000)


class InvoiceRead(ReadModel):
    id: str
    invoice_number: str
    patient_id: str
    description: str
    total: float
    amount_paid: float
    status: str
    due_date: date | None


class PaymentCreate(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    method: str = Field(default="cash", pattern=r"^(cash|card|mpesa|insurance)$")
    reference: str = Field(default="", max_length=120)


class PaymentRead(ReadModel):
    id: str
    invoice_id: str
    amount: float
    method: str
    reference: str
    created_at: datetime


class InsuranceClaimCreate(BaseModel):
    invoice_id: str
    insurer: str = Field(min_length=2, max_length=160)
    policy_number: str = Field(default="", max_length=100)
    claim_number: str = Field(default="", max_length=100)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    notes: str = ""


class InsuranceClaimUpdate(BaseModel):
    status: str = Field(pattern=r"^(submitted|approved|rejected|paid)$")
    notes: str | None = None


class InsuranceClaimRead(ReadModel):
    id: str
    invoice_id: str
    insurer: str
    policy_number: str
    claim_number: str
    amount: float
    status: str
    notes: str
    created_at: datetime
