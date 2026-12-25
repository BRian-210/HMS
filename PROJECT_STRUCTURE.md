# Project structure

```text
northstar-hospital-management-system/
├── README.md
├── PROJECT_STRUCTURE.md
├── .env.example
├── docker-compose.yml
├── web/                              # Responsive authenticated hospital interface
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── App.tsx                   # Authenticated workspaces and workflows
│       ├── main.tsx                  # React application entry point
│       ├── styles.css                # Shared responsive design system
│       └── vite-env.d.ts
└── services/
    └── api/                           # Shared hospital API and data service
        ├── Dockerfile
        ├── requirements.txt
        ├── alembic.ini
        ├── migrations/                # Versioned schema and tenant migrations
        └── app/
            ├── __init__.py
            ├── main.py                # REST endpoints and authentication routes
            ├── database.py            # PostgreSQL pool and facility-scoped sessions
            ├── security.py            # Session auth, role checks, access audit
            ├── manage_users.py        # Interactive account provisioning
            ├── models.py              # Facility-owned hospital data model
            ├── schemas.py              # API request and response models
            └── worker.py              # Celery tasks via Redis
```

## System boundaries

- `web/` is the user interface for authenticated hospital staff.
- `services/api/` is the source of truth for facility-owned patient, appointment, clinical, admission, staff, pharmacy, laboratory, bed, prescription, and billing data.
- Alembic migrations run in a dedicated Compose service before the API starts.
- Hospital records use a shared PostgreSQL database with `facility_id` scoping and composite facility foreign keys. Account, membership, and session records are separate from tenant-owned data.
- The UI reads the signed-in user's facility and role from the API. Server-side role enforcement is authoritative; frontend navigation only reflects those permissions.

The current API keeps its route handlers in `app/main.py`. As the system grows, those handlers can be split into domain modules while keeping the same database and web interface.
