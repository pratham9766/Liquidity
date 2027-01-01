# Architecture

## Components

The backend is a FastAPI modular monolith. PostgreSQL is the primary database, SQLAlchemy manages transactions and Alembic owns schema changes. A separate Python worker claims durable jobs from PostgreSQL. The worker uses the same typed engine as the API's validation layer.

```
API client → FastAPI routers → authorization → SQLAlchemy → PostgreSQL
                      ↘ local dataset storage
PostgreSQL job queue → worker → deterministic DSL engine
                            ↘ normalized results → PostgreSQL
```

## Module boundaries

- auth_api, security and dependencies own identity, opaque sessions and permission checks.
- repository_api owns private repository membership and invitations.
- strategy_api and strategy_schema own append-only version history and typed rules.
- ingestion owns bounded CSV validation, provenance and local file storage.
- engine is independent of HTTP and persistence. jobs and worker own queue transitions and result persistence.
- backtest_api owns authorized submission, cancellation, reporting and comparison.
- chart_api serves authorized chart and analytics contracts from normalized data and persisted results.
- providers defines the CSV and optional external market-data adapters. External access is opt-in.
- community_api owns private comments, stars, activity and user follows.
- python_boundary defines an unavailable sandbox interface. strategy_sdk defines the future runner contract.

## Infrastructure decisions

PostgreSQL row locking and SKIP LOCKED provide the initial queue. Redis and Celery can be introduced when measured throughput or scheduling needs justify them. Dataset files use a private local directory behind storage functions. A remote object storage adapter can replace these functions later. Neither a cloud provider nor Docker is needed for DSL execution after local dependencies and the database are installed.

The previous unauthenticated API and browser prototype are retired. The backend redirects the root to OpenAPI documentation. Existing legacy rows remain unowned and inaccessible through the new API. A reviewed migration is required to assign ownership to any legacy data.

## Trust boundaries

All private endpoints require bearer authentication and server-side authorization. Passwords use scrypt and session tokens are random and stored only as hashes. Python source is parsed for basic structure but never imported or executed. The local SQLite option is for development and tests only. PostgreSQL is required for production queue concurrency.
