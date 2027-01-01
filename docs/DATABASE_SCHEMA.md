# Database schema

Alembic revision 001 contains the original local prototype. Revision 002 adds private ownership and the backend MVP. Back up the database and dataset storage before upgrading. Revision 002 intentionally cannot be downgraded because removing ownership and version protections would expose private data.

Revision 003 adds an activity lookup index for provider request quotas.

## Identity and collaboration

- users has a unique normalized email and a password hash.
- profiles has one row per user and a unique normalized username.
- login_sessions stores unique access and refresh hashes, expiration and revocation timestamps.
- repositories has an owner, private visibility, timestamps and an archive timestamp.
- repository_members has a composite repository/user key and a constrained role.
- invitations has a unique repository/user pair, role and lifecycle status.
- comments, stars and activity_events are scoped to repositories. follows uses a user/target composite key.

## Research

- strategies belongs to a repository. Archived strategies are hidden from the API.
- strategy_versions has a unique strategy/number pair, author, timestamp, schema version, notes and DSL or source snapshot. Database triggers reject updates and deletes.
- datasets belongs to an uploader and records source checksum, symbol, timeframe, timezone, coverage and validation metadata.
- dataset_files records source and normalized file keys, checksums and sizes. File contents are outside the database.
- backtest_runs is the durable job record and references a user, repository, version and dataset. It records configuration, engine version, status, timestamps and an optional idempotency key unique per user.
- backtest_results stores metrics and the dataset checksum. trades stores individual executions with numeric monetary fields. equity_points stores ordered numeric equity samples. execution_logs stores safe job events.

Legacy nullable ownership columns preserve existing rows without granting access. New API writes require owners. The application uses transactions for publication, invitation acceptance and job submission. PostgreSQL row locks serialize version numbering and job quotas.
