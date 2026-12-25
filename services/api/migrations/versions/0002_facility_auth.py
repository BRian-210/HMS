"""Add facility ownership, accounts, sessions, and audit events."""
from alembic import op
import sqlalchemy as sa

revision = "0002_facility_auth"
down_revision = "0001_legacy_baseline"
branch_labels = None
depends_on = None

DEFAULT_FACILITY_ID = "00000000-0000-0000-0000-000000000001"

TENANT_TABLES = (
    "departments",
    "patients",
    "staff_members",
    "appointments",
    "lab_results",
    "beds",
    "admissions",
    "clinical_records",
    "medications",
    "prescriptions",
    "invoices",
    "invoice_payments",
    "insurance_claims",
)

TENANT_RELATIONS = (
    ("patients", "department_id", "departments", "fk_patients_facility_department"),
    ("staff_members", "department_id", "departments", "fk_staff_members_facility_department"),
    ("appointments", "patient_id", "patients", "fk_appointments_facility_patient"),
    ("appointments", "department_id", "departments", "fk_appointments_facility_department"),
    ("lab_results", "patient_id", "patients", "fk_lab_results_facility_patient"),
    ("beds", "department_id", "departments", "fk_beds_facility_department"),
    ("beds", "patient_id", "patients", "fk_beds_facility_patient"),
    ("admissions", "patient_id", "patients", "fk_admissions_facility_patient"),
    ("admissions", "bed_id", "beds", "fk_admissions_facility_bed"),
    ("clinical_records", "patient_id", "patients", "fk_clinical_records_facility_patient"),
    ("prescriptions", "patient_id", "patients", "fk_prescriptions_facility_patient"),
    ("prescriptions", "medication_id", "medications", "fk_prescriptions_facility_medication"),
    ("invoices", "patient_id", "patients", "fk_invoices_facility_patient"),
    ("invoice_payments", "invoice_id", "invoices", "fk_invoice_payments_facility_invoice"),
    ("insurance_claims", "invoice_id", "invoices", "fk_insurance_claims_facility_invoice"),
)


def upgrade() -> None:
    op.create_table(
        "facilities",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_facilities_slug", "facilities", ["slug"], unique=True)
    op.execute(
        sa.text(
            "INSERT INTO facilities (id, name, slug, created_at) "
            "VALUES (:id, :name, :slug, CURRENT_TIMESTAMP)"
        ).bindparams(
            id=DEFAULT_FACILITY_ID,
            name="Northstar General Hospital",
            slug="northstar-general",
        )
    )

    op.create_table(
        "user_accounts",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=254), nullable=False),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("password_hash", sa.String(length=512), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_user_accounts_email", "user_accounts", ["email"], unique=True)

    op.create_table(
        "facility_memberships",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("facility_id", sa.String(length=36), nullable=False),
        sa.Column("role", sa.String(length=40), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(["facility_id"], ["facilities.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["user_accounts.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "facility_id"),
    )
    op.create_index("ix_facility_memberships_user_id", "facility_memberships", ["user_id"])
    op.create_index("ix_facility_memberships_facility_id", "facility_memberships", ["facility_id"])

    op.create_table(
        "login_sessions",
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("facility_id", sa.String(length=36), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["facility_id"], ["facilities.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["user_accounts.id"]),
        sa.PrimaryKeyConstraint("token_hash"),
    )
    op.create_index("ix_login_sessions_user_id", "login_sessions", ["user_id"])
    op.create_index("ix_login_sessions_facility_id", "login_sessions", ["facility_id"])
    op.create_index("ix_login_sessions_expires_at", "login_sessions", ["expires_at"])

    for table in TENANT_TABLES:
        op.add_column(
            table,
            sa.Column("facility_id", sa.String(length=36), nullable=True),
        )
        op.execute(
            sa.text(f"UPDATE {table} SET facility_id = :facility_id").bindparams(
                facility_id=DEFAULT_FACILITY_ID
            )
        )
        op.alter_column(table, "facility_id", existing_type=sa.String(length=36), nullable=False)
        op.create_foreign_key(
            f"fk_{table}_facility_id_facilities",
            table,
            "facilities",
            ["facility_id"],
            ["id"],
        )
        op.create_index(f"ix_{table}_facility_id", table, ["facility_id"])

    for table in TENANT_TABLES:
        op.create_unique_constraint(
            f"uq_{table}_facility_id",
            table,
            ["facility_id", "id"],
        )
    for table, local_column, referred_table, name in TENANT_RELATIONS:
        op.create_foreign_key(
            name,
            table,
            referred_table,
            ["facility_id", local_column],
            ["facility_id", "id"],
        )

    op.drop_index("ix_departments_name", table_name="departments")
    op.create_index("ix_departments_name", "departments", ["name"], unique=False)
    op.create_unique_constraint(
        "uq_departments_facility_name", "departments", ["facility_id", "name"]
    )

    op.drop_index("ix_patients_medical_record_number", table_name="patients")
    op.create_index(
        "ix_patients_medical_record_number",
        "patients",
        ["medical_record_number"],
        unique=False,
    )
    op.create_unique_constraint(
        "uq_patients_facility_mrn",
        "patients",
        ["facility_id", "medical_record_number"],
    )

    op.drop_constraint("staff_members_email_key", "staff_members", type_="unique")
    op.create_unique_constraint(
        "uq_staff_members_facility_email", "staff_members", ["facility_id", "email"]
    )

    op.drop_constraint("beds_label_key", "beds", type_="unique")
    op.create_unique_constraint("uq_beds_facility_label", "beds", ["facility_id", "label"])

    op.drop_index("ix_invoices_invoice_number", table_name="invoices")
    op.create_index(
        "ix_invoices_invoice_number", "invoices", ["invoice_number"], unique=False
    )
    op.create_unique_constraint(
        "uq_invoices_facility_number",
        "invoices",
        ["facility_id", "invoice_number"],
    )

    op.create_table(
        "audit_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("facility_id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("action", sa.String(length=200), nullable=False),
        sa.Column("resource", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["facility_id"], ["facilities.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["user_accounts.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_audit_events_facility_id", "audit_events", ["facility_id"])
    op.create_index("ix_audit_events_user_id", "audit_events", ["user_id"])
    op.create_index("ix_audit_events_created_at", "audit_events", ["created_at"])


def downgrade() -> None:
    op.drop_index("ix_audit_events_created_at", table_name="audit_events")
    op.drop_index("ix_audit_events_user_id", table_name="audit_events")
    op.drop_index("ix_audit_events_facility_id", table_name="audit_events")
    op.drop_table("audit_events")

    op.drop_constraint("uq_invoices_facility_number", "invoices", type_="unique")
    op.drop_index("ix_invoices_invoice_number", table_name="invoices")
    op.create_index(
        "ix_invoices_invoice_number", "invoices", ["invoice_number"], unique=True
    )

    op.drop_constraint("uq_beds_facility_label", "beds", type_="unique")
    op.create_unique_constraint("beds_label_key", "beds", ["label"])

    op.drop_constraint("uq_staff_members_facility_email", "staff_members", type_="unique")
    op.create_unique_constraint("staff_members_email_key", "staff_members", ["email"])

    op.drop_constraint("uq_patients_facility_mrn", "patients", type_="unique")
    op.drop_index("ix_patients_medical_record_number", table_name="patients")
    op.create_index(
        "ix_patients_medical_record_number",
        "patients",
        ["medical_record_number"],
        unique=True,
    )

    op.drop_constraint(
        "uq_departments_facility_name", "departments", type_="unique"
    )
    op.drop_index("ix_departments_name", table_name="departments")
    op.create_index("ix_departments_name", "departments", ["name"], unique=True)

    for table in reversed(TENANT_TABLES):
        for child_table, _local_column, referred_table, name in reversed(TENANT_RELATIONS):
            if child_table == table:
                op.drop_constraint(name, child_table, type_="foreignkey")
        for constraint_table in (table,):
            op.drop_constraint(
                f"uq_{constraint_table}_facility_id",
                constraint_table,
                type_="unique",
            )
        op.drop_index(f"ix_{table}_facility_id", table_name=table)
        op.drop_constraint(f"fk_{table}_facility_id_facilities", table, type_="foreignkey")
        op.drop_column(table, "facility_id")

    op.drop_index("ix_login_sessions_expires_at", table_name="login_sessions")
    op.drop_index("ix_login_sessions_facility_id", table_name="login_sessions")
    op.drop_index("ix_login_sessions_user_id", table_name="login_sessions")
    op.drop_table("login_sessions")

    op.drop_index("ix_facility_memberships_facility_id", table_name="facility_memberships")
    op.drop_index("ix_facility_memberships_user_id", table_name="facility_memberships")
    op.drop_table("facility_memberships")

    op.drop_index("ix_user_accounts_email", table_name="user_accounts")
    op.drop_table("user_accounts")
    op.drop_index("ix_facilities_slug", table_name="facilities")
    op.drop_table("facilities")
