# Northstar Hospital Management System

Northstar is one integrated hospital management system with a responsive web interface and a shared API/database. It brings patient records, appointments, clinical encounters, inpatient admissions, departments, staff, pharmacy, laboratory results, bed capacity, and billing into one operations workspace.

## Run the system

The simplest local run is Docker Compose:

```powershell
docker compose up --build
```

- Web system: `http://localhost:8080`
- API: `http://localhost:8000`
- Interactive API documentation: `http://localhost:8000/docs`

The API initializes PostgreSQL tables and starts with an empty database. Copy `.env.example` to `.env` to change local service settings.

To run only the web interface during development:

```powershell
cd web
npm install
npm run dev
```

The web interface connects to the API through `VITE_API_URL=http://localhost:8000` when running Vite.

The shared API supports patient registration and contact details, appointment scheduling and status changes, clinical encounter records, inpatient admission and discharge, pharmacy restock with supplier/expiry metadata, prescriptions, lab test requests and result review, bed assignment, invoice payments, and insurer claim tracking. The interface reads the module records from the same database when the API is available. M-Pesa payments can be recorded with a transaction reference; live STK push/webhook processing is not configured.

The web header includes a role preview selector for the nine workspace perspectives: system and hospital administration, reception, doctor, nurse, laboratory, pharmacy, accounting, and patient. This is for reviewing workspace navigation; it does not sign users in or enforce permissions.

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
- Role-specific workspaces and patient portal preview

## Architecture

```text
web/                         React + TypeScript system interface
services/api/                FastAPI + SQLAlchemy service
  app/models.py              Shared hospital data model
  app/main.py                REST endpoints and database initialization
docker-compose.yml           PostgreSQL, Redis, API, worker, and web interface
```

## Before handling real patient information

The role selector changes the dashboard and visible navigation but is not authentication or server-enforced role-based access control. The system also does not include audit trails, encryption/key management, full database migrations, a real M-Pesa or insurance integration, or jurisdiction-specific compliance controls. Its API routes are a development foundation, not a production deployment.
