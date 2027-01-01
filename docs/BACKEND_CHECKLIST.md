# Backend verification checklist

## Implemented

- Private identity, sessions, repositories, invitations and role checks.
- Versioned DSL strategies, CSV ingestion, local file checksums and durable worker jobs.
- Quote-currency OHLC simulation, trades, equity, metrics and comparison.
- Private collaboration, chart and analytics endpoints, and optional provider adapter.
- Python source storage and validation with execution disabled.

## Verified

See [Release verification](RELEASE_VERIFICATION.md) for actual results and limitations. PostgreSQL 16.16 and SQLite migrations, the automated suite, Ruff and Mypy passed locally. PostgreSQL integration exercises real worker execution, permissions, transactions and row locking.

## Remaining release work

- Review security, load behavior, backup and restore before public deployment.
- Independently build and verify an isolated Python sandbox before enabling execution.
- Add cross-currency conversion or broker-specific instrument specifications if required.
- Build the authenticated frontend using the [handoff](FRONTEND_HANDOFF.md).
- Verify any external provider entitlement and live integration before enabling it.
