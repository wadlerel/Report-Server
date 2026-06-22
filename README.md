# Report Server

A Python-based reporting platform. Users define reports as Python scripts, schedule them, and download the Excel/CSV output.

## Architecture

```
┌─────────────────────────────────────────┐
│  Frontend  │  Next.js (Phase 2)         │
├─────────────────────────────────────────┤
│  API       │  FastAPI  │  LDAP (Phase 3)│
├─────────────────────────────────────────┤
│  Services  │  Celery Worker │ Beat      │
├─────────────────────────────────────────┤
│  Execution │  Python Sandbox (Docker)   │
├─────────────────────────────────────────┤
│  Storage   │  PostgreSQL │ Reports Vol. │
└─────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Docker socket accessible (for sandbox execution)

### 1. Configure environment

```bash
cp .env.example .env
# Edit .env — at minimum change SECRET_KEY
```

### 2. Build the sandbox image

The sandbox image must be built before starting the stack. It is a separate isolated image used to run user report scripts.

```bash
docker build -t report-sandbox:latest ./sandbox
```

### 3. Start the stack

```bash
docker compose up --build
```

This starts:

| Service    | Description                        | Port  |
|------------|------------------------------------|-------|
| `postgres` | PostgreSQL 16                      | 5432  |
| `redis`    | Redis 7 (Celery broker)            | 6379  |
| `backend`  | FastAPI application                | 8000  |
| `worker`   | Celery worker (executes reports)   | -     |
| `beat`     | Celery beat (cron scheduler)       | -     |

### 4. Run database migrations

```bash
docker compose exec backend alembic upgrade head
```

### 5. Verify

```
GET http://localhost:8000/health   → {"status": "ok"}
GET http://localhost:8000/docs     → Swagger UI
```

---

## API Overview

### Auth

| Method | Endpoint         | Description              |
|--------|------------------|--------------------------|
| POST   | `/auth/register` | Register a new user      |
| POST   | `/auth/login`    | Login → returns JWT      |

All other endpoints require `Authorization: Bearer <token>`.

### Reports

| Method | Endpoint                              | Description                      |
|--------|---------------------------------------|----------------------------------|
| GET    | `/reports`                            | List all reports                 |
| POST   | `/reports`                            | Create a new report              |
| GET    | `/reports/{id}`                       | Get report details               |
| PUT    | `/reports/{id}`                       | Update report (code, schedule …) |
| DELETE | `/reports/{id}`                       | Delete report                    |

### Version History

| Method | Endpoint                                    | Description                        |
|--------|---------------------------------------------|------------------------------------|
| GET    | `/reports/{id}/versions`                    | List all versions (newest first)   |
| GET    | `/reports/{id}/versions/{version_number}`   | Get a specific version             |
| POST   | `/reports/{id}/versions`                    | Explicitly snapshot current code   |

### Runs

| Method | Endpoint                  | Description                          |
|--------|---------------------------|--------------------------------------|
| POST   | `/reports/{id}/run`       | Manually trigger a run (async)       |
| GET    | `/reports/{id}/runs`      | List all runs for a report           |
| GET    | `/runs/{run_id}`          | Get run status & output path         |

### Datasources

| Method | Endpoint                                        | Description                                    |
|--------|-------------------------------------------------|------------------------------------------------|
| GET    | `/datasources`                                  | List all datasources                           |
| POST   | `/datasources`                                  | Create a datasource (password encrypted at rest) |
| GET    | `/datasources/{id}`                             | Get datasource details (no password returned)  |
| PUT    | `/datasources/{id}`                             | Update datasource (password optional)          |
| DELETE | `/datasources/{id}`                             | Delete datasource                              |
| POST   | `/datasources/{id}/test`                        | Test live connection                           |
| GET    | `/reports/{id}/datasources`                     | List datasources linked to a report            |
| POST   | `/reports/{id}/datasources`                     | Link a datasource to a report                  |
| DELETE | `/reports/{id}/datasources/{datasource_id}`     | Unlink a datasource from a report              |

---

## Supported Datasource Types

| `db_type`    | Database              | Driver             | Default Port |
|--------------|-----------------------|--------------------|-------------|
| `postgresql` | PostgreSQL            | psycopg2           | 5432        |
| `mysql`      | MySQL / MariaDB       | PyMySQL            | 3306        |
| `mssql`      | Microsoft SQL Server  | pyodbc (ODBC 18)   | 1433        |
| `db2`        | IBM DB2               | ibm-db-sa          | 50000       |

The `port` field is optional — if omitted, the default for the selected `db_type` is used.

### Example: Create a MySQL Datasource

```json
POST /datasources
{
  "name": "Analytics MySQL",
  "db_type": "mysql",
  "host": "mysql.internal",
  "database": "analytics",
  "username": "reporter",
  "password": "secret"
}
```

### Example: Create a DB2 Datasource

```json
POST /datasources
{
  "name": "Mainframe DB2",
  "db_type": "db2",
  "host": "db2.internal",
  "port": 50000,
  "database": "PRODDB",
  "username": "db2user",
  "password": "secret"
}
```

---

## Writing a Report Script

Every report script runs inside an isolated Docker container with the following contract:

### Available libraries

```
pandas, openpyxl, numpy, requests, sqlalchemy, psycopg2
```

### Output convention

The script **must** write its output to `/output/result.xlsx`.

```python
# example_report.py
import pandas as pd

data = {
    "Name": ["Alice", "Bob", "Charlie"],
    "Score": [95, 87, 92],
}

df = pd.DataFrame(data)
df.to_excel("/output/result.xlsx", index=False)
```

If `/output/result.xlsx` does not exist after the script exits with code 0, the run is marked as **failed**.

### Using a Datasource in a Report Script

Link a datasource to a report via `POST /reports/{id}/datasources` with an `env_var_name` (e.g. `DB_MAIN`).
The connection string is then available as an environment variable inside the sandbox:

```python
import os
import pandas as pd
from sqlalchemy import create_engine

engine = create_engine(os.environ["DB_MAIN"])
df = pd.read_sql("SELECT * FROM orders LIMIT 100", engine)
df.to_excel("/output/result.xlsx", index=False)
```

The connection string format injected is:
```
postgresql://username:password@host:port/database
```

### Execution environment

| Constraint     | Value          |
|----------------|----------------|
| Network        | Disabled       |
| Memory limit   | 512 MB         |
| CPU limit      | 0.5 cores      |
| Python version | 3.12           |

---

## Scheduling

Set the `schedule` field of a report to a **cron expression**:

```
"0 8 * * 1"   → every Monday at 08:00 UTC
"0 6 * * *"   → every day at 06:00 UTC
"*/30 * * * *" → every 30 minutes
```

Leave `schedule` as `null` to disable automatic execution.

---

## Database Schema

```
users
  id, email, hashed_password, is_active, created_at

reports
  id, name, description, current_code, schedule,
  is_active, created_by → users.id, created_at, updated_at

report_versions
  id, report_id → reports.id, code, version_number,
  changed_by → users.id, changed_at, comment

report_runs
  id, report_id → reports.id, version_id → report_versions.id,
  triggered_by → users.id (null = scheduler),
  status (pending|running|success|failed),
  started_at, finished_at, output_path, error_message
```

datasources
  id, name, description, host, port, database, username,
  encrypted_password (Fernet), created_by → users.id, created_at, updated_at

report_datasources  (join table)
  report_id → reports.id, datasource_id → datasources.id,
  env_var_name (e.g. "DB_MAIN")

- A version is automatically created on report creation and whenever `current_code` is updated via `PUT /reports/{id}`.
- Versions can also be explicitly created via `POST /reports/{id}/versions` with an optional comment.
- Versions are immutable after creation.
- Every run records which `version_id` was executed, providing a full audit trail.

---

## Environment Variables

| Variable                    | Default          | Description                     |
|-----------------------------|------------------|---------------------------------|
| `POSTGRES_USER`             | `reportuser`     | DB user                         |
| `POSTGRES_PASSWORD`         | `reportpassword` | DB password                     |
| `POSTGRES_DB`               | `reportdb`       | DB name                         |
| `POSTGRES_HOST`             | `postgres`       | DB host                         |
| `POSTGRES_PORT`             | `5432`           | DB port                         |
| `REDIS_URL`                 | `redis://redis:6379/0` | Celery broker          |
| `SECRET_KEY`                | —                | JWT signing key (**change me**) |
| `ALGORITHM`                 | `HS256`          | JWT algorithm                   |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60`           | Token lifetime in minutes       |
| `SANDBOX_IMAGE`             | `report-sandbox:latest` | Docker image for sandbox |
| `REPORTS_BASE_PATH`         | `/reports`       | Container path for output files |
| `ENCRYPTION_KEY`            | —                | Fernet key for datasource passwords (**change me**) — generate with: `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` |

---

## Project Structure

```
report-server/
├── docker-compose.yml
├── .env.example
├── README.md
├── sandbox/               # Isolated execution image
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/              # Next.js (Phase 2)
└── backend/
    ├── Dockerfile
    ├── requirements.txt
    ├── alembic.ini
    ├── alembic/
    │   ├── env.py
    │   └── versions/
    │       └── 0001_initial_schema.py
    └── app/
        ├── main.py
        ├── core/          # config, database, security, deps
        ├── models/        # SQLAlchemy ORM models
        ├── schemas/       # Pydantic request/response schemas
        ├── services/      # Business logic
        │   ├── report_service.py
        │   └── execution_service.py
        ├── api/
        │   └── endpoints/ # auth, reports, runs
        └── worker/
            ├── celery_app.py
            └── tasks.py
```

---

## Roadmap

| Phase | Scope                                                  |
|-------|--------------------------------------------------------|
| 1     | Backend core (this phase) — API, execution, scheduling |
| 2     | Next.js frontend — report editor, run history, diff view |
| 3     | Email delivery after successful runs                   |
| 4     | LDAP authentication + role-based permissions           |
