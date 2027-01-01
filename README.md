# Liquidity

Private forex and gold strategy research backend. Liquidity supports account-based repositories, invitations, versioned DSL strategies, historical CSV datasets and deterministic backtest jobs.

## Quick start

Install Python 3.11 and Docker Compose. From the repository root in PowerShell:

```powershell
Copy-Item .env.example .env
# Replace both password placeholders in .env with the same URL-safe random password.
docker compose up -d db
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python -m alembic upgrade head
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/docs for the API. Start the worker in a second terminal from backend.

```powershell
..\.venv\Scripts\python -m app.worker
```

PostgreSQL is the primary database. See [Development setup](docs/DEVELOPMENT_SETUP.md) for the local SQLite fallback, tests and migration checks.

## Documentation

- [Release verification](docs/RELEASE_VERIFICATION.md)
- [Frontend handoff](docs/FRONTEND_HANDOFF.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Local setup](docs/LOCAL_SETUP.md)
- [Market data providers](docs/MARKET_DATA_PROVIDERS.md)

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [API documentation](docs/API_DOCUMENTATION.md)
- [Strategy DSL](docs/STRATEGY_DSL.md)
- [Backtesting specification](docs/BACKTESTING_SPEC.md)
- [Python SDK and execution boundary](docs/PYTHON_SDK.md)
- [Security](docs/SECURITY.md)
- [Implementation checklist](docs/BACKEND_CHECKLIST.md)
- [Strategy Lab](docs/STRATEGY_LAB.md)

## Important limitations

Python source can be stored and versioned, but execution is disabled until a secure sandbox is implemented and verified. Account currency must match the instrument quote currency. The legacy unauthenticated API is retired and the previous browser prototype is no longer served. No frontend was built for the backend milestone.

The authenticated frontend foundation is available in [frontend](frontend/README.md). Start the backend first, then follow the frontend setup.

This is research software. Historical results do not predict live performance. Keep services bound to loopback for local development.

## Collaboration

See [CONTRIBUTING.md](CONTRIBUTING.md). Use feature branches, independent reviews and passing checks. Never commit secrets, database files or private datasets.
