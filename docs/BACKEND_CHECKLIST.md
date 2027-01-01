# Backend implementation checklist

## Audit

The original prototype used FastAPI, SQLAlchemy, Alembic and PostgreSQL with a local SQLite development fallback. It had unauthenticated endpoints, globally visible datasets and synchronous EMA simulations. The old API could not safely support multiple users.

## Implemented

- [x] Identity, profiles, expiring and revocable opaque sessions
- [x] Private repositories, invitations and role checks
- [x] Strategy metadata, versioned DSL and immutable snapshots
- [x] CSV mapping, timezone normalization, gap reporting and file checksums
- [x] Private dataset storage and ownership
- [x] Deterministic quote-currency OHLC engine with stops, targets and costs
- [x] Durable job queue, separate worker, cancellation and user quotas
- [x] Normalized trades and equity, metrics and version comparison
- [x] Private comments, stars, activity and profile follows
- [x] Python source validation and disabled sandbox interface
- [x] API, security, schema, setup and execution documentation

## Verification and remaining work

- [ ] Observe the PostgreSQL CI migration and constraint tests on the target repository.
- [ ] Implement and independently verify a disposable Python sandbox before enabling execution.
- [ ] Run a production security review, load tests and backup/restore drills before public deployment.
- [ ] Add cross-currency conversion and broker-specific instrument specifications if required.
- [ ] Develop the new authenticated frontend in a separate milestone.

SQLite integration tests cover the API, permissions, migrations, worker and reference accounting. PostgreSQL is the required deployment database. Revision 002 preserves legacy rows without assigning ownership. Back up before upgrading because the privacy migration cannot be safely downgraded.

## Local verification

- Ruff lint and formatting checks passed.
- Mypy passed for the application modules.
- Pytest passed 14 tests, skipped the PostgreSQL-only test and reported one Starlette test-client deprecation warning.
- Alembic upgrade and schema check passed on the local SQLite database.
- The local API readiness endpoint returned ready and an unauthenticated repository request returned 401.
