# Roadmap: MoneyTrack v2.0 Audit Remediation & Workflow Hardening

## Overview

Systematically resolve every remaining confirmed P0/P1 defect from the OpenCode audit register together with critical cross-layer workflow failures across Backend, Android, and Frontend. Work is structured into 6 sequential verification-gated phases covering backend financial atomicity, SMS ingest & type safety, Android native engine & sync safety, frontend API & UI workflow fixes, regression tests, and release build verification.

## Phases

**Phase Numbering:**
- Integer phases (1–6): Systematic Milestone v2.0 remediation & verification work

- [x] **Phase 1: Backend Financial Atomicity, Concurrency Locks & Schema Contracts** - Row locks, single-transaction ledger/balance mutations, PostgreSQL-safe weekly report queries, transfer/income/notification schema alignment, bounded uploads, and backup restore hardening.
- [x] **Phase 2: Backend SMS Ingestion, Audit Evidence & Deployment Hardening** - Persist ambiguous/conflict SMS evidence, fix Layer 1B tenant isolation and Layer 3 N+1 queries, eliminate all `mypy` errors across `backend/app`, and run migrations in `Dockerfile`.
- [x] **Phase 3: Android SMS Engine, Locking, Sync & Privacy Hardening** - Companion locks and corrupt-JSON recovery in `TransactionStore`, `SyncWorker` status handling (`queued`/`conflict_review`), `SmsPlugin` `UNKNOWN` direction propagation, `BigDecimal` parsing, multipart SMS concatenation, and lockscreen privacy.
- [x] **Phase 4: Frontend API Contracts, Backup v2 & Financial Workflows** - Full v2 `/exports/*` backup/restore wiring, transfer idempotency, explicit Income/Expense direction selector for ambiguous SMS, aligned receipt upload validation, retry-safe forms, and optimistic notification settings.
- [x] **Phase 5: Cross-Layer Regression Tests & Static Quality Gates** - Comprehensive `pytest`, JUnit, and Vitest regression tests covering every v2.0 fix alongside 0 `mypy` errors and clean `ruff` checks on touched code.
- [ ] **Phase 6: Full-Stack Verification, Capacitor Sync & Android APK Release Build** - End-to-end execution of all test suites, TypeScript/Vite production build, Capacitor asset sync, Gradle test suite, and release APK assembly (deferred pending v3.0 Complete E2E Audit release gate).

## Milestone v3.0 Phases — Complete End-to-End Application Functional Audit

- [ ] **Phase 7: Complete Feature Inventory (`AUD-01`)** - Discover and inventory every implemented capability across Authentication, Overview, Expenses, Income, Ledger, Budgets, Reports, Categories, Accounts, Notifications, Settings, Backend, and Android.
- [ ] **Phase 8: Android Application & SMS Automation Audit (`AUD-02`)** - Independently audit Android manifest, lifecycle, SMS permissions, Kotlin parser templates, duplicate/idempotency protections, `TransactionStore`/`SyncWorker` pipeline, notifications, and SDK constraints.
- [ ] **Phase 9: Backend API & Database Integrity Audit (`AUD-03`)** - Inventory and verify every HTTP endpoint, input validation, error handling, multi-tenant isolation, SQLite & disposable PostgreSQL 18 schema integrity, and zero-keepalive cold-start recovery.
- [ ] **Phase 10: Financial Correctness Audit (`AUD-04`)** - Validate 20+ independent financial oracle scenarios (balances, transfers, reversals, refunds, same-amount concurrency, month/year/IST boundaries, integer paise precision).
- [ ] **Phase 11: Frontend UX & Interactive Workflow Audit (`AUD-05`)** - Verify every page, control, modal, filter, chart, dark/light theme, keyboard accessibility, mobile (`390x844`) and desktop (`1280x800`) layout via live Chromium CDP.
- [ ] **Phase 12: Data Export, Backup & Restore Audit (`AUD-06`)** - Verify CSV export, JSON v1/v2 backup & restore roundtrips, duplicate import resilience, atomic rollback on corrupt data, and tenant scoping.
- [ ] **Phase 13: Security & Privacy Audit (`AUD-07`)** - Audit auth/JWT handling, password hashing, CORS, SQLi, log/error hygiene, Android exported components & storage, and dependency vulnerability checks.
- [ ] **Phase 14: Feature Limitations Matrix & User Journeys A–L (`AUD-08`)** - Classify every feature using the 9 real-world capability labels and verify complete User Journeys A through L end-to-end.
- [ ] **Phase 15: Prioritized Defect Register & Remediation (`AUD-09`)** - Triage all newly discovered defects (priority 1–10), implement smallest safe root-cause fixes, and lock in regression tests without touching auth architecture.
- [ ] **Phase 16: Full Regression & Evidence Verification (`AUD-10`)** - Execute complete `pytest`, `mypy`, `ruff`, `tsc`, `vitest`, `vite build`, Chrome CDP, disposable PG 18, and Android `gradlew test` suites cleanly.
- [ ] **Phase 17: End-to-End Audit Documentation & Release Gate (`AUD-11`)** - Author all 15 documents in `docs/audits/end-to-end/`, close GSD summaries/verifications, validate GSD consistency, and issue the final release readiness verdict.

## Phase Details

### Phase 1: Backend Financial Atomicity, Concurrency Locks & Schema Contracts
**Goal**: Eliminate database race conditions, split commits, PostgreSQL type errors, unbounded uploads, and schema contract drops across backend financial services.
**Depends on**: Nothing (first phase of v2.0)
**Requirements**: BE-01, BE-02, BE-03, BE-04, BE-05
**Success Criteria**:
  1. Bank account recalculation and expense refund cumulative checks acquire `FOR UPDATE` row locks (`P1`, `P11`).
  2. Expense and income create/update/delete operations update bank balances atomically before `db.commit()`.
  3. Weekly report service compares `Date` columns with `date` objects and uses `joinedload` to avoid N+1 queries.
  4. Transfer schemas preserve `reference` and `note` aliases; `IncomeList` has no duplicate fields; `NotificationPreferences` sets `default=2`; receipt upload stops at 10MB while streaming (`P14`); `exports.py` rejects `bool` amounts and uses `today_ist()`.
**Plans**: 1 plan

Plans:
- [ ] 01-01: Harden backend concurrency locks, atomic commits, weekly reports, schemas, uploads, and exports

### Phase 2: Backend SMS Ingestion, Audit Evidence & Deployment Hardening
**Goal**: Ensure ambiguous and conflicting SMS messages persist server-side audit evidence, enforce tenant safety across SMS evidence lookups, clear all `mypy` errors across `backend/app`, and run migrations in Docker startup.
**Depends on**: Phase 1
**Requirements**: SMSB-01, SMSB-02, SMSB-03, DEP-01
**Success Criteria**:
  1. `UNKNOWN` and `conflict_review` SMS requests create/reuse `SmsSourceMessage` rows with `PENDING_REVIEW` / `CONFLICT_REVIEW` (`P7`).
  2. Layer 1B scopes `TransactionEvidence` and linked expenses/incomes by `user_id`; auto-created bank accounts flush inside a savepoint (`db.begin_nested()`); Layer 3 avoids N+1 queries.
  3. `backend\.venv\Scripts\python -m mypy backend\app` passes with 0 errors.
  4. `backend/Dockerfile` runs `alembic upgrade head` prior to `uvicorn`.
**Plans**: 1 plan

Plans:
- [ ] 02-01: Harden sms_ingest persistence/tenancy, fix mypy errors across backend/app, and update Dockerfile CMD

### Phase 3: Android SMS Engine, Locking, Sync & Privacy Hardening
**Goal**: Make Android SMS parsing, queuing, reconciliation, Capacitor bridge exposure, and notification display thread-safe, float-free, and strictly aligned with financial invariants.
**Depends on**: Phase 2
**Requirements**: AND-01, AND-02, AND-03, AND-04, AND-05
**Success Criteria**:
  1. `SmsPlugin` exposes `UNKNOWN`/`PENDING` direction honestly, accepts explicit `direction` on confirm/update, and rejects confirming ambiguous items without user direction (`C17`).
  2. `TransactionStore` synchronizes via companion locks (`C23`), recovers cleanly from corrupt JSON (`P17`), preserves `max(retryCount)`, and exposes `updateSyncOutcome` (`C24`).
  3. `SyncWorker` handles `queued` as `PENDING_REVIEW`, marks `conflict_review` failed without infinite retries (`C25`), and parses expense types with `JSONArray` (`P18`).
  4. `SmsParser` uses `BigDecimal` minor-unit conversion (`P2`) and differentiates credit reversals from failed reversals (`P19`).
  5. `SmsReceiver` joins multipart SMS PDUs (`P16`) and runs `SmsReconciliation.reconcile(...)`; `SmsNotificationHelper` uses `VISIBILITY_PRIVATE` (`P23`).
**Plans**: 1 plan

Plans:
- [ ] 03-01: Fix SmsPlugin, TransactionStore, SyncWorker, SmsParser, SmsReceiver, and SmsNotificationHelper

### Phase 4: Frontend API Contracts, Backup v2 & Financial Workflows
**Goal**: Wire frontend Settings backup/restore to full v2 `/exports/*` endpoints, prevent accidental debit posting of ambiguous SMS in UI, add transfer idempotency, align scanner/receipt validation, and polish form/settings resilience.
**Depends on**: Phase 3
**Requirements**: FE-01, FE-02, FE-03, FE-04, FE-05
**Success Criteria**:
  1. Settings JSON backup and restore use `/exports/backup.json` and `/exports/restore` (preserving bank accounts, incomes, transfers, budgets).
  2. `TransfersPage` sends `Idempotency-Key` headers; `IncomePage` formats edit amounts via `paiseToAmountInput`; `api.ts` error copy reflects 25s timeout and clean query strings.
  3. `SmsReviewPage` prompts users to select Expense or Income before confirming `UNKNOWN` SMS cards and Edit dialogs, skips unclarified items in bulk confirm, and gates native-only SMS buttons on web (`C17`, `C48`).
  4. `ScannerPage` & `utils/receipt.ts` match backend MIME support (`JPEG`/`PNG`/`WebP`), handle camera `toBlob` errors, clean up streams on unmount, `ExpenseForm` allows immediate retries after errors, and `NotificationsPage` updates preferences optimistically.
**Plans**: 1 plan

Plans:
- [ ] 04-01: Fix frontend API endpoints, SMS direction UI, Scanner/ExpenseForm/Income/Transfer workflows, and Notifications UX

### Phase 5: Cross-Layer Regression Tests & Static Quality Gates
**Goal**: Lock in every v2.0 fix with dedicated automated tests in backend `pytest`, Android JUnit, and frontend `vitest`, alongside clean static analysis (`mypy` + `ruff`).
**Depends on**: Phase 4
**Requirements**: QA-01, QA-02, QA-03, QA-04
**Success Criteria**:
  1. New backend `pytest` cases pass for reversals, atomic balance commits, weekly reports, transfer aliases, ambiguous SMS `SmsSourceMessage`, bounded receipt uploads, and v2 `/exports/*` roundtrip.
  2. New Android JUnit tests pass for `TransactionStore` locks/corrupt JSON/`updateSyncOutcome`, `SyncWorker` statuses/JSON parsing, `SmsParser` `BigDecimal`/reversals, `SmsReceiver` multipart + reconciliation, and `SmsPlugin` direction helper/validation.
  3. New Frontend Vitest tests pass for v2 backup URLs, `receipt.ts`, `SmsReviewPage` ambiguous direction handling, and transfer idempotency.
  4. `mypy backend\app` passes with 0 errors and all modified backend modules pass `ruff check`.
**Plans**: 1 plan

Plans:
- [ ] 05-01: Add cross-layer regression tests and enforce mypy/ruff static gates

### Phase 6: Full-Stack Verification, Capacitor Sync & Android APK Release Build
**Goal**: Execute the complete end-to-end verification matrix across all three stacks, regenerate Capacitor Android bundle assets, assemble the debug APK deliverable, and close out GSD verification records.
**Depends on**: Phase 5
**Requirements**: REL-01, REL-02, REL-03, REL-04
**Success Criteria**:
  1. `backend\.venv\Scripts\python -m pytest backend\tests -q` passes 100%.
  2. `npm --prefix frontend run typecheck`, `npm --prefix frontend run test`, and `npm --prefix frontend run build` pass 100%.
  3. `npx cap copy android`, `gradlew.bat test`, and `gradlew.bat assembleDebug` pass 100% and `release/MoneyTrack.apk` reflects the built APK.
  4. Every phase has passing `*-SUMMARY.md` and `*-VERIFICATION.md` artifacts with `gsd-sdk query validate.consistency` clean.
**Plans**: 1 plan

Plans:
- [ ] 06-01: Execute full verification suite, sync Capacitor, build debug APK, and finalize GSD verification

### Phase 7: Complete Feature Inventory (`AUD-01`)
**Goal**: Map every real endpoint, React route/component, database table, and Android module to functional user journeys across Domains A–K.
**Depends on**: Phase 5 (v2.0 codebase baseline)
**Requirements**: AUD-01
**Plans**: 1 plan
- [x] 07-01: Audit and inventory all features across Backend, Frontend, and Android

### Phase 8: Android Application & SMS Automation Audit (`AUD-02`)
**Goal**: Inspect Kotlin SMS receiver, parser templates, `TransactionStore` locks, `SyncWorker`, `SmsPlugin`, notifications, and SDK/device constraints.
**Depends on**: Phase 7
**Requirements**: AUD-02
**Plans**: 1 plan
- [x] 08-01: Audit Android launch/lifecycle, SMS permissions, parser, idempotency, WorkManager queue, and notifications

### Phase 9: Backend API & Database Integrity Audit (`AUD-03`)
**Goal**: Verify every endpoint schema/auth/error path, multi-tenant isolation, SQLite & PostgreSQL 18 constraints/migrations, and zero-keepalive cold-start recovery.
**Depends on**: Phase 7
**Requirements**: AUD-03
**Plans**: 1 plan
- [x] 09-01: Audit all backend API routers, tenant isolation, PostgreSQL 18 migrations, and cold-start behavior

### Phase 10: Financial Correctness Audit (`AUD-04`)
**Goal**: Verify integer-paise arithmetic, opening/closing balance equations, transfers, reversals, refunds, same-amount concurrency, and IST/date boundaries against independent oracles.
**Depends on**: Phase 9
**Requirements**: AUD-04
**Plans**: 1 plan
- [x] 10-01: Build and run independent financial correctness oracle test scenarios

### Phase 11: Frontend UX & Interactive Workflow Audit (`AUD-05`)
**Goal**: Test every page, button, form, modal, filter, chart, theme, keyboard flow, and mobile/desktop viewport in live headless Chromium.
**Depends on**: Phase 7, Phase 9
**Requirements**: AUD-05
**Plans**: 1 plan
- [x] 11-01: Execute interactive browser verification across desktop 1280x800 and mobile 390x844

### Phase 12: Data Export, Backup & Restore Audit (`AUD-06`)
**Goal**: Test CSV export, JSON v1/v2 backups, duplicate/corrupt restore handling, rollback safety, and strict user ownership.
**Depends on**: Phase 9, Phase 10
**Requirements**: AUD-06
**Plans**: 1 plan
- [x] 12-01: Verify export, backup, restore, and rollback correctness on disposable DBs

### Phase 13: Security & Privacy Audit (`AUD-07`)
**Goal**: Audit authentication, JWTs, password hashing, CORS, SQLi, log/error hygiene, Android manifest/storage, and dependency vulnerabilities.
**Depends on**: Phase 8, Phase 9, Phase 12
**Requirements**: AUD-07
**Plans**: 1 plan
- [x] 13-01: Run security, privacy, Android component, and dependency vulnerability audit

### Phase 14: Feature Limitations Matrix & User Journeys A–L (`AUD-08`)
**Goal**: Classify every feature across the 9 real-world capability labels and execute end-to-end Journeys A–L.
**Depends on**: Phase 8, Phase 10, Phase 11, Phase 12, Phase 13
**Requirements**: AUD-08
**Plans**: 1 plan
- [x] 14-01: Execute Journeys A–L and build the 9-category Feature Limitations matrix

### Phase 15: Prioritized Defect Register & Remediation (`AUD-09`)
**Goal**: Triage every confirmed defect in priority order 1–10, fix root causes cleanly, and add regression tests.
**Depends on**: Phase 14
**Requirements**: AUD-09
**Plans**: 1 plan
- [x] 15-01: Triage, fix confirmed defects in priority order, and add regression tests

### Phase 16: Full Regression & Evidence Verification (`AUD-10`)
**Goal**: Re-run the complete verification matrix across backend, frontend, Chromium, PostgreSQL 18, and Android unit suites after all fixes.
**Depends on**: Phase 15
**Requirements**: AUD-10
**Plans**: 1 plan
- [x] 16-01: Re-run full automated, PG18, Chrome CDP, and Android verification suites

### Phase 17: End-to-End Audit Documentation & Release Gate (`AUD-11`)
**Goal**: Generate all 15 audit files in `docs/audits/end-to-end/`, close GSD phase summaries/verifications, and deliver final APK release verdict.
**Depends on**: Phase 16
**Requirements**: AUD-11
**Plans**: 1 plan
- [x] 17-01: Write all 15 docs/audits/end-to-end/ reports and finalize GSD consistency

## Progress

**Execution Order:**
Phases execute in numeric order: 1 -> 2 -> 3 -> 4 -> 5 -> (6 held for APK) -> 7 -> 8 -> 9 -> 10 -> 11 -> 12 -> 13 -> 14 -> 15 -> 16 -> 17

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Backend Financial Atomicity, Concurrency Locks & Schema Contracts | 1/1 | Complete | 2026-11-27 |
| 2. Backend SMS Ingestion, Audit Evidence & Deployment Hardening | 1/1 | Complete | 2026-11-27 |
| 3. Android SMS Engine, Locking, Sync & Privacy Hardening | 1/1 | Complete | 2026-11-27 |
| 4. Frontend API Contracts, Backup v2 & Financial Workflows | 1/1 | Complete | 2026-11-27 |
| 5. Cross-Layer Regression Tests & Static Quality Gates | 1/1 | Complete | 2026-11-27 |
| 6. Full-Stack Verification, Capacitor Sync & Android APK Release Build | 1/1 | Complete | 2026-12-01 |
| 7. Complete Feature Inventory | 1/1 | Complete | 2026-12-01 |
| 8. Android Application & SMS Automation Audit | 1/1 | Complete | 2026-12-01 |
| 9. Backend API & Database Integrity Audit | 1/1 | Complete | 2026-12-01 |
| 10. Financial Correctness Audit | 1/1 | Complete | 2026-12-01 |
| 11. Frontend UX & Interactive Workflow Audit | 1/1 | Complete | 2026-12-01 |
| 12. Data Export, Backup & Restore Audit | 1/1 | Complete | 2026-12-01 |
| 13. Security & Privacy Audit | 1/1 | Complete | 2026-12-01 |
| 14. Feature Limitations Matrix & User Journeys A–L | 1/1 | Complete | 2026-12-01 |
| 15. Prioritized Defect Register & Remediation | 1/1 | Complete | 2026-12-01 |
| 16. Full Regression & Evidence Verification | 1/1 | Complete | 2026-12-01 |
| 17. End-to-End Audit Documentation & Release Gate | 1/1 | Complete | 2026-12-01 |
