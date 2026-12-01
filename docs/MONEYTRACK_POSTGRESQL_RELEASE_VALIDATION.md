# MoneyTrack PostgreSQL Validation and Release Gate

Validation executed against workspace branch `main` (base commit `dc6a58bbd2ee9970479f5b79f0be1dcdc5e54e67` plus restructuring & validation edits), using an **isolated disposable PostgreSQL 18 cluster** (`127.0.0.1:5439`, database `moneytrack_pg_test`) alongside local preview and unit suites. Production Neon and Aiven databases were **not touched or modified**.

---

## Release Gate Matrix

| Gate / Area | Classification | Evidence & Findings |
|---|---|---|
| 1. Workspace & git hygiene | **PASS** | `main` branch inspected (`git status --short`); all restructuring/doc changes intact cleanly; no `.env` secrets or Neon data touched; `.github/workflows/keep_alive.yml` absent; client keep-alive verified no-op in Vitest. |
| 2. Migration `0013_tenancy_constraints` on PostgreSQL 18 | **PASS (after fix)** | **Initial FAIL caught on PG 18**: `_drop_single_column_uniques` dropped `user_preferences_key_key` via `drop_constraint`, then attempted `DROP INDEX user_preferences_key_key`, raising `psycopg2.errors.UndefinedObject`. Fixed by tracking `dropped_constraints` so PostgreSQL backing indexes are not dropped twice. Re-tested `0001 -> 0014` cleanly (`8674.56 ms`). |
| 3. Migration `0014_identities_and_indexes` & rollback | **PASS** | Created `user_external_identities` (`uq_user_external_identity_provider_uid`, FK `users.id ON DELETE CASCADE`) and indexes `ix_expenses_user_date`, `ix_incomes_user_date`, `ix_security_alerts_user_status`, `ix_notification_logs_user_read`. Verified `downgrade 0013_tenancy_constraints` -> `upgrade head` preserved existing User A financial records untouched. |
| 4. PostgreSQL idle recovery & connection handling | **PASS (local PG 18)** | After `pg_ctl restart -m fast` simulating connection termination/suspend, first `GET /api/analytics/dashboard` recovered automatically via `pool_pre_ping=True` in **`297.99 ms`**. 0-DB `GET /health` median **`10.52 ms`**; `pg_stat_activity` showed `1` active connection. |
| 5. Live Render / Aiven / Neon DB cold-start & TLS check | **REQUIRES PRODUCTION APPROVAL** | Deliberately not executed against live Neon (suspended) or fresh Aiven DB (`sslmode=require` & network RTT unverified against live cloud host). |
| 6. Authentication & tenancy isolation | **PASS** | Verified on both SQLite & PG 18: local JWT registration/login, expired JWT `401`, invalid signature `401`, `FirebaseAuthProviderStub` fail-closed (`None`), `UserExternalIdentity` mapping, and cross-user isolation on expenses, incomes, transfers, budgets, income-types, analytics, and CSV/JSON exports. |
| 7. Financial correctness & precision | **PASS** | Verified integer-paise arithmetic, `recalculate_account_balance` `opening_balance_date` window, transfers invariance (`total_bank_balance_paise` preserved), deletions, expense/income reversals, date boundaries, and `Idempotency-Key` replay (`X-Idempotent-Replay: true`). |
| 8. Frontend static & runtime checks (desktop + mobile) | **PASS** | `tsc --noEmit` (`0` errors), `vitest` (`9` files / `69` tests), Vite production build (`2310` modules, `23.86s`), Chrome CDP across 11 desktop (`1280x800`) and 5 mobile (`390x844`) routes (`0` console errors, `0` failed requests, `overflowPx <= 0`), plus simulated `503` suspended-DB shell check. |
| 9. Expense form modal Escape / `role="dialog"` a11y | **FAIL (Minor)** | Chrome CDP reported `modalOpened: true` yet `dialogVisible: false` (`[role="dialog"]` missing or portal structure mismatch) and `closedOnEscape: false` when pressing `Escape` after opening `Add expense`. Does not block ledger correctness, logged as UI accessibility follow-up. |
| 10. Backend `pytest` full suite | **PASS** | `backend\.venv\Scripts\python -m pytest backend\tests --tb=short`: **248 passed**, 0 failed (1 Starlette deprecation warning). |
| 11. Backend lint (`ruff`) | **PASS (modified)** / **FAIL (legacy repo-wide)** | Ruff passes cleanly (`All checks passed!`) across all 16 modified/new backend modules and migrations. Untouched legacy files/tests contain pre-existing Ruff/mypy findings not introduced by this release. |
| 12. Android unit tests vs APK build | **PASS (unit tests)** / **NOT TESTED (APK / device)** | `cd android && gradlew.bat test` succeeded (`BUILD SUCCESSFUL`). APK build (`assembleDebug` / `assembleRelease`) and live WebView Android device testing intentionally deferred per request. |
| 13. Production migration, deploy & `git push` | **REQUIRES PRODUCTION APPROVAL** | Held per instructions until target Aiven/Render environment is active and explicitly approved. |

---

## Disposable PostgreSQL 18 Measured Summary

- Cluster bootstrap (`initdb` + start + `CREATE DATABASE`): `11378.82 ms`
- Full Alembic `upgrade head` (`0001` through `0014`): `8674.56 ms` -> `0014_identities_and_indexes (head)`
- Warm `GET /health` (0-DB liveness, 10 samples): median `10.52 ms` (`min=7.21 ms`, `max=112.05 ms`)
- Warm `GET /api/analytics/dashboard` (10 samples): median `49.8 ms` (`min=45.6 ms`, `max=55.19 ms`)
- Warm `GET /api/expenses` (10 samples): median `22.43 ms` (`min=19.54 ms`, `max=37.73 ms`)
- Post-restart (`pg_ctl restart -m fast`) first request recovery: `297.99 ms`
- `pg_stat_activity` active connection count: `1`

---

## Exact Remaining Steps to Release MoneyTrack Safely

1. **Review & stage changes** cleanly (`git status`, exclude or clean temporary Gradle build intermediates in `node_modules/@capacitor/android/...` and `.claude/` if untracked/local-only).
2. **Set target production `DATABASE_URL`** (fresh Aiven PostgreSQL `sslmode=require` URI + strong `SECRET_KEY`) in Render backend service environment variables (leaving old Neon untouched).
3. **Verify `render.yaml` runtime**: Confirm Render executes `cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT` (note `backend/Dockerfile` starts `uvicorn` directly if switching to Docker runtime).
4. **Push branch to `origin main`** (`git push origin main`) and monitor Render backend build & migration `0001..0014` logs plus `moneytrack-frontend` static build.
5. **Post-deploy smoke check**: Verify `GET /health`, `GET /api/auth/provider`, user registration/login, `/`, `/budgets`, `/analytics`, `/expense-types`, and `/settings` against live Render + Aiven.
6. **Build & verify Android APK** once backend URL is verified live (`cd android && gradlew.bat assembleDebug` / signed release APK) and test real SMS/sync on device.
7. **(Optional follow-up)**: Add `role="dialog"` and `Escape` key handler to the expense dialog overlay so keyboard dismissal passes cleanly.
