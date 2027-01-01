# Frontend foundation

## Audit

The repository contains a FastAPI backend and documentation, with no existing frontend. The live OpenAPI schema and the frontend handoff, API contracts, local setup and release verification guides were reviewed.

Milestone 1 uses registration, login, refresh, logout, current profile, repositories, members, invitations and read-only lists of strategies, jobs and datasets. All business routes use the /api/v1 prefix. The backend issues opaque bearer tokens and rotates refresh tokens. Repository membership is authoritative. List endpoints return arrays with offset/limit where supported. Errors contain error.code, message, field_errors and request_id.

## Proposed structure

- frontend/app contains App Router pages, layouts and the same-origin API gateway.
- frontend/components contains shared interface, navigation and foundation screens.
- frontend/lib contains typed API services, validation and session handling.
- frontend/tests contains automated foundation checks.

## Integration risks

- The backend has no browser cookie authentication. The frontend gateway translates its opaque bearer tokens into secure, HTTP-only browser cookies.
- Repository roles come from the members endpoint. Controls are advisory and the backend enforces permissions.
- Recent strategies and jobs require per-repository requests. The overview limits its scope and labels it.
- Strategy editing, dataset upload, backtest submission, analytics and versioning remain later milestones. Python execution is disabled.

## Verification

- [x] TypeScript, lint and production build
- [x] Real login, registration, restoration and logout
- [x] Protected routes, repository creation and membership
- [x] Live dashboard, loading, empty and error states
- [x] Mobile navigation and viewer restrictions

The production build passed two Chrome end-to-end tests against a disposable PostgreSQL-backed FastAPI instance. Tests cover cookie protection, rejection of cross-origin mutations, refresh rotation, invitation acceptance and error recovery. Desktop and mobile layouts were also inspected.

## Integrated endpoints

All backend paths use the /api/v1 prefix.

- POST /auth/register, /auth/login, /auth/refresh and /auth/logout
- GET and PUT /users/me
- GET and POST /repositories, GET and PUT /repositories/{id}
- GET /repositories/{id}/members and POST /repositories/{id}/invitations
- GET /invitations and POST /invitations/{id}/{accept|reject}
- GET /repositories/{id}/strategies, /repositories/{id}/backtests and /datasets

Refresh is handled inside the gateway. Repository update is available in the typed API service for future UI work. Backend authorization remains authoritative.

## Files

- `frontend/app/` contains the root and workspace layouts, login and registration pages, overview, repositories and repository detail, read-only inventory pages, invitations, settings, global styles and the API gateway.
- `frontend/components/` contains the workspace shell, branding, shared controls, providers, authentication, overview, repository actions and workspace pages.
- `frontend/lib/` contains typed API services, query hooks, schemas and response types.
- `frontend/tests/foundation.spec.ts` and `frontend/playwright.config.ts` contain browser verification.
- `frontend/` also contains the package lock, configuration, environment example and setup guide.
- `.github/workflows/frontend.yml` adds frontend checks. The root README and API contract example were updated.

## Remaining milestones

Strategy creation and editing, version comparison and forking, CSV upload, backtest submission and chart analytics remain outside this milestone. The backend does not expose a strategy-fork endpoint. Python execution stays disabled. Read-only inventory is limited to the eight most recent repositories and the first 100 records per repository. The overview labels its count limits.

Local production frontend is available at http://127.0.0.1:3000 when the server is running. See [frontend setup](../frontend/README.md) for commands. Public deployment needs TLS, trusted proxy configuration and shared refresh coordination for multiple instances.
