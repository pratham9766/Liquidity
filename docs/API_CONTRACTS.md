# API contracts

Base URL is `http://127.0.0.1:8000`. Prefix business routes with `/api/v1`. OpenAPI is available at `/openapi.json` and Swagger UI at `/docs`. All routes except registration, login, refresh and health require a bearer access token.

## Authentication

- POST /auth/register with `email, username, password` returns the profile.
- POST /auth/login with `email, password` returns `access_token, refresh_token, token_type, expires_in`.
- POST /auth/refresh with `refresh_token` rotates both tokens.
- POST /auth/logout revokes the current session.
- GET and PUT /users/me read or update the profile. GET /users/{id} returns a limited profile.

## Repositories and collaboration

- POST and GET /repositories create and list accessible private repositories.
- GET, PUT and DELETE /repositories/{id} read, update or archive. Only the owner can update or archive.
- POST /repositories/{id}/invitations accepts `user_id, role` where role is COLLABORATOR or VIEWER.
- GET /invitations lists the current user's invitations. POST /invitations/{id}/{accept|reject|revoke} changes a pending invitation.
- GET /repositories/{id}/members and DELETE /repositories/{id}/members/{user_id} list and remove members.
- GET and POST /repositories/{id}/comments list and create comments. PUT and DELETE /repositories/{id}/star toggle stars.
- GET /repositories/{id}/activity returns private activity and contribution counts. PUT and DELETE /follows/{user_id} follow or unfollow.

## Strategies

- POST and GET /repositories/{id}/strategies create and list strategies.
- GET, PUT and DELETE /strategies/{id} read, update metadata or archive.
- POST and GET /strategies/{id}/versions append or list immutable versions.
- GET /strategy-versions/{id} retrieves a snapshot.
- GET /strategies/{id}/versions/compare?left=...&right=... returns a unified diff.

Example strategy body using synthetic parameters

```json
{
  "name": "EMA crossover",
  "execution_type": "DSL",
  "spec": {
    "schema_version": "1.0",
    "symbol": "EURUSD",
    "timeframe": "M15",
    "symbol": "EURUSD",
    "timeframe": "M15",
    "side": "long",
    "entry": [{"operator": "crosses_above", "left": {"kind": "ema", "period": 20}, "right": {"kind": "ema", "period": 50}}],
    "risk": {"risk_percent": 1, "stop_pips": 20, "reward_multiple": 2}
  }
}
```

## Data and jobs

- POST /datasets accepts multipart `file, symbol, timeframe, source_timezone, column_mapping`. Mapping is an optional JSON object mapping canonical names to CSV headers. GET /datasets and GET /datasets/{id} return owned metadata.
- POST /datasets/import/alphavantage is opt-in. See [Market data providers](MARKET_DATA_PROVIDERS.md).
- POST /backtests submits a job. GET /repositories/{id}/backtests lists jobs. GET /backtests/{id} returns status. POST /backtests/{id}/cancel marks a queued or running job cancelled.
- GET /backtests/{id}/results or /summary returns the completed result and metrics. GET /trades, /equity and /logs under the run return records.
- GET /analytics/compare?left=...&right=... returns metrics, sampled curves, specifications and compatibility flags for two accessible runs in the same repository.

Example submission

```json
{
  "dataset_id": "<dataset UUID>",
  "version_id": "<version UUID>",
  "config": {
    "account_currency": "USD",
    "capital": 10000,
    "spread_pips": 1,
    "slippage_pips": 0,
    "commission_per_lot_side": 2,
    "leverage": 10,
    "share_chart_data": false
  }
}
```

Submission returns HTTP 202 with an ID and QUEUED status. The worker moves it to RUNNING and then COMPLETED or FAILED. Cancellation prevents result publication, although a running calculation may continue until it returns. Abandoned running jobs fail after one hour. At most two active jobs per user are accepted.

## Chart contracts

- GET /datasets/{id}/candles is uploader-only.
- GET /backtests/{id}/candles and /indicators require access to the repository and ownership of the dataset or explicit CSV chart sharing.
- GET /backtests/{id}/markers returns entry and exit markers for completed trades.
- GET /backtests/{id}/series, /equity-series or /drawdown returns the same equity and drawdown series.
- GET /backtests/{id}/monthly returns UTC calendar-month opening equity, closing equity, net change and return percentage.
- GET /backtests/{id}/distribution?bins=10 returns net P&L histogram bounds and counts. The final bin includes the maximum.

Example response shape with synthetic test values

```json
{
  "items": [{"time": 1767225600, "open": 1.1, "high": 1.1, "low": 1.1, "close": 1.1, "volume": 10}],
  "offset": 0, "limit": 1, "total": 3, "next_offset": 1
}
```

Indicator responses contain `series, offset, limit, total, next_offset`. Each series contains `name` and `values` with `time, value`. Markers contain `items, offset, limit, total_trades, next_offset`. Offset and limit count trades, not individual markers. Series items contain `time, equity, drawdown_amount, drawdown_pct`.

## Pagination and errors

List routes use offset and limit where exposed. Chart pages default to 500 and cap at 2,000 candles or series points. Trade and marker pages cap at 1,000 trades. Use `next_offset` for chart pages. Other lists return arrays.

Errors use the following envelope

```json
{"error":{"code":"HTTP_404","message":"Repository not found","field_errors":[],"request_id":"<request UUID>"}}
```

Validation errors use VALIDATION_ERROR and field errors. Authentication failures return 401, inaccessible private resources 404, insufficient roles 403, conflicts 409, quota limits 429 and unavailable providers or Python execution 503. Check `X-Request-ID` when reporting failures. The legacy unauthenticated API returns 410.

## Additional examples

The following shapes use placeholders and synthetic values.

```json
{"email":"user@example.com","username":"researcher","password":"a long example password"}
```

Submit this body to `POST /auth/register`. Login accepts email and password and returns
`access_token`, `refresh_token`, `token_type` and `expires_in`.

For a CSV upload, send multipart form data to `POST /datasets` with `symbol=EURUSD`,
`timeframe=M15`, `source_timezone=UTC` and a `file` part. The default CSV header is
`timestamp,open,high,low,close,volume`. The response includes `id`, `checksum`,
`row_count`, coverage and validation metadata. A duplicate owned import returns 409.

A successful chart series response has this shape

```json
{"items":[{"time":1767225600,"equity":10000,"drawdown_amount":0,"drawdown_pct":0}],"offset":0,"limit":500,"total":1,"next_offset":null}
```

The summary includes job fields, `strategy_id`, `dataset_checksum`, `execution_type`
and a `metrics` object. Undefined ratios such as profit factor without losses are null.
The legacy trade, equity and log routes return arrays with offset/limit parameters.
