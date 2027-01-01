# Strategy Lab

## Workflow

Open **Strategies** or choose **New strategy** inside a private repository. Owners and collaborators can publish. Viewers can inspect snapshots and comparisons. Only owners can archive a strategy.

The six steps cover basics, market, entry, exit, risk and review. Each condition compares two operands on completed candles. Conditions in a group use AND. Choose price, a constant, EMA, SMA or RSI, and an above, below or crossover comparison. Crossovers use the previous and current candle. RSI uses rolling simple gains and losses. The engine fills signal orders on the next open.

Risk is a percentage of current balance before costs. Stop distance is in instrument pips and take profit is a multiple of that distance. Actual size also depends on backtest execution settings and margin. Stops and targets remain active even without an exit signal. A short strategy requires explicitly configured exit conditions.

The JSON editor edits the same representation as the visual builder. Formatting preserves JSON values. Switching back to visual mode requires a valid supported specification. Invalid text remains available for correction. Review can validate with the backend without saving. Saving validates again and publishes version 1 or a new immutable version.

Details show creator, repository, current version, rules, risk, historical snapshots and the backend's unified diff. Editing metadata leaves snapshots unchanged. Publishing from an outdated base returns 409. Archive removes the strategy from normal access and cannot be undone in the UI.

## API

All routes are under /api/v1 and require a bearer session. The frontend gateway keeps tokens in HTTP-only cookies.

- GET and POST /repositories/{id}/strategies list and create strategies.
- POST /repositories/{id}/strategy-validation accepts `{"spec": ...}` and returns the normalized specification without writing a record. Requires collaborator or owner access.
- GET, PUT and DELETE /strategies/{id} retrieve, edit metadata and archive.
- GET and POST /strategies/{id}/versions list and append snapshots. The optional `base_version_id` on POST detects concurrent publication under the strategy lock. Notes are limited to 1,000 characters.
- GET /strategy-versions/{id} retrieves a snapshot.
- GET /strategies/{id}/versions/compare?left={id}&right={id} returns a unified diff.
- GET /repositories/{id}, /repositories/{id}/members and /users/{id} supply access and identity context.

The validation endpoint uses the existing StrategyDSL model. Strategy metadata responses include creator, latest version and market fields derived from stored versions. The latest update time includes version publication. Existing clients may omit `base_version_id`.

## Boundaries

The DSL does not support MACD, OR groups, fixed quantity, automatic opposite-signal exits or arbitrary expressions. Position sizing is percentage-based. Python strategies can be viewed where already present, but execution and editing in the builder remain disabled. The backtest workspace link carries a version ID for the future submission workflow. It cannot run a backtest yet.

The recent library view covers eight recent repositories and 100 strategies per page. Choose a repository to page through its library. Repository choices cover the first 100 accessible repositories. Search filters the loaded page. Version comparison selects from the current history page. There is no backend fork endpoint.

## Trader review

- Beginners can follow the six steps, inspect plain-language conditions and check pip size and risk before publishing.
- Discretionary traders can combine up to ten conditions per group and adjust direction, indicators and exits. OR groups and automatic opposite signals require a future DSL extension.
- Developers can edit the shared JSON representation, validate without saving and compare immutable snapshots. A stale base is rejected at publication.

The lab defines rules. It does not estimate returns or establish that a strategy is profitable. Data selection, execution costs and performance review belong to the backtesting workflow.

## Verification

The browser journey uses a disposable PostgreSQL-backed API and a production Next.js build. It covers creation, visual entry and exit rules, JSON preservation, backend validation, network error recovery, publication, history, comparison, metadata editing, viewer denial and archival. The backend suite checks validation, permissions and stale-version conflicts.

Screenshots from the browser test use isolated test accounts and test strategies.

![Strategy review](screenshots/strategy-review.png)

![Strategy detail](screenshots/strategy-detail.png)

## File inventory

- Backend changes: `backend/app/strategy_api.py`, `backend/app/strategy_schema.py`, `backend/tests/test_backend_api.py`.
- New routes: `frontend/app/(workspace)/strategies/new/page.tsx`, `strategies/[id]/page.tsx` and `strategies/[id]/edit/page.tsx` under the workspace route group.
- New components: `frontend/components/strategy-builder.tsx`, `strategy-fields.tsx`, `strategy-lab.tsx` and `dsl-editor.tsx`.
- New schema and test: `frontend/lib/strategy-schema.ts` and `frontend/tests/strategy-lab.spec.ts`.
- Modified frontend files: the strategies and backtests pages, gateway route, global styles, overview, repositories, API client and response types.
- Documentation: this guide, two screenshots, the DSL guide and the root and frontend READMEs.

## Verification results

TypeScript, ESLint, the production build, Ruff and Mypy passed. The backend suite passed 27 tests with PostgreSQL integration enabled. Three Chrome tests passed against the production frontend and the isolated backend. One existing Starlette test-client deprecation warning remains.
