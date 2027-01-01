# API documentation

Start the API and open /docs for the generated OpenAPI schema. New business endpoints use /api/v1. Health endpoints remain at /api/health/live and /api/health/ready.

## Authentication

1. POST /api/v1/auth/register with email, username and password of 12–128 characters.
2. POST /api/v1/auth/login with email and password. Save the returned access_token and refresh_token securely.
3. Send Authorization: Bearer <access_token> on private requests.
4. POST /api/v1/auth/refresh with refresh_token to rotate both tokens. The previous tokens stop working.
5. POST /api/v1/auth/logout with the access token to revoke the session.

GET and PUT /api/v1/users/me read and update the current profile. GET /api/v1/users/{id} returns a limited profile.

## Repository flow

POST /api/v1/repositories with name and description. GET lists accessible repositories. GET, PUT and DELETE /api/v1/repositories/{id} read, update and archive a repository. POST /api/v1/repositories/{id}/invitations accepts user_id and role. GET /api/v1/invitations lists the current user's invitations. POST /api/v1/invitations/{id}/{accept|reject|revoke} changes a pending invitation. Members can be listed or removed under /api/v1/repositories/{id}/members.

## Strategies

POST /api/v1/repositories/{id}/strategies with name, description, execution_type and spec. See [Strategy DSL](STRATEGY_DSL.md). POST /api/v1/strategies/{id}/versions appends a version. GET the same path for history, or GET /api/v1/strategy-versions/{id} for a snapshot. Compare two versions with GET /api/v1/strategies/{id}/versions/compare?left=...&right=... . PUT changes metadata and DELETE archives the strategy.

## Data and jobs

POST /api/v1/datasets as multipart form data with file, symbol, timeframe, source_timezone and optional column_mapping JSON. GET /api/v1/datasets lists owned datasets. GET /api/v1/datasets/{id} returns metadata.

POST /api/v1/backtests with dataset_id, version_id and config. An optional Idempotency-Key header prevents duplicate submission. Poll GET /api/v1/backtests/{id}; once completed, fetch /results, /trades, /equity and /logs. POST /cancel cancels pending or running jobs. GET /api/v1/analytics/compare?left=...&right=... returns metrics, sampled curves and version differences.

Repository comments, stars and activity live under /api/v1/repositories/{id}. Follow and unfollow using PUT and DELETE /api/v1/follows/{user_id}.

## Errors and compatibility

Errors contain error.code, error.message, error.field_errors and error.request_id. Requests also receive X-Request-ID. Private resources return 404 to nonmembers and 403 for insufficient roles. List endpoints accept bounded offset and limit where applicable.

The old unauthenticated /api/datasets, /api/strategies and /api/backtests routes return 410. Replace them with authenticated v1 calls. Legacy data is not automatically assigned to an account.
