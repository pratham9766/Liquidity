# Liquidity frontend

Milestone 1 provides the authenticated workspace, private repository creation and access management, profile settings and read-only research inventory. The backend remains authoritative for permissions and data.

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

Browser tests create accounts and repositories. Run them only against a disposable backend and an associated frontend configured to use that backend. Chrome must be installed.

```powershell
$env:LIQUIDITY_E2E_URL = "http://127.0.0.1:3001"
npm run test:e2e
Remove-Item Env:LIQUIDITY_E2E_URL
```

The suite covers registration, login, logout, refresh, protected routes, repository creation, invitation acceptance, viewer restrictions, validation, API errors and mobile navigation. It skips when the URL is unset.

## Scope

Strategy editing and version comparison, CSV uploads, backtest submission and analytics charts are later milestones. Python execution remains disabled in the backend. The read-only strategy and backtest inventory covers the eight most recent repositories, with up to 100 records per repository.

See the [foundation checklist](../docs/FRONTEND_FOUNDATION_CHECKLIST.md) for integration details.
