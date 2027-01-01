# Development setup

## PostgreSQL

Install Python 3.11, Git and Docker Compose. From the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
# Replace both password placeholders with the same URL-safe random password.
docker compose up -d db
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs. In a second terminal, from backend, start the worker:

```powershell
..\.venv\Scripts\python -m app.worker
```

Use --once to process at most one job. The API and worker must share DATABASE_URL and DATASET_STORAGE. Back up PostgreSQL and storage together before upgrading. Revision 002 does not support downgrade.

## Local SQLite development

If PostgreSQL is unavailable, set DATABASE_URL to an absolute SQLite URL in the process environment before running both migration and server commands. Use the same value for the worker. This mode is for single-machine development and does not provide PostgreSQL row-locking guarantees.

```powershell
$root = (Get-Location).Path
$env:DATABASE_URL = "sqlite:///$($root.Replace('\','/'))/storage/liquidity-dev.sqlite3"
New-Item -ItemType Directory -Force storage | Out-Null
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
```

## Checks

From backend with the virtual environment installed:

```powershell
..\.venv\Scripts\python -m ruff check .
..\.venv\Scripts\python -m ruff format --check .
..\.venv\Scripts\python -m mypy app
..\.venv\Scripts\python -m pytest -q
..\.venv\Scripts\python -m alembic check
```

Tests use disposable SQLite storage. CI also checks PostgreSQL migrations. Do not commit .env, datasets, database files or secrets.
