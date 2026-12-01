# MoneyTrack Final Release Checklist

Scope distinction: **Local preview checks** ran against an isolated SQLite preview server (`127.0.0.1:8000`) + Vite dev server (`127.0.0.1:5173`); **disposable PostgreSQL 18 checks** ran against an isolated local PostgreSQL 18 cluster (`127.0.0.1:5439`); **unit/integration tests** ran via `pytest`, `vitest`, and Gradle; **live Render / Aiven / Neon production actions and Android APK builds were intentionally withheld** pending approval.

## 1. Features Visually Verified

- **Local Preview Web UI (`http://127.0.0.1:5173/`, Antigravity Browser + Chrome CDP)**:
  - Desktop (`1280x800`) and Mobile (`390x844`): Overview (`/`), Budgets (`/budgets`), Transactions (`/transactions`), Reports (`/analytics`), Accounts (`/bank-accounts`), Categories (`/expense-types`), Settings (`/settings`), Notifications (`/notifications`), Security (`/security`), SMS Review (`/sms-review`), Transfers (`/transfers`).
  - Verified desktop tabs stay single-line (`Category breakdown`, `Spending trends`, `Weekly report`), payment mode labels are capitalized (`UPI / QR`, `Debit card`, `Bank transfer`), income category counts display leading `0 entries` / `1 entry` accurately, `"Simulate review SMS"` button is absent from `/sms-review`, and zero horizontal overflow occurs on all 11 desktop routes (`overflowPx <= 0`) and 5 tested mobile routes (`overflowPx = 0`).

## 2. Features Functionally Tested

- **Chrome CDP Interactive Audit (`run_chrome_cdp_audit.mjs`)**:
  - Login flow (`/login` -> `/`), Overview live balances (`₹1,80,291.00`, `+₹74,371.00` net, `10` expenses `₹13,129.00`), Add Expense modal open trigger, Categories tab switcher (`Expense categories` ↔ `Income categories` with live `Salary` `1 entry · ₹75,000.00` & `Freelance` `1 entry · ₹12,500.00`), Settings dynamic provider status (`Email & password (JWT) · Firebase config: not configured · Linked: local`, badge `JWT active`, `Local SQLite`), and simulated HTTP `503` DB suspension keeping the Overview/Navigation shell mounted without redirecting to `/login` or showing `NaN`.
- **Automated Regression Tests (`test_post_restructuring_validation.py`, `auditRegressions.test.ts`)**:
  - Budget create, edit (upsert), delete (`204`/`404`), category limits, expense update/delete recalculation, overspend (`120.0%`, negative remaining), empty budget state, month isolation, and validation errors (`422` on `0` paise).
  - Income types date filtering (`start_date`/`end_date`, `400` on invalid range), deleted & reversed income exclusion, zero-entry categories, and frontend non-silent error propagation (`listIncomeTypes` rejects on HTTP `500` rather than displaying zero).

## 3. Financial Calculations Verified

- Verified integer-paise arithmetic end-to-end across SQLite and PostgreSQL 18:
  - Opening balances + date-filtered incomes - date-filtered expenses + transfers_in - transfers_out (`recalculate_account_balance` uses `date >= account.opening_balance_date`).
  - Confirmed why initial preview seed showed `₹1,05,435.00` (`84,52,000 + 21,40,000 - 48,500` when `opening_balance_date` defaulted to `today`), and with `opening_balance_date` set to month start: `84,52,000 + 21,40,000 + 75,00,000 + 12,50,000 - 13,12,900 = 1,80,29,100 paise` (`₹1,80,291.00`) and net cashflow `+₹74,371.00`.
  - Transfers rebalance account totals symmetrically without altering `cashflow.total_income_paise`, `cashflow.total_expense_paise`, or `consolidated_balance_paise`.
  - Duplicate SMS/API writes with `Idempotency-Key` return `X-Idempotent-Replay: true` without duplicate debit rows.

## 4. API Tests Completed

- **Backend `pytest` suite (`backend\.venv\Scripts\python -m pytest backend\tests --tb=short`)**: **248 passed**, 0 failed (1 Starlette `httpx` deprecation warning).
- **Frontend `vitest` suite (`npm --prefix frontend run test`)**: **9 test files passed, 69 tests passed**.
- **Disposable PostgreSQL 18 integration checks (`validate_postgres18.py`)**: Passed schema inspection, upgrade `0001..0014`, downgrade `0014 -> 0013` & re-upgrade preserving existing data, multi-user API assertions, expired/invalid JWT `401` checks, idempotent replay, and transfer math.

## 5. Database Cold-Start Results

- **Disposable PostgreSQL 18.x cluster (`127.0.0.1:5439`)**:
  - `GET /health` liveness performs 0 DB queries (active DB connections in `pg_stat_activity` verified `= 1`).
  - After `pg_ctl restart -m fast` simulating idle/connection drop, the first live `GET /api/analytics/dashboard` request recovered automatically via `pool_pre_ping=True` in **`297.99 ms`**.
  - Live Render / Aiven / Neon production cold-start timings remain **not tested** until deployment approval.

## 6. Warm Request Performance Measurements

Measured against disposable PostgreSQL 18 (`10` samples via `TestClient`):
- `GET /health` (0-DB liveness): median **`10.52 ms`** (`min=7.21 ms`, `max=112.05 ms`)
- `GET /api/analytics/dashboard` (consolidated): median **`49.8 ms`** (`min=45.6 ms`, `max=55.19 ms`)
- `GET /api/expenses` (paginated): median **`22.43 ms`** (`min=19.54 ms`, `max=37.73 ms`)

## 7. Security & Tenant-Isolation Results

- Multi-user isolation verified on both SQLite and PostgreSQL 18 across `/expenses/{id}`, `/incomes/{id}`, `/transfers/{id}`, `/budgets`, `/budgets/summary`, `/income-types`, `/analytics/summary`, `/analytics/dashboard`, `/export/expenses.csv`, and `/export/backup.json`.
- Expired JWT tokens, malformed JWT signatures, and unverified Firebase tokens via `FirebaseAuthProviderStub` all rejected fail-closed.
- Zero keep-alive DB pings (`KEEP_ALIVE_ENABLED=false`, client `keepAlive.ts` verified no-op in Vitest, `.github/workflows/keep_alive.yml` deleted).

## 8. Android Compatibility Results

- **Android Gradle unit tests (`cd android && gradlew.bat test`)**: **BUILD SUCCESSFUL** (151 actionable tasks: 5 executed, 146 up-to-date, exit code 0).
- `TransactionStore.DEFAULT_PRODUCTION_BACKEND_URL` points to `https://moneytrack-backend-g5is.onrender.com`; `SyncWorker.buildEndpointUrl` normalization tests pass.
- APK build (`assembleDebug` / `assembleRelease`) and live WebView testing on an Android device/emulator were **not executed** in this gate per request.

## 9. Remaining Defects / Findings

1. **Modal `Escape` / `[role="dialog"]` check in Chrome CDP**: Clicking `Add expense` triggered `modalOpened: true`, but `document.querySelector("[role=dialog]")` returned `false` and `Escape` did not dismiss it in the CDP check — modal accessibility attributes and keyboard dismissal on the expense form should be audited before future UI polish.
2. **Legacy lint/type baseline**: Ruff passes cleanly on all 16 modified/added backend modules & migrations (`All checks passed!`), while full-repo `ruff` / `mypy` still reports pre-existing findings in untouched legacy files/tests.
3. **Production Dockerfile migration command**: `render.yaml` sets `startCommand: "cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT"`, whereas `backend/Dockerfile` starts `uvicorn` directly without `alembic upgrade head`. Confirm whether deployment uses Render Python runtime (`render.yaml`) or Docker image before release.

## 10. Production Deployment Readiness

- **Code, migrations (`0001..0014`), backend (`248 passed`), frontend (`69 passed`, `tsc` clean, Vite build clean), and Android unit tests**: Ready (critical PostgreSQL bug in `0013_tenancy_constraints.py` fixed and verified on PostgreSQL 18).
- **Pending Production Approval**: Provision/verify target Aiven/Render `DATABASE_URL`, run `alembic upgrade head` against target DB, `git push origin main`, smoke test Render production endpoints, and cut Android APK build.
