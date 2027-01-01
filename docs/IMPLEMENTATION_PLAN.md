# Implementation plan

The product source is [LIQUIDITY_PLAN.md](../LIQUIDITY_PLAN.md). Deliver milestones in order and review changes through pull requests.

## Audit

The repository began as a local-first FastAPI/PostgreSQL starter with a plain browser UI, one migration, CSV import and a simplified synchronous EMA simulation. It has no account isolation, publication, fork lineage, community features, background jobs or AI. Existing tests cover a few domain cases. The foundation preserves these workflows and adds health/readiness checks, isolated tests and quality tooling.

Python 3.11 is the baseline. Dependency ranges previously allowed unreviewed major behavior changes within broad bounds. Pin verified direct dependencies and update them deliberately. Docker is required for the documented PostgreSQL setup. PostgreSQL migration verification needs a running server or CI service.

## Milestones

| Milestone | Dependency | Acceptance criteria |
| --- | --- | --- |
| 0 Foundation | None | Local configuration, migrations, health endpoints, isolated tests, lint/type checks and CI documented |
| 1 Identity and repository | Foundation | Account/session security, profile and ownership checks, private drafts, publish immutable versions with licensing, permission and concurrency tests |
| 2 Ingestion | Identity | Configurable CSV mapping, timezone and gap reports, checksum/provenance, bounded uploads and storage adapter |
| 3 Engine | DSL and ingestion | Versioned strict DSL, deterministic fills and costs, explicit instrument/currency assumptions, golden and no-lookahead tests |
| 4 Run experience | Engine | Worker queue, durable run state, progress, metrics, equity and trade views, failure recovery |
| 5 Collaboration | Published versions | Authorized stars, watches, forks with exact parent version, comments and notification tests |
| 6 Discovery | Collaboration | Search, profiles, activity, moderation and transparent eligibility-based rankings |
| 7 Hardening | Above | Security and load tests, responsive accessibility review, backup/restore drill and deployment checks |
| 8 AI assistance | Stable DSL and engine | Provider adapter returns validated drafts with user confirmation, limits and safe failure handling |

## Foundation scope

Keep the current frontend for the foundation to avoid breaking the existing local workflow. Decide on Next.js and TypeScript before repository pages and authenticated navigation are implemented. Redis is deferred until the worker milestone, when a queue provides measurable value. PostgreSQL remains the single primary database.

## Risks and blockers

The prototype has no authentication and must remain loopback-only. Candle/result JSON is unsuitable for large workloads. The engine lacks realistic forex costs and full accounting. Initial dependency installation requires network access; Docker and PostgreSQL are needed for the real database smoke test. Protect main and require independent review in GitHub settings.
