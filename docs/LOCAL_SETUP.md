# Local setup

## PostgreSQL with Compose

Install Python 3.11 and Docker Compose. From the repository root in PowerShell

```powershell
Copy-Item .env.example .env
# Replace both password placeholders with the same URL-safe random password.
docker compose up -d db
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m alembic check
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Start the worker in a second terminal from backend

```powershell
..\.venv\Scripts\python -m app.worker
```

Open http://127.0.0.1:8000/docs. Readiness is at /api/health/ready. Both processes must share the same database URL and dataset storage path.

## Portable PostgreSQL used for verification

The Windows workspace has a portable PostgreSQL 16.16 cluster in `storage/pg16-data`, bound to 127.0.0.1:55432. The local development database is `liquidity_dev`. Its connection URL is in the ignored `storage/pg16-dev.env` file. Keep this file private.

From the repository root, start the cluster if it is stopped

```powershell
$bin = (Resolve-Path storage/pg16-portable/package/native/bin).Path
$data = (Resolve-Path storage/pg16-data).Path
& "$bin/pg_ctl.exe" -D $data -l (Join-Path (Resolve-Path storage).Path 'pg16-server.log') -o "-h 127.0.0.1 -p 55432" -w start
$env:DATABASE_URL = (Get-Content -Raw storage/pg16-dev.env).Trim()
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Set the same DATABASE_URL in the worker terminal before starting it. Do not start a second server on port 8000 if the existing API is running. Stop the portable cluster with `& "$bin/pg_ctl.exe" -D $data -w stop` after stopping the API and worker. The portable distribution was unpacked from `@embedded-postgres/windows-x64@16.16.0-beta.19`; it is a local convenience. Compose remains the portable team setup.

## Environment

- DATABASE_URL is the SQLAlchemy URL. An environment value overrides the root .env file.
- DB_PASSWORD is used by Compose.
- DATASET_STORAGE optionally selects the private file directory. The default is storage/datasets.
- ALPHAVANTAGE_ENABLED, ALPHAVANTAGE_LICENSE_CONFIRMED and ALPHAVANTAGE_API_KEY control the optional provider. See [provider guidance](MARKET_DATA_PROVIDERS.md).

SQLite is available for single-machine development by setting an absolute SQLite URL. It does not provide PostgreSQL locking guarantees. Back up both the database and dataset files before migration. Revision 002 cannot be safely downgraded.

## Verification

From backend

```powershell
..\.venv\Scripts\python -m ruff check .
..\.venv\Scripts\python -m ruff format --check .
..\.venv\Scripts\python -m mypy app
..\.venv\Scripts\python -m pytest -q
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m alembic check
```

For PostgreSQL integration tests, set TEST_POSTGRES_URL to a migrated, disposable database. These tests create persistent private records and must never run against a shared or production database. Set DATABASE_URL independently for migrations. Tests without TEST_POSTGRES_URL skip the PostgreSQL-only cases. On Windows, use a new unique `--basetemp` directory under storage if pytest cannot access the system temporary directory.
