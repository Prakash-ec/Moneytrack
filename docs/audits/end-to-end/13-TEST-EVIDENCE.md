# MoneyTrack — Complete Regression & Verification Evidence (`Phase 16`)

**Verification Date:** 2026-12-01  
**Policy:** Every check below was executed cleanly after the final Phase 15 code edits; no results are extrapolated.

## Verification Matrix

| Layer / Check | Exact Command | Observed Output | Status |
|---|---|---|---|
| **Backend Test Suite** | `backend\.venv\Scripts\python -m pytest backend\tests -q --tb=short` | `260` test items (`[100%]`, 0 failures, exit code `0`) including `test_financial_oracle_e2e.py`, `test_backup_restore_e2e.py`, `test_user_journeys_e2e.py`, `test_post_restructuring_validation.py` | **PASS** |
| **Backend Static Types** | `backend\.venv\Scripts\python -m mypy backend\app` | `Success: no issues found in 95 source files` | **PASS** |
| **Backend Lint (Touched Files)** | `backend\.venv\Scripts\python -m ruff check <17 Phase 15 files>` | `All checks passed!` (Note: `266` pre-existing warnings exist on untouched legacy files under `ruff check backend`) | **PASS (Scoped)** |
| **Disposable PostgreSQL 18** | `backend\.venv\Scripts\python ...\validate_postgres18.py` | `current_revision_after_upgrade: "0015_tenant_inc_tr_idemp (head)"`, schema checks `PASS`, downgrade `0014` + re-upgrade `PASS`, warm `/health` median `5.31 ms`, warm dashboard median `26.68 ms`, cold `pg_ctl restart` recovery `202.14 ms`, `overall: "PASS"` | **PASS** |
| **Frontend Typecheck** | `npm --prefix frontend run typecheck` | `tsc --noEmit` exited `0` (`0` errors) | **PASS** |
| **Frontend Unit Tests** | `npm --prefix frontend run test` | `10` files, `86` tests passed (`924ms`) | **PASS** |
| **Frontend Prod Build** | `npm --prefix frontend run build` | `vite build` succeeded (`2756` modules, `7.18s`) | **PASS** |
| **Chrome CDP Browser Audit** | `node ...\run_phase11_interactive_audit.mjs` | `11` desktop (`1280x800`) & `7` mobile (`390x844`) routes `overflowPx <= 0`, `consoleErrors: []`, `failedRequests: []`, `modalDialogAndEscape` pass, `commandPaletteHasDialogRole: true`, `themeSwitchWorks: true` | **PASS** |
| **Android Unit & APK Build** | `cd android && gradlew.bat test && gradlew.bat assembleDebug` | Both `test` (`BUILD SUCCESSFUL`, `151` tasks) & `assembleDebug` (`BUILD SUCCESSFUL`, `128` tasks) passed; `release/MoneyTrack.apk` (`7,308,287` bytes, SHA-256 `BD4F0A701FDCC8CF6BC93C4FE39011698838558F027C853F758F183BED0BE8BD`) verified via `apksigner.bat` | **PASS** |
| **Python SAST & CVEs** | `bandit -r backend\app -ll` / `pip_audit` | `0` High / `1` Medium (`B104` `host="0.0.0.0"`); `0` Python vulnerabilities across `80` packages | **PASS** |
| **NPM Prod Dependency Audit** | `npm --prefix frontend audit --omit=dev --json` | `9` advisories (`1` critical `cross-spawn`, `3` high `react-router`/`react-router-dom`/`zod`, `5` moderate) | **WARN (Tracked)** |
| **Physical Android Device** | `adb.exe devices` | `0` physical devices / emulators attached | **NOT TESTED** |
| **GSD Roadmap Consistency** | `node "...gsd-tools.cjs" validate consistency` | `{"passed": true, "errors": []}` | **PASS** |
