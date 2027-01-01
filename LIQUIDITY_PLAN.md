# LIQUIDITY — Product Plan & Codex Build Brief

**Purpose:** Product requirements, architecture, delivery plan and implementation instructions for Codex.
**Product positioning:** The open-source community and research laboratory for trading strategies.
**Initial market:** Forex and gold.
**Status:** Recommended product plan; defaults below should be confirmed before production launch.

## 1. Executive summary

Liquidity combines four connected capabilities:

1. **Strategy Lab:** Build, backtest and analyse trading strategies.
2. **Strategy Repository:** Publish, discover, version, star, fork, clone and compare strategies.
3. **Trader Community:** Public profiles, follows, discussions, reviews, activity and leaderboards.
4. **AI Research Assistant:** Convert natural-language ideas into structured rules and explain actual backtest results.

Core loop:

**Discover → Inspect → Fork/Clone → Modify → Backtest → Publish → Receive feedback → Improve**

The repository and reproducibility system are the product's identity. AI is an assistant, not the entire product. Liquidity must never imply that historical backtest performance guarantees live results.

## 2. Product principles

- Evidence over hype: every performance claim identifies its data, assumptions and test period.
- Reproducibility: each backtest references an exact strategy version, dataset version/checksum and engine version.
- Published strategy versions are immutable.
- AI produces validated structured rules, never arbitrary executable code.
- Backtested, paper-traded and broker-verified results are distinct labels.
- Start with a modular monolith and a separate worker, not microservices.
- Local development must work with Docker and imported historical data.
- No user-uploaded code or LLM-generated code is executed.
- Community popularity is not proof of trading skill.
- Data-provider licensing and redistribution restrictions must be respected.

## 3. Target users and recommended defaults

Primary users:
- Retail forex and gold traders.
- Price-action and Smart Money Concepts (SMC) traders.
- Indicator-based strategy developers.
- Algorithmic traders who want to publish and compare systematic rules.

Recommended initial defaults:
- Audience: retail traders, with developer-friendly capabilities.
- Markets: forex and gold.
- Strategy types: indicators, price action and SMC.
- Execution: historical backtesting only.
- Profiles: username-based public profiles.
- Repository access: public strategies plus private drafts/repositories.

These are proposed defaults, not confirmed decisions.

## 4. Product scope

### MVP

**Accounts and profiles**
- Registration, login, logout and password reset.
- Unique username, avatar, bio and public profile.
- Published strategies, forks, stars, followers and activity.
- Private drafts and user-owned strategies.

**Strategy repository**
- Create, edit, publish, archive and manage strategies.
- Public/private visibility.
- Title, description, category, instruments, timeframe and tags.
- Structured entry, exit, risk and filter rules.
- Immutable published versions.
- Parent/fork lineage.
- Star, unstar, watch, fork and clone actions.
- Search, filters and sort.
- Strategy page with Overview, Rules, Backtests, Versions and Discussions.

**Strategy Lab**
- CSV historical OHLCV import.
- Configurable column mapping and import preview.
- Timestamp/timezone, duplicate, gap and OHLC validation.
- Visual rule builder for a limited set of supported conditions.
- Structured JSON editor for advanced users.
- Backtest configuration and asynchronous execution.
- Progress, error and completion states.
- Equity curve, drawdown curve, metrics and trade history.
- Save each run against an immutable strategy version.

**Community**
- Follow/unfollow traders.
- Strategy comments and discussion threads.
- Activity feed.
- Notifications for stars, forks, replies and follows.
- Report content and users; basic moderation queue.

**Discovery**
- Explore page and search.
- Filters by strategy type, instrument, timeframe, creator and tags.
- Sort by recent, most starred and most forked.
- Clearly identify editorially featured content.

**Leaderboards**
- Most starred.
- Most forked.
- Top community contributors.
- Eligible backtest performance.
- Instrument and strategy-category rankings.
- Display methodology and underlying metrics. Never rank solely by net profit.

### Phase 2
- AI natural-language strategy builder.
- AI backtest explanation and strategy comparison.
- Robustness tests, out-of-sample and walk-forward testing.
- Strategy collections and creator analytics.
- Challenges with fixed rules and periods.

### Later
- Live market-data integrations.
- Paper trading.
- Broker/MT5 integrations.
- API access.
- Creator monetization and paid strategy distribution.
- Additional asset classes and team workspaces.

### Explicitly out of scope for MVP
- Live broker execution and copy trading.
- Guaranteed-return or investment-advice claims.
- Arbitrary user code execution.
- Complex multi-asset portfolio simulation.
- Paid marketplace.
- Native mobile apps.
- Real-time tick-data infrastructure before a provider is selected.

## 5. Navigation and routes

Primary navigation:
1. Explore
2. Strategies
3. Strategy Lab
4. Leaderboard
5. Community
6. Profile

Suggested routes:

```text
/
 /explore
 /strategies
 /strategies/new
 /strategies/:owner/:slug
 /strategies/:owner/:slug/versions
 /strategies/:owner/:slug/backtests
 /lab
 /lab/new
 /lab/:strategyId
 /backtests/:runId
 /leaderboard
 /community
 /u/:username
 /settings
 /notifications
 /auth/sign-in
 /auth/sign-up
```

Published strategy URLs should be stable and shareable. Desktop can use a compact sidebar; mobile should use a responsive drawer or bottom navigation.

## 6. Core user flows

### First backtest
1. Register.
2. Open Strategy Lab.
3. Import historical CSV.
4. Map columns and validate data.
5. Select instrument, timeframe and timezone.
6. Create strategy using visual builder or DSL editor.
7. Configure capital, spread, commission, slippage and risk.
8. Start asynchronous backtest.
9. View progress and results.
10. Save run and optionally publish strategy.

### Fork a strategy
1. Discover and open a strategy.
2. Inspect rules, provenance, assumptions and results.
3. Fork an exact published version.
4. Preserve parent strategy/version references and attribution.
5. Modify the fork.
6. Run a new backtest.
7. Publish a new version.

### Publish
1. Complete metadata and visibility.
2. Select a reuse licence.
3. Attach a completed backtest if desired.
4. Validate the run's strategy version and provenance.
5. Publish immutable version.
6. Display exact version and run assumptions publicly.

### Report content
1. Report strategy/user with reason and context.
2. Add report to moderation queue.
3. Moderator reviews evidence and audit history.
4. Label, restrict or remove according to policy.
5. Record action in audit log.

## 7. Strategy repository specification

Every strategy has a stable repository identity and immutable versions.

Repository page sections:
- Overview
- Rules
- Parameters
- Backtests
- Versions
- Forks
- Discussions

Actions:
- Star/unstar.
- Fork.
- Clone to Lab.
- Watch/unwatch.
- Compare versions/forks.
- Report.
- Archive.

Version rules:
- Published versions cannot be edited in place.
- Editing a published strategy creates a draft.
- Publishing the draft creates a new version.
- Every backtest references an exact strategy version.
- Fork records exact parent strategy and version.
- Version diff shows changes to rules, parameters, metadata and risk assumptions.

Require a licence when publishing. Options should include all-rights-reserved, attribution-required, attribution/share-alike and custom terms. A public strategy is not automatically free for commercial redistribution.

## 8. Strategy DSL and execution

All authoring methods compile into one validated, versioned JSON DSL.

Initial supported rule types:
- Comparisons and crossovers.
- EMA, SMA, RSI, MACD and ATR.
- Candle body/wick conditions.
- Previous high/low and range breakout.
- Session/time filters.
- Stop-loss and take-profit.
- Fixed-risk or fixed-size position sizing.
- Precisely defined support/resistance rules.

SMC concepts such as order block, FVG, BOS, CHoCH and liquidity sweep need explicit mathematical definitions and parameters. They are not universally defined.

Illustrative DSL:

```json
{
  "schema_version": "1.0",
  "name": "EMA RSI Trend",
  "instrument": "EURUSD",
  "timeframe": "M15",
  "entry": {
    "side": "long",
    "all": [
      {
        "type": "crosses_above",
        "left": { "indicator": "ema", "period": 20, "source": "close" },
        "right": { "indicator": "ema", "period": 50, "source": "close" }
      },
      {
        "type": "greater_than",
        "left": { "indicator": "rsi", "period": 14, "source": "close" },
        "right": { "value": 50 }
      }
    ]
  },
  "exit": {
    "stop_loss": { "type": "atr_multiple", "period": 14, "multiple": 2.0 },
    "take_profit": { "type": "risk_reward", "multiple": 2.0 },
    "close_on_opposite_signal": true
  },
  "risk": {
    "position_sizing": "fixed_risk_percent",
    "risk_percent": 1.0,
    "max_open_positions": 1
  }
}
```

Production requirements:
- Validate JSON structurally and semantically.
- Reject unknown operators, fields and unsupported parameters.
- Enforce rule count and nesting limits.
- No `eval`, `exec`, dynamic imports or shell execution.
- AI output requires validation and user confirmation.
- All authoring methods compile to the same internal representation.

## 9. Backtesting engine

The engine must be deterministic and testable.

### Data
- CSV import initially.
- Configurable column mapping.
- Normalize timestamps to UTC internally; retain original timezone metadata.
- Validate OHLC relationships.
- Detect duplicates and missing intervals.
- Reject or explicitly handle malformed rows.
- Store source file checksum and dataset metadata.
- Never silently fabricate or fill missing prices.

### Forex modelling
Account for:
- Bid/ask spread.
- Commission.
- Slippage.
- Swap/overnight financing when supported.
- Pip size and tick size.
- Contract size.
- Quote currency and account currency.
- Currency conversion for P&L.
- Long/short execution price differences.
- Position sizing and margin assumptions where supported.

### Execution semantics
Document:
- Signal evaluation time.
- Same-close versus next-bar-open execution.
- Stop-loss/take-profit evaluation.
- Bars touching both stop and target.
- Gap handling.
- Spread application.
- Partial fills, if supported.

Avoid lookahead bias. Signals may only use information available at simulated decision time.

### Metrics
- Initial/ending equity.
- Net profit and return.
- Gross profit/loss.
- Profit factor.
- Win rate and number of trades.
- Average win/loss.
- Average risk/reward and expectancy.
- Maximum drawdown, absolute and percentage.
- Average trade duration.
- Equity and drawdown curves.
- Trade-by-trade results.
- Sharpe/Sortino only with documented sampling and annualization conventions.

### Tests
- Golden fixtures.
- No-lookahead tests.
- Long/short accounting.
- Spread/commission/slippage.
- Currency conversion.
- Stop/target ambiguity.
- Deterministic repeat runs.
- Dataset boundaries and timezone/DST.

Do not present test fixtures as live market data.

## 10. Leaderboards and reputation

Separate community popularity from performance rankings.

Potential performance inputs:
- Profit factor.
- Maximum drawdown.
- Sharpe/Sortino when meaningful.
- Trade count.
- Out-of-sample performance.
- Robustness.
- Data quality and reproducibility.

Safeguards:
- Minimum trade count and test duration.
- Dataset provenance.
- Standardized or clearly displayed cost assumptions.
- Separate in-sample/out-of-sample results.
- No silent deletion of public verified runs.
- Detect suspicious ranking behaviour.
- Periodic leaderboard snapshots.
- Publish scoring methodology.

Use precise labels:
- **Backtested:** Liquidity engine historical simulation.
- **Paper-traded:** Forward simulated results.
- **Broker-verified:** Approved broker/account verification.

Never label a backtest simply “verified” without specifying what was verified. Stars/followers are not proof of trading skill.

## 11. AI assistant

AI is an assistant, not the source of truth.

Phase 2 capabilities:
- Convert natural-language strategy idea into draft DSL.
- Explain rules.
- Explain actual backtest metrics.
- Compare strategy versions.
- Suggest controlled parameter experiments.
- Flag possible overfitting and suspicious patterns.
- Propose a test plan.

Required flow:
1. User describes idea.
2. LLM returns draft DSL.
3. Backend validates schema and semantics.
4. UI shows interpreted rules.
5. User reviews and confirms.
6. Deterministic engine runs it.
7. AI may summarize returned metrics but cannot alter or invent them.

Use provider abstraction. Keep keys server-side. Add rate limits, request limits, cost controls and safe logging.

## 12. UI/UX direction

Design goals:
- Professional, clean and data-dense without clutter.
- Dark and light themes.
- Responsive desktop, tablet and mobile.
- Clear distinction between rules, assumptions and performance.
- Accessible contrast and keyboard navigation.
- Consistent loading, empty, error and success states.
- No dead buttons or fake interactions.

Suggested visual language:
- Neutral graphite surfaces with restrained accent colours.
- Green/red only for meaningful positive/negative values.
- Monospaced numerics where useful.
- Consistent spacing and typography.
- Charts with axes, tooltips, legends and accessible summaries.
- Avoid excessive gradients, glass effects and decorative animation.

Core screens:
- **Explore:** search, filters, strategy cards, sort and pagination.
- **Strategy detail:** owner, version, licence, actions, rules, provenance, metrics, charts, versions, forks and discussions.
- **Strategy Lab:** rules/parameters, chart preview, configuration and run status.
- **Backtest results:** metrics, equity/drawdown charts, trade table, assumptions and dataset provenance.
- **Leaderboard:** category tabs, filters, methodology and eligibility labels.
- **Profile:** identity, followers, published work, forks, activity and achievements.

Build reusable components for strategy cards, metric cards, profile headers, actions, dataset selectors, rule editors, status indicators, charts, empty/error states and dialogs.

## 13. Technical architecture

Recommended stack:

| Layer | Technology |
|---|---|
| Frontend | Next.js + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| API | Python + FastAPI |
| Validation | Pydantic + JSON Schema |
| ORM/migrations | SQLAlchemy + Alembic |
| Primary database | PostgreSQL |
| Engine | Python; NumPy/Pandas where appropriate |
| Background jobs | Redis + Celery or equivalent |
| Charts | Lightweight Charts or supported alternative |
| Tests | Pytest + Playwright |
| Local infrastructure | Docker Compose |
| CI | GitHub Actions |

Pin compatible dependency versions. Verify compatibility before installing.

Architecture:

```text
Browser
  |
Next.js frontend
  |
FastAPI modular monolith
  |-- Auth and profiles
  |-- Strategy repository and versions
  |-- Dataset ingestion
  |-- Backtest orchestration
  |-- Community and notifications
  |-- Leaderboards
  |-- AI adapter (later)
  |
  +-- PostgreSQL
  +-- Object/local dataset storage
  +-- Redis queue
         |
     Backtest worker
         |
     Deterministic engine
```

Local development:
- Docker Compose PostgreSQL and Redis.
- Local frontend/backend.
- Local dataset storage.
- `.env.example` with placeholders.
- Demo data clearly labelled.

Production:
- Managed PostgreSQL.
- Durable object storage.
- Worker separate from API.
- Secrets manager.
- HTTPS, backups, monitoring and alerting.
- Rate limits and resource quotas.

PostgreSQL is the primary database. Do not operate PostgreSQL and MySQL in parallel. SQLite may be used for isolated tests only if PostgreSQL integration tests also run.

## 14. Database model

Core tables:

**Identity**
- `users`
- `profiles`
- `user_follows`
- `user_sessions` or equivalent secure session store

**Repository**
- `strategies`
- `strategy_versions`
- `strategy_stars`
- `strategy_watches`
- `strategy_licences`

**Market data**
- `instruments`
- `datasets`
- `dataset_files`
- `dataset_import_jobs`

**Backtesting**
- `backtest_runs`
- `backtest_metrics`
- `backtest_trades`
- `equity_points`
- `backtest_artifacts`

**Community**
- `comments`
- `reviews`
- `notifications`
- `content_reports`
- `audit_events`

**Leaderboards**
- `leaderboard_definitions`
- `leaderboard_snapshots`
- `leaderboard_entries`

Database rules:
- Consistent UUID/public ID strategy.
- Foreign keys and uniqueness constraints.
- Indexes for search and feed queries.
- Transactions for publish/fork/star operations.
- UTC timestamps.
- Immutable strategy version data.
- Large time-series outputs may use object/file storage with metadata in PostgreSQL.
- Never store plaintext passwords or API secrets.
- Audit moderation, publishing, verification and administrative actions.

## 15. API outline

Use REST under `/api/v1`. Define typed request/response schemas, permissions, pagination and a consistent error format.

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/me
PATCH  /api/v1/me/profile
GET    /api/v1/users/{username}
POST   /api/v1/users/{username}/follow
DELETE /api/v1/users/{username}/follow

POST   /api/v1/strategies
GET    /api/v1/strategies
GET    /api/v1/strategies/{strategy_id}
PATCH  /api/v1/strategies/{strategy_id}
POST   /api/v1/strategies/{strategy_id}/publish
POST   /api/v1/strategies/{strategy_id}/fork
POST   /api/v1/strategies/{strategy_id}/star
DELETE /api/v1/strategies/{strategy_id}/star
POST   /api/v1/strategies/{strategy_id}/watch
GET    /api/v1/strategies/{strategy_id}/versions
GET    /api/v1/strategies/{strategy_id}/forks

POST   /api/v1/datasets/import
GET    /api/v1/datasets
GET    /api/v1/datasets/{dataset_id}
POST   /api/v1/backtests
GET    /api/v1/backtests/{run_id}
GET    /api/v1/backtests/{run_id}/trades
GET    /api/v1/backtests/{run_id}/equity
POST   /api/v1/backtests/{run_id}/cancel

GET    /api/v1/explore
GET    /api/v1/leaderboards
GET    /api/v1/feed
POST   /api/v1/strategies/{strategy_id}/comments
GET    /api/v1/strategies/{strategy_id}/comments
POST   /api/v1/reports
GET    /api/v1/notifications
```

## 16. Security and privacy

- Modern password hashing.
- Secure HTTP-only, same-site browser session cookies where appropriate.
- CSRF protection when required.
- Rate limits for auth, comments, stars, AI and backtest jobs.
- Server-side authorization on every private resource.
- Validate upload type, size, rows, columns and content.
- Store uploads outside executable/static application paths.
- Never execute uploaded files.
- Never execute LLM-generated code.
- Protect against SQL injection, XSS, CSRF, SSRF and path traversal.
- Keep secrets out of source control.
- Least-privilege service accounts.
- Account export/deletion and privacy policy before public launch.
- Moderation, reports and audit logs.
- Retention rules for uploaded market data and user content.
- Respect market-data provider licences.

## 17. Testing and observability

Unit tests:
- DSL validation, indicators, rules, position sizing, P&L, metrics and permissions.

Integration tests:
- PostgreSQL persistence, publishing, fork lineage, data import, queue/worker and backtest persistence.

E2E tests:
- Register/login, import data, create strategy, run backtest, publish, star, fork, profile and leaderboard.

Reliability:
- Idempotency for job creation and sensitive mutations.
- Job timeout/retry policies.
- Clear failure messages.
- Structured logs with request/job IDs.
- Worker health checks.
- Migrations in CI.
- Backup and restore tests.
- Resource limits.
- Monitor queue depth, worker failures, API latency and database saturation.

Definition of done:
- Desktop/mobile usability.
- Loading, empty, error and success states.
- Server-side permissions.
- Validation and tests.
- Useful logs without secrets.
- Updated documentation.
- No critical console errors or backend tracebacks.

## 18. Git workflow and code quality

Suggested monorepo:

```text
liquidity/
  apps/
    web/
    api/
    worker/
  packages/
    strategy-schema/
    shared-types/
  infra/
    docker/
    scripts/
  docs/
  tests/
  .github/
    workflows/
  README.md
  CONTRIBUTING.md
  .env.example
```

Use short-lived feature branches:
- `feat/<short-name>`
- `fix/<short-name>`
- `docs/<short-name>`

Protect `main`. For a small team, trunk-based development may be simpler than maintaining both `main` and `develop`.

PR requirements:
- One logical change per PR.
- Description and test evidence.
- No secrets or private data.
- Format, lint, type-check and tests pass.
- Review migrations and API/schema compatibility.
- Require review for engine/security changes.

Code quality:
- TypeScript strict mode.
- Python type hints.
- Pydantic at API boundaries.
- Small modules with clear responsibilities.
- No giant route files or React components.
- No duplicated business logic.
- No silent exception swallowing.
- No fake success responses.
- No placeholder metrics represented as real results.

## 19. Delivery sequence

### Sprint 0 — Foundation
- Confirm product decisions.
- Repository conventions.
- Docker Compose.
- CI, formatting and linting.
- Initial database/migrations.
- DSL v1 definition.

### Sprint 1 — Identity and repository
- Auth, profiles, strategy CRUD.
- Visibility and permissions.
- Strategy detail page.

### Sprint 2 — Data ingestion
- CSV upload and mapping.
- Validation.
- Dataset metadata and checksums.

### Sprint 3 — Engine
- DSL interpreter.
- Initial indicators and rule evaluation.
- Execution model, costs and sizing.
- Metrics and golden tests.

### Sprint 4 — Backtest UX
- Background jobs.
- Progress/failure states.
- Results, equity curve and trade history.

### Sprint 5 — Collaboration
- Immutable versions.
- Fork and clone.
- Stars, watches and discussions.
- Version history.

### Sprint 6 — Discovery
- Explore search and filters.
- Profiles, follows and activity.
- Community and eligible performance leaderboards.

### Sprint 7 — Hardening
- Security review.
- Performance and abuse tests.
- Responsive UX.
- Documentation, deployment, monitoring and backup validation.

AI follows after the DSL, validation and engine are stable.

## 20. Risks

| Risk | Mitigation |
|---|---|
| Fake/misleading results | Reproducible server-side runs and provenance |
| Overfitting | Out-of-sample and robustness tests |
| Ambiguous SMC definitions | Explicit algorithms and parameters |
| Leaderboard gaming | Eligibility, transparent scoring and audit trail |
| Strategy theft | Licences, attribution and private repositories |
| High compute cost | Queue, quotas, limits and caching |
| Bad market data | Validation and checksums |
| Unsafe AI/code execution | Strict DSL only |
| Excessive scope | Ship a vertical slice first |
| Empty community | Recruit pilot creators; label seeded demo content |

## 21. MVP success criteria

- New user can import supported CSV data.
- User can create and run a supported strategy.
- Identical inputs produce identical results.
- User can publish an immutable strategy version.
- Another user can fork it with parent lineage.
- Public backtests disclose assumptions and provenance.
- Permissions and social actions work correctly.
- Desktop and mobile layouts work.
- No critical security issues remain.

Do not measure success only by registrations or vanity engagement.

---

# 22. Codex master prompt

Paste the following into Codex after placing this file in the repository as `LIQUIDITY_PLAN.md`.

```text
You are the senior software architect and implementation engineer for a product named Liquidity.

Read LIQUIDITY_PLAN.md completely before making changes. Treat it as the product source of truth. If the repository already contains code, inspect it first and preserve working functionality unless a change is necessary and explained.

PRODUCT
Liquidity is a GitHub-like community and research laboratory for trading strategies. Users can create, backtest, version, publish, discover, star, fork and discuss strategies. It initially focuses on forex and gold. It is not a broker, copy-trading service or financial-advice product.

NON-NEGOTIABLE ENGINEERING RULES
1. Do not build the entire product in one uncontrolled pass.
2. First inspect the repository, identify the current stack and report the existing state.
3. Create or update an implementation plan with small, testable milestones.
4. Use a modular monolith initially.
5. Use PostgreSQL as the primary database.
6. Use FastAPI, Python and Pydantic for the backend; Next.js and TypeScript for the frontend unless the existing repository has a sound, documented alternative.
7. Use database migrations. Never silently change schema without a migration.
8. Use a deterministic backtesting engine. Never let the LLM calculate or invent backtest results.
9. Never execute user-uploaded code or LLM-generated Python, JavaScript, shell commands or SQL.
10. AI strategy generation must produce a validated, typed JSON DSL only.
11. Published strategy versions must be immutable.
12. Every backtest must reference an exact strategy version, dataset version/checksum and engine version.
13. Clearly distinguish backtested, paper-traded and broker-verified results.
14. Never use fabricated metrics as real data. Demo data must be labelled as demo data.
15. Do not claim a feature is complete unless it works and has been tested.
16. Do not hide errors with broad exception handling or fake success responses.
17. Never commit credentials, API keys, tokens, private datasets or .env files.
18. Keep the app responsive, accessible and usable on desktop and mobile.
19. Use strict TypeScript and Python type hints.
20. Prefer small, focused modules over giant components or route files.

WORK PROCESS
For each milestone:
A. Inspect relevant files and dependencies.
B. State the objective and files likely to change.
C. Implement the smallest coherent vertical slice.
D. Add or update tests.
E. Run relevant formatters, linters, type checks and tests.
F. Fix failures caused by your changes.
G. Summarize changed files, commands run, test results, known limitations and next milestone.
H. Do not move to the next milestone if a critical test or migration is broken.

Do not ask for approval for routine implementation details. Ask only when a genuinely blocking product decision, credential, external service or destructive operation is required. Never delete existing user data or overwrite important files without explicit confirmation.

INITIAL TASK — AUDIT AND FOUNDATION
Do not attempt to implement all Liquidity features immediately.

First:
1. Inspect repository tree, README, package files, environment examples, current frontend/backend code, database setup and tests.
2. Determine whether the repository is empty, partially implemented or an existing application.
3. Identify current framework versions and compatibility risks.
4. Identify missing requirements from LIQUIDITY_PLAN.md.
5. Create docs/IMPLEMENTATION_PLAN.md with milestones, dependencies and acceptance criteria.
6. Create or update docs/ARCHITECTURE.md with module boundaries and data flow.
7. Create a clear repository structure without needlessly moving existing working files.
8. Add safe local development configuration, including Docker Compose for PostgreSQL and Redis if appropriate.
9. Add .env.example with placeholders only.
10. Add health-check endpoints and minimal frontend/backend integration.
11. Add formatting, linting, type checking and test commands.
12. Ensure secrets and local data are excluded in .gitignore.
13. Run all checks and report results.

Do not implement AI, broker connectivity, live execution, a public leaderboard or a complex strategy engine during this first task.

BACKTESTING SAFETY AND CORRECTNESS
When the project reaches the backtesting milestone:
- Define and version a strict JSON strategy DSL.
- Validate the DSL structurally and semantically.
- Support only explicitly implemented operators.
- Reject unknown operators, invalid parameters and excessive nesting.
- Avoid lookahead bias.
- Document signal timing and fill timing.
- Model spread, commission, slippage and supported costs explicitly.
- Define how a bar touching both stop-loss and take-profit is handled.
- Define pip size, tick size, contract size and currency conversion.
- Store data provenance and checksums.
- Add deterministic golden tests and accounting tests.
- Never treat a frontend-calculated chart or metric as authoritative.

PRODUCT UX
Build a clean, professional and responsive trading research interface.
Primary navigation:
- Explore
- Strategies
- Strategy Lab
- Leaderboard
- Community
- Profile

Prioritize clear hierarchy, consistent spacing, accessible contrast, keyboard navigation, useful loading/error/empty states, proper form validation and labelled charts. Do not add dead buttons or fake interactions.

GIT WORKFLOW
- Use short-lived feature branches.
- Make small commits with meaningful messages.
- Do not rewrite history or force-push unless explicitly asked.
- Do not commit generated build output, local database files, secrets or private user data.
- Keep migrations and tests in the same logical change as a feature.
- Report commands and test outcomes accurately.

QUALITY BAR
Before marking a milestone complete:
- Run backend tests.
- Run frontend tests where present.
- Run lint and type checks.
- Run database migration checks.
- Test the primary user flow.
- Review authorization and validation.
- Review responsive behaviour.
- Check logs for leaked secrets and noisy tracebacks.
- Update documentation.

Start now with the repository audit and foundation only. Return:
1. Existing repository assessment.
2. Architecture recommendation based on what is actually present.
3. Prioritized implementation plan.
4. Risks and blockers.
5. Files changed.
6. Exact test/build commands run and their results.
Do not claim implementation of features that have not been built.
```

## 23. Follow-up prompts for Codex

Run these one at a time after the foundation milestone is stable.

### A. Strategy repository

```text
Implement the Liquidity strategy repository milestone from LIQUIDITY_PLAN.md.

Build strategy CRUD, public/private visibility, profiles, immutable strategy versions, publish flow, strategy detail pages and permission checks. Add database migrations, API schemas, frontend loading/error/empty states and tests.

Published versions must never be mutated. Editing a published strategy must create a draft and publishing it must create a new version. Add tests for authorization, version immutability and concurrent publish behaviour.

Do not implement backtesting or AI in this milestone. Run checks and report exact results.
```

### B. CSV data ingestion

```text
Implement the historical market-data CSV ingestion milestone from LIQUIDITY_PLAN.md.

Support configurable timestamp and OHLCV column mapping, timezone selection, instrument and timeframe metadata, validation preview, duplicate detection, malformed-row handling, gap reporting, file size and row limits, and source-file checksums.

Do not silently fabricate or fill missing prices. Store import metadata and make the data available to the backtest worker through a safe storage abstraction.

Add unit and integration tests for valid files, malformed files, duplicates, timezone handling, missing intervals and OHLC inconsistencies. Do not add live market-data APIs.
```

### C. Backtesting engine

```text
Implement the first deterministic Liquidity backtesting engine milestone.

Read the DSL and architecture documents before coding. Start with a deliberately limited set of operators and indicators. Build a typed, validated strategy DSL interpreter and separate the engine from API routes.

Implement documented signal timing, order fills, position sizing, spread, commission and slippage. Prevent lookahead bias. Define and test stop-loss/take-profit ambiguity when both levels are touched in the same candle.

Every run must record strategy version, dataset checksum, engine version, instrument metadata and assumptions. Add golden tests and accounting tests. Never execute user code or generated code.

Do not add AI or live broker execution. Report unsupported features explicitly rather than pretending they work.
```

### D. GitHub-like social features

```text
Implement Liquidity's community and repository collaboration milestone.

Add stars, forks, watches, follows, comments, activity feed and version/fork lineage. Make actions idempotent where appropriate and enforce server-side authorization.

A fork must reference the exact parent strategy and version, preserve attribution and create an independent editable copy. Add tests for duplicate stars, self-follow rules, private repository access, fork lineage and permission boundaries.

Build responsive UI with real API integration. Do not add fake counters or placeholder interactions.
```

### E. Leaderboards

```text
Implement Liquidity leaderboards using the policies in LIQUIDITY_PLAN.md.

Create separate rankings for community popularity and eligible backtest performance. Do not rank solely by net profit. Make scoring methodology visible and show underlying metrics.

Require eligibility checks, data provenance and reproducibility. Separate backtested, paper-traded and broker-verified labels. Store leaderboard snapshots so previous rankings can be audited.

Add tests for eligibility, ties, missing metrics, suspicious or incomplete runs and ranking reproducibility. Do not fabricate entries.
```

### F. AI strategy builder

```text
Implement the AI strategy assistant as a provider-independent service.

The LLM may only produce a draft matching the approved Liquidity strategy DSL. Validate the response structurally and semantically, reject unsupported operators, show interpreted rules to the user and require user confirmation before saving or running.

The LLM must never execute code, invoke shell commands, access secrets or generate authoritative performance metrics. Backtests must run through the deterministic engine only.

Add timeouts, rate limits, request-size limits, cost controls, safe logging and tests for malformed or malicious model output. Keep the provider API key on the server.
```

## 24. First-release checklist

- [ ] Account creation and authentication work.
- [ ] User profiles work.
- [ ] Public/private strategy permissions work.
- [ ] Strategy versions are immutable.
- [ ] CSV import validates and reports problems.
- [ ] Backtest results are deterministic.
- [ ] Costs and execution assumptions are visible.
- [ ] Users can publish, star and fork strategies.
- [ ] Fork attribution and lineage work.
- [ ] Leaderboards do not misrepresent backtested results.
- [ ] Demo data is labelled.
- [ ] Moderation and reporting work.
- [ ] Responsive layouts and accessibility basics are checked.
- [ ] Backups and recovery are tested.
- [ ] Privacy, licence and platform terms are published.
- [ ] No critical security issues remain.

**Build order:** foundation → identity/repository → data ingestion → deterministic engine → results → forks/community → discovery/leaderboards → AI.

The first goal is not to make Liquidity look like a finished social network. It is to prove that two users can independently reproduce, fork and improve the same strategy without losing its history or misleading each other about performance.
