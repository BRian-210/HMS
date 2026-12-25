# Northstar Hospital Management System

Northstar is one integrated hospital management system with a responsive web interface and a shared API/database. It brings patient records, appointments, clinical encounters, inpatient admissions, departments, staff, pharmacy, laboratory results, bed capacity, and billing into one operations workspace.

## Run the system

Create a local environment file and replace the example database password before starting the services. The same password must be used in `POSTGRES_PASSWORD` and in `DATABASE_URL`.

```powershell
cp .env.example .env
docker compose up --build
```

- Web system: `http://localhost:8080`
- API: `http://localhost:8000`
- Interactive API documentation: `http://localhost:8000/docs` (the routes require a signed-in session)

Compose runs Alembic migrations in a separate one-shot service before starting the API. The API no longer creates or alters tables at startup.

After the services are running, provision the first account (and later accounts) interactively. Passwords are entered through a hidden prompt and are never seeded from environment defaults:

```powershell
docker compose exec api python -m app.manage_users
```

The CLI asks for an email, full name, one of the supported roles, and a password of at least 12 characters. Public account registration is disabled.

### Existing databases

Back up the database before migrating. For an existing database created by the original prototype, first mark its schema as the legacy baseline, then let Compose apply the additive facility/auth migration:

```powershell
docker compose run --rm migrate alembic stamp 0001_legacy_baseline
docker compose up --build
```

The migration preserves existing hospital records and assigns them all to the initial `Northstar General Hospital` facility. This assumes the existing database belongs to one hospital. If it contains more than one facility’s records, do not run this migration until the records have been reviewed and partitioned.

Set `COOKIE_SECURE=true` and configure `ALLOWED_ORIGINS` for the real HTTPS web origins in any deployed environment. The local example disables Secure cookies only because the local Compose URLs use HTTP. Do not use the example password in production.

To run only the web interface during development:

```powershell
cd web
npm install
npm run dev
```

The web interface connects to the API through `VITE_API_URL=http://localhost:8000` when running Vite.

The shared API supports patient registration and contact details, appointment scheduling and status changes, clinical encounter records, inpatient admission and discharge, pharmacy restock with supplier/expiry metadata, prescriptions, lab test requests and result review, bed assignment, invoice payments, and insurer claim tracking. The interface reads the module records from the same database when the API is available. M-Pesa payments can be recorded with a transaction reference; live STK push/webhook processing is not configured.

The web app uses an authenticated account session; role and facility are read from the API and cannot be changed in the browser. The backend checks role permissions on every API route, applies a facility filter to ORM reads/writes, and adds composite facility foreign keys to prevent cross-facility relationships. User sessions are stored as hashes, use HttpOnly/SameSite cookies, expire after 12 hours, and can be revoked by signing out. Access to protected API routes is recorded in the facility audit table.

## System modules

- Patient directory and registration with contact and emergency contact details
- Appointment scheduling and status tracking
- Clinical records for diagnoses, notes, allergies, vital signs, and treatment plans
- Inpatient admissions, ward bed assignment, and discharge
- Department and staff directory
- Pharmacy stock levels and prescriptions
- Supplier details and medication expiry tracking
- Laboratory test requests and result review
- Bed occupancy and assignments
- Patient billing, payment references, and insurance claim status
- Hospital-wide operational dashboard
- Role-specific workspaces based on the authenticated facility membership

## Architecture

```text
web/                         React + TypeScript system interface
services/api/                FastAPI + SQLAlchemy service
  app/models.py              Shared hospital data model
  app/main.py                REST endpoints and database initialization
docker-compose.yml           PostgreSQL, Redis, API, worker, and web interface
```

## Before handling real patient information

This is an initial security foundation, not a production-ready healthcare platform. Account invitation and recovery workflows, MFA/SSO, distributed login throttling, a patient-to-account relationship and patient portal, database encryption/key management, immutable external audit retention, monitoring/alerting, and jurisdiction-specific compliance controls still need to be designed and deployed. The API has not been load-tested for 10,000 concurrent users. Run migrations as a release step, use TLS, limit database privileges, configure backups and recovery, and complete a security/compliance review before handling real patient information.
