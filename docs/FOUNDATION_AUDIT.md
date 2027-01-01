# Foundation audit

## Starting state

The repository contained a working local prototype on main at 46dc684. It included FastAPI, Pydantic, SQLAlchemy, Alembic, PostgreSQL Compose configuration, a static browser interface, CSV validation and a synchronous long-only EMA simulation. It had four domain tests and a basic CI workflow.

The product plan expands the scope to authenticated repositories, publication, forks, community and discovery. None of those capabilities are available yet. Existing strategy records have no owners or visibility controls. The local interface must remain bound to loopback.

## Foundation decisions

- Retain the existing same-origin interface for this milestone. It runs offline without a frontend build. Revisit Next.js and TypeScript before implementing authenticated repository navigation.
- Keep PostgreSQL as the sole primary database and Alembic as the schema authority.
- Defer Redis until durable background jobs are introduced. The current simulation runs in the request process.
- Pin the direct Python dependencies in backend/requirements.txt. Use Python 3.11 in CI and Node 22 for the JavaScript syntax check.
- Add liveness and migration-aware readiness endpoints. The browser displays readiness from the API.

## Verification

Run these from backend after installing requirements into the project virtual environment.

| Command | Result |
| --- | --- |
| python -m ruff check . | Passed |
| python -m ruff format --check . | Passed |
| python -m mypy app | Passed |
| python -m pytest -q | 9 passed, one Starlette test-client deprecation warning |
| node --check frontend/app.js | Passed |
| python -m compileall -q app migrations | Passed |

The test suite applies and checks migrations against a disposable SQLite database and exercises import, strategy creation, repeatable backtests and health failure states. Docker and PostgreSQL were unavailable locally, so PostgreSQL migration verification is configured in GitHub Actions and remains to be observed there. Browser layout and keyboard interaction still need a manual accessibility review.

## Next milestone

Implement identity, ownership and private strategy drafts before any shared deployment. Add permission tests, immutable publication and concurrency checks alongside the corresponding migration. See [Implementation plan](IMPLEMENTATION_PLAN.md) for subsequent milestones.
