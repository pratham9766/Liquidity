# Frontend handoff

Base URL during local development is `http://127.0.0.1:8000`. Open `/docs` for the generated OpenAPI specification. Business routes live under `/api/v1`.

## Session

Register with `POST /auth/register`, then log in with `POST /auth/login`. Send the returned access token as `Authorization: Bearer <access_token>`. Access expires after 15 minutes. Refresh with `POST /auth/refresh` and replace both tokens atomically. Logout revokes the session. Keep tokens out of URLs and logs. A browser deployment needs HTTPS and a reviewed token storage strategy.

## Suggested flow

1. Create a private repository and invite registered users by ID.
2. Upload a CSV to `POST /datasets` as multipart form data. Inspect the validation metadata and gaps.
3. Create a strategy under the repository with a valid DSL. Each edit to rules creates a new version.
4. Submit `POST /backtests` with dataset ID, version ID and execution configuration. Use an `Idempotency-Key` for retryable submissions.
5. Poll `GET /backtests/{id}` every 1–2 seconds until COMPLETED, FAILED or CANCELLED. A worker must be running.
6. Fetch summary, candles, indicators, markers and series. Fetch monthly and distribution data for analytics.

## Permissions

Owners manage repositories and invitations. Collaborators create versions, submit jobs and comment. Viewers read repository information. Dataset ownership is independent of repository membership. By default only the uploader can see candle and indicator data. A CSV owner may explicitly set `share_chart_data: true` in the run configuration to share charts with repository members. External-provider charts cannot be shared through this option. Members can inspect results and trade markers for accessible runs.

## Charts

All chart times are UTC Unix seconds. Candle items contain `time, open, high, low, close, volume`. Volume can be null for providers without volume. Indicator series contain named `values` arrays of `{time, value}`; warmup values are omitted. Markers contain `time, position, shape, color, text` and a trade sequence. The series endpoint returns equity and positive drawdown amounts and percentages. Do not calculate authoritative P&L in the browser.

Use `next_offset` to fetch additional pages. Marker pagination counts trades, each contributing two markers. Deduplicate marker times as appropriate for the chart library while retaining the trade records. Display data provenance, execution assumptions and the backtested label. Never imply future returns.
