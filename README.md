# Liquidity

Local-first forex strategy research and backtesting workspace.

Liquidity imports historical OHLC candles, validates data, saves strategy specifications and runs reproducible EMA crossover simulations through a browser interface and REST API.

## Current scope

- PostgreSQL persistence with SQLAlchemy and Alembic migrations
- CSV import with timestamp and OHLC validation
- Long-only EMA crossover strategies and next-open execution
- Stored backtest results, equity series and drawdown
- Responsive interface served by FastAPI
- Automated domain tests and GitHub Actions checks

This is a development starter for a single trusted local user. Authentication, AI strategy generation, live feeds, realistic spread and currency conversion are not implemented. Do not expose it publicly or use results as investment advice.

## Prerequisites

- Python 3.11 or newer
- Docker with Docker Compose
- Git

## Local setup

Clone the repository and enter its directory.

```powershell
git clone https://github.com/pratham9766/Liquidity.git
Set-Location Liquidity
Copy-Item .env.example .env
```

Edit .env and replace both password occurrences with the same long, URL-safe random password. Keep this file private.

```powershell
docker compose up -d db
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000. API documentation is available at http://127.0.0.1:8000/docs.

## First backtest

1. Import a UTF-8 CSV under Market data. Use columns `timestamp,open,high,low,close` with timezone-aware ISO timestamps in ascending order.
2. Create a strategy with a fast EMA period smaller than the slow period.
3. Open Backtests, choose the dataset and strategy, and enter capital and fees.
4. Review the stored return, equity and drawdown summary.

## Architecture

| Location | Purpose |
| --- | --- |
| backend/app/domain.py | Validation and deterministic simulation |
| backend/app/main.py | HTTP routes |
| backend/app/models.py | Relational models |
| backend/migrations | Database schema history |
| backend/frontend | Browser interface |
| backend/tests | Domain regression tests |
| compose.yaml | Local PostgreSQL service |

PostgreSQL is the primary database. Dataset candles and simulation results currently use JSON columns. Move large series to dedicated storage and normalized result tables as volume grows. The engine uses completed-bar signals, next-open fills and a simplified per-order fee.

## Development

From the backend directory, with the virtual environment installed:

```powershell
..\.venv\Scripts\python -m pytest -q
```

Run the foundation checks from `backend`.

```powershell
..\.venv\Scripts\python -m ruff check .
..\.venv\Scripts\python -m ruff format --check .
..\.venv\Scripts\python -m mypy app
node --check frontend/app.js
```

With PostgreSQL running and `.env` configured, verify migrations from `backend`.

```powershell
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m alembic check
```

The API exposes `/api/health/live` for process health and `/api/health/ready` for database and migration readiness. Tests use a disposable SQLite database. CI additionally checks migrations against PostgreSQL.

## Product and architecture

- [Product plan](LIQUIDITY_PLAN.md)
- [Implementation milestones](docs/IMPLEMENTATION_PLAN.md)
- [Architecture and trust boundaries](docs/ARCHITECTURE.md)
- [Strategy schema baseline](docs/STRATEGY_SCHEMA.md)
- [Foundation audit and verification](docs/FOUNDATION_AUDIT.md)

To stop PostgreSQL, run `docker compose down` from the repository root. The named volume is retained. Back up the database before destructive changes.

## Collaboration and security

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches and reviews and [SECURITY.md](SECURITY.md) for local security guidance. Never commit credentials, database dumps or market datasets. Configure protected main, required checks and independent reviews in GitHub repository settings.
