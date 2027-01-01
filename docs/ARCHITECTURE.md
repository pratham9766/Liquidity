# Architecture

## Current foundation

The existing application is a modular-monolith starter. FastAPI serves the browser assets and API from the same origin. PostgreSQL is the persistent store, SQLAlchemy handles transactions, and Alembic owns schema changes. The current UI uses plain HTML, CSS and JavaScript to retain the working offline workflow without a second runtime or build step. This is a temporary, documented alternative to the proposed Next.js frontend. Reassess before introducing multi-page authenticated repository workflows.

```
Browser → FastAPI routes → validation / simulation → SQLAlchemy → PostgreSQL
                       ↘ health checks → migration revision
```

## Boundaries

| Area | Current location | Responsibility |
| --- | --- | --- |
| HTTP | backend/app/main.py | Request handling and persistence orchestration |
| Domain | backend/app/domain.py | CSV validation, typed strategy parameters, deterministic simulation |
| Persistence | backend/app/models.py and db.py | Relational records, sessions and connection configuration |
| Operations | backend/app/health.py | Liveness and database/migration readiness |
| Schema | backend/migrations | Ordered Alembic revisions |
| Browser | backend/frontend | Same-origin responsive UI and API calls |

The next refactor should split HTTP routes into identity, repository, ingestion and backtest modules as their responsibilities grow. Keep the engine independent of HTTP, database and provider clients. Introduce storage and job adapters when ingestion and asynchronous execution require them.

## Data and reproducibility

Datasets currently store validated candle arrays in JSON and a source SHA-256 checksum. Strategies have version rows and runs reference a version and dataset with an engine version and configuration. The API offers no edit operation for versions. Database-level immutability and ownership enforcement remain future work. Large candle arrays and results should move to a storage adapter and indexed result tables when needed.

The starter simulation is long-only EMA crossover with next-open fills and a per-order fee. It is synchronous and uses simplified fully invested sizing. It does not model spread, slippage, financing, conversion, margin or stops. Do not use its results as broker-equivalent performance.

## Trust boundaries

The current system is a single-user local prototype without authentication. Bind the API and PostgreSQL to loopback. Public deployment requires authentication, authorization, CSRF protection for cookie sessions, rate limits, upload limits at the HTTP server and audit trails. No generated or uploaded code is executed.

## Planned components

Identity will own accounts and profiles. The repository will own visibility, immutable published versions, licensing and fork lineage. Ingestion will own source provenance, validation and storage. Backtest orchestration will queue work for a separate process using the pure engine. Community and discovery will consume authorized repository data. AI will produce validated drafts only after the DSL and engine are stable.
