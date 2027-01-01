# Release verification

## Baseline

The existing MVP already provided authentication, private repositories and invitations, versioned DSL strategies, CSV ingestion, a durable worker queue, deterministic OHLC simulation, result storage and collaboration routes. Python execution was disabled. The baseline reported 14 passing tests and pending PostgreSQL verification.

## Changes

- Verified migrations and schema on PostgreSQL 16.16. Added revision 003 for provider audit lookups.
- Added authenticated candle, indicator, marker, equity/drawdown, monthly and distribution endpoints and a summary alias.
- Added explicit opt-in CSV chart sharing for repository members. External provider chart data remains restricted.
- Added a provider protocol, the default CSV adapter and an opt-in Alpha Vantage FX adapter with bounded requests, credential protection and database-backed rate reservations.
- Added hand-calculated financial reference cases, provider and chart tests, and PostgreSQL permission, transaction, locking and subprocess-worker tests.
- Updated API error handling and created the frontend, API, setup and provider guides.

## Verification

- PostgreSQL 16.16, Windows portable cluster, loopback only. Upgraded through revisions 001–003 on a fresh database and checked the development database at head. Alembic check reported no new operations.
- Full pytest suite with PostgreSQL enabled passed 26 tests. One Starlette test-client deprecation warning remains.
- Ruff lint and formatting passed. Mypy passed for 25 application source files.
- PostgreSQL tests exercised immutable version protection, transactional locking, viewer restrictions, private CSV persistence, queued job claiming and a separate worker process publishing results.
- Local API readiness returned ready and an unauthenticated repository request returned 401. The local API and worker now use the migrated PostgreSQL development database. The prior empty SQLite database was retained.

## Financial checks

Synthetic, hand-calculated fixtures cover next-open signals, stops and targets, spread, slippage, commissions, position sizing, JPY pip values, gold contract size and margin limits, drawdown, profit factor, gaps, causality and repeatability. Examples include 196 USD net on a one-lot target after commission, a 7 USD signal-exit loss, and a 2,000 JPY short target. Financial formulas were not changed to fit the tests.

## Endpoint inventory

All business routes below are under /api/v1. The running OpenAPI specification at /openapi.json lists full request schemas.

- Identity: POST /auth/register, /auth/login, /auth/refresh, /auth/logout. GET and PUT /users/me. GET /users/{id}.
- Repositories: GET and POST /repositories. GET, PUT and DELETE /repositories/{id}. POST /repositories/{id}/invitations. GET /invitations. POST /invitations/{id}/{action}. GET /repositories/{id}/members. DELETE /repositories/{id}/members/{id}.
- Strategies: GET and POST /repositories/{id}/strategies. GET, PUT and DELETE /strategies/{id}. GET and POST /strategies/{id}/versions. GET /strategy-versions/{id} and /strategies/{id}/versions/compare.
- Data: GET and POST /datasets. GET /datasets/{id} and /datasets/{id}/candles. POST /datasets/import/alphavantage when configured.
- Jobs: POST /backtests. GET /repositories/{id}/backtests and /backtests/{id}. POST /backtests/{id}/cancel. GET /backtests/{id}/results, /summary, /trades, /equity and /logs.
- Charts: GET /backtests/{id}/candles, /indicators, /markers, /series, /equity-series, /drawdown, /monthly and /distribution.
- Analytics: GET /analytics/compare.
- Collaboration: GET and POST /repositories/{id}/comments. PUT and DELETE /repositories/{id}/star and /follows/{id}. GET /repositories/{id}/activity.
- Health: GET /api/health/live, /api/health and /api/health/ready.

## Security and limitations

Python execution remains disabled. There is no verified isolated sandbox. The optional Alpha Vantage adapter was verified with mocked responses only. No licensed key was supplied for a live request. CSV works offline. External chart sharing is disabled, and derived results require a licensing review.

Account currency must match the instrument quote currency. OHLC fills cannot establish intrabar price ordering. The engine uses its documented conservative ordering and simplified contract, cost and margin assumptions. Gaps are reported and never filled. Large files are loaded into memory for chart calculations, so load testing and further streaming work are needed before high-concurrency deployment. Local authentication throttling is process-local. SQLite is supported for development and tests, with weaker concurrency guarantees.

## Frontend readiness

Ready for local authenticated frontend integration using [Frontend handoff](FRONTEND_HANDOFF.md) and [API contracts](API_CONTRACTS.md). Public production release still requires security review, load testing, backup and restore drills, and deployment hardening. See [Local setup](LOCAL_SETUP.md) and [Market data providers](MARKET_DATA_PROVIDERS.md).
