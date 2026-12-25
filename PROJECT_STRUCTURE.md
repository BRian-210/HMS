# Project structure

```text
northstar-hospital-management-system/
├── README.md
├── PROJECT_STRUCTURE.md
├── .env.example
├── docker-compose.yml
├── web/                              # One responsive hospital system interface
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
        │       ├── App.tsx                   # Role workspaces and hospital workflow screens
│       ├── main.tsx                  # React application entry point
│       ├── styles.css                # Shared responsive design system
│       └── vite-env.d.ts
└── services/
    └── api/                          # Shared hospital API and data service
        ├── Dockerfile
        ├── requirements.txt
        └── app/
            ├── __init__.py
            ├── main.py               # FastAPI routes and local demo-data setup
            ├── database.py           # PostgreSQL engine and sessions
            ├── models.py             # SQLAlchemy hospital data entities
            ├── schemas.py            # API request and response models
            └── worker.py             # Celery tasks via Redis
```

## System boundaries

- `web/` is the single user interface for administration and hospital operations.
- `services/api/` is the shared source of truth for patient, appointment, clinical record, admission, staff, department, pharmacy, lab, bed, prescription, and invoice records.
- `docker-compose.yml` runs the web interface, API, PostgreSQL, Redis, and background worker together.

The current API keeps its route handlers in `app/main.py`. As the system grows, those handlers can be split into `app/api/routes/` modules by domain while keeping the same shared database and web interface.
