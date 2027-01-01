# Liquidity frontend

The frontend provides the authenticated workspace, repositories, Strategy Lab, market data, backtesting and analytics. The backend remains authoritative for permissions and data.

## Run locally

Use Node.js 22 or newer. Start the FastAPI API and PostgreSQL using [local setup](../docs/LOCAL_SETUP.md). From the repository root

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Open http://127.0.0.1:3000. The default backend address is http://127.0.0.1:8000. Set `LIQUIDITY_API_URL` in `.env.local` to change it. The variable is server-only.

For a production build, run `npm run build` followed by `npm start`. The Next.js server must be able to reach FastAPI.

## Session boundary

The same-origin gateway exchanges backend opaque bearer tokens for HTTP-only, SameSite=Strict cookies. Browser JavaScript never receives the tokens. The gateway checks request origins for mutations, rotates refresh tokens when needed and forwards only allowlisted routes. HTTPS requests use secure cookies. Deploy behind a trusted TLS proxy and sanitize forwarded headers. The short-lived refresh coordination cache is process-local. Multi-instance deployments need shared coordination and an independent security review.

## Checks

```powershell
npm run typecheck
npm run lint
npm run build
```

Browser tests create accounts and repositories. Run them only against a disposable backend and an associated frontend configured to use that backend. Chrome must be installed. Start the worker with the same disposable database and dataset storage as the test API to run the backtest test. Synthetic candles are test fixtures only.

```powershell
$env:LIQUIDITY_E2E_URL = "http://127.0.0.1:3001"
npm run test:e2e
Remove-Item Env:LIQUIDITY_E2E_URL
```

The suite covers authentication, repositories, invitations, viewer restrictions, strategy validation, mobile navigation and the CSV-to-backtest workflow. It skips when the URL is unset.

## Scope

The Strategy Lab supports guided DSL editing, validation, immutable versions and comparison. See [Strategy Lab](../docs/STRATEGY_LAB.md). Market Data accepts UTF-8 CSV files with standard column names. Backtesting requires a matching instrument and timeframe, an API and a running worker. Results show backend metrics, assumptions, logs, equity, drawdown, candles, markers, indicators, monthly performance, distribution and paginated trades. Analytics compares completed runs in the same repository.

Python execution remains disabled. AI assistance has no connected service. The recent run inventory covers eight repositories and up to 100 records per repository. Chart views load at most 20,000 points and 10,000 trade markers. Dataset and strategy selectors currently show up to 100 records per page. Repository members can view candle charts only when the run owner explicitly shares CSV chart data.

See the [foundation checklist](../docs/FRONTEND_FOUNDATION_CHECKLIST.md) for integration details.
