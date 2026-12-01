# Requirements: MoneyTrack v2.0 Audit Remediation & Workflow Hardening

**Defined:** 2026-11-27
**Core Value:** Financial correctness, strict multi-tenant user isolation, atomic balance ledger integrity, and safe deterministic SMS classification across backend, frontend, and Android mobile platforms.

## v2.0 Requirements

### Backend Financial & Contract Integrity
- [x] **BE-01**: Row-level locks (`FOR UPDATE`) protect bank balance recalculation (`recalculate_account_balance`, `P1`) and cumulative expense refund recording (`record_expense_refund`, `P11`) from concurrent write races.
- [x] **BE-02**: Expense and income mutations (create/update/delete) update ledger rows and linked bank account balances atomically in one database transaction.
- [x] **BE-03**: Weekly report comparisons compare `Date` columns against `datetime.date` objects (PostgreSQL-safe) and eager-load `Expense.expense_type` and `Expense.bank_account` to prevent N+1 queries.
- [x] **BE-04**: Transfer API schemas (`TransferCreate`, `TransferUpdate`, `TransferRead`) support `reference`/`note` aliases alongside `bank_reference`/`description`, duplicate `total_paise` field in `IncomeList` is resolved, `NotificationPreferences` defines explicit `default=2`, and security alert filter accepts both `status` and `status_filter`.
- [x] **BE-05**: Receipt uploads enforce size caps via bounded chunk streaming (`P14`), and backup restore rejects boolean amounts, uses `today_ist()`, and normalizes `IncomeType` keys via `name_key`.

### Backend SMS Ingestion, Types & Deployment
- [x] **SMSB-01**: Ambiguous (`UNKNOWN`) and conflicting (`conflict_review`) SMS ingestions persist `SmsSourceMessage` audit records (`PENDING_REVIEW` / `CONFLICT_REVIEW`) instead of being dropped silently (`P7`).
- [x] **SMSB-02**: SMS ingestion Layer 1B enforces `user_id` scoping on `TransactionEvidence` and linked records, auto-created `BankAccount` uses nested savepoint + `IntegrityError` recovery without premature commit, Layer 3 eliminates N+1 `sms_evidence` loads, and type resolution prefers tenant-owned types before system defaults.
- [x] **SMSB-03**: All static type issues in `backend/app` are resolved so `mypy backend\app` passes with 0 errors.
- [x] **DEP-01**: `backend/Dockerfile` executes `alembic upgrade head` prior to starting `uvicorn`.

### Android SMS Engine, Locking & Sync
- [x] **AND-01**: `SmsPlugin` exposes exact `direction` (`DEBIT`/`CREDIT`/`UNKNOWN`/`PENDING`) in `recordToJson`, accepts user-chosen `direction` in `confirmTransaction`/`updateTransaction`, and rejects confirming `UNKNOWN`/`PENDING` items without an explicit direction choice (`C17`).
- [x] **AND-02**: `TransactionStore` uses companion-object locks for process-wide thread safety (`C23`), recovers safely from malformed JSON queues/settings (`P17`), preserves `max(retryCount)`, and provides `updateSyncOutcome` so `FAILED` states are never overwritten by `READY_TO_SYNC` (`C24`).
- [x] **AND-03**: `SyncWorker` routes backend `status="queued"` to `PENDING_REVIEW` (never `SYNCED`), handles `status="conflict_review"` cleanly without infinite retry loops (`C25`), and parses expense types via `org.json.JSONArray`/`JSONObject` (`P18`).
- [x] **AND-04**: `SmsParser` converts amounts via exact `BigDecimal` minor-unit arithmetic (`P2`) and distinguishes credit reversals (`"reversed back"` / `"reversed to"`) from failed reversal alerts (`P19`).
- [x] **AND-05**: `SmsReceiver` concatenates multipart SMS PDUs (`P16`) and runs `SmsReconciliation.reconcile(...)` before persisting/notifying; `SmsNotificationHelper` sets `VISIBILITY_PRIVATE` on notifications (`P23`).

### Frontend Workflows & API Contracts
- [x] **FE-01**: `api.ts` points JSON backup/restore to v2 `/exports/backup.json` and `/exports/restore`, aligns `testConnection` timeout copy (`25s`), encodes `reportedAt` cleanly, and adds idempotency keys to transfer creation.
- [x] **FE-02**: `TransfersPage` sends client idempotency keys to prevent duplicate transfers on retry/double-click; `IncomePage` uses exact `paiseToAmountInput` instead of float division; frontend API interfaces match backend responses.
- [x] **FE-03**: `SmsReviewPage` & `sms.ts` surface an explicit Income vs Expense selector for ambiguous (`UNKNOWN`) SMS cards and Edit modal, block single/bulk confirmation until direction is explicitly chosen, and disable/hide non-functional native-only SMS controls on web (`C17`, `C48`).
- [x] **FE-04**: `ScannerPage` & `utils/receipt.ts` align accepted file types (`JPEG`/`PNG`/`WebP`) with backend validation, handle canvas `toBlob` errors safely, stop camera streams on unmount, and `ExpenseForm` does not block retries after validation/API errors.
- [x] **FE-05**: `NotificationsPage` updates preference toggles and inputs optimistically with error rollback.

### Testing, Quality & Release Delivery
- [x] **QA-01**: Backend `pytest` tests cover all Phase 1 & Phase 2 fixes (`reversals`, atomic balances, `weekly_report`, `transfers` aliases, `sms_ingest` `UNKNOWN`/`conflict_review`, bounded receipt upload, `/exports/` v2 roundtrip, `security` filter).
- [x] **QA-02**: Android JUnit tests cover `TransactionStore` locking/corrupt JSON/outcome updates, `SyncWorker` `queued`/`conflict_review`/JSON parsing, `SmsParser` `BigDecimal`/reversals, `SmsReceiver` multipart PDU concatenation, and `SmsPlugin` direction handling.
- [x] **QA-03**: Frontend Vitest tests cover `/exports/` v2 backup endpoints, `receipt.ts` MIME validation, `SmsReviewPage` ambiguous direction gating, and transfer idempotency.
- [x] **QA-04**: `mypy backend\app` passes with 0 errors and all modified files pass `ruff check`.
- [x] **REL-01**: Backend full test suite (`pytest backend\tests`) passes 100%.
- [x] **REL-02**: Frontend `typecheck`, `vitest run`, and `vite build` pass 100%.
- [x] **REL-03**: `npx cap copy android` and Android `gradlew test` pass 100%.
- [x] **REL-04**: Android debug APK builds cleanly via `gradlew assembleDebug` and `release/MoneyTrack.apk` is updated cleanly while preserving `backend/data/moneytrack.db`.

### Complete End-to-End Functional Audit (v3.0 Phases 7–17)
- [x] **AUD-01**: Complete feature inventory across Auth, Dashboard, Expenses, Income, Ledger, Budgets, Reports, Categories, Accounts, Notifications, and Settings (Phase 7).
- [x] **AUD-02**: Independent Android & Kotlin SMS automation, permission, idempotency, WorkManager queue, notifications, and lifecycle audit (Phase 8).
- [x] **AUD-03**: Complete backend API endpoint inventory, validation, tenant isolation, PostgreSQL 18 / SQLite integrity, and zero-keepalive cold-start audit (Phase 9).
- [x] **AUD-04**: Independent financial oracle validation across all 20 accounting, boundary, concurrency, transfer, reversal, and refund scenarios (Phase 10).
- [x] **AUD-05**: Interactive browser audit across all desktop (`1280x800`) and mobile (`390x844`) pages, forms, modals, filters, charts, themes, and a11y (Phase 11).
- [x] **AUD-06**: Data export, JSON v1/v2 backup, restore validation, duplicate resilience, and rollback audit on disposable DBs (Phase 12).
- [x] **AUD-07**: Security & privacy audit covering auth/JWT, CORS, SQLi, log hygiene, Android manifest/storage, and dependency checks (Phase 13).
- [x] **AUD-08**: Real-world 9-category feature limitations classification plus end-to-end User Journeys A–L (Phase 14).
- [x] **AUD-09**: Prioritized defect register, root-cause fixes (priority 1–10), and regression tests (Phase 15).
- [x] **AUD-10**: Full regression test execution across backend, frontend, Chrome CDP, PG 18, and Android Gradle unit suites (Phase 16).
- [x] **AUD-11**: Author all 15 reports in `docs/audits/end-to-end/`, close GSD phase summaries/verifications, and issue release readiness verdict (Phase 17).

## Out of Scope

| Feature | Reason |
|---------|--------|
| Neon/PostgreSQL keep-alive worker | Serverless DB auto-suspend must be preserved |
| Auto-posting `UNKNOWN` SMS without user direction | Violates financial invariant #3 |
| Editing applied Alembic migrations | Must never rewrite migration history |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| BE-01, BE-02, BE-03, BE-04, BE-05 | Phase 1 | Pending |
| SMSB-01, SMSB-02, SMSB-03, DEP-01 | Phase 2 | Pending |
| AND-01, AND-02, AND-03, AND-04, AND-05 | Phase 3 | Pending |
| FE-01, FE-02, FE-03, FE-04, FE-05 | Phase 4 | Pending |
| QA-01, QA-02, QA-03, QA-04 | Phase 5 | Pending |
| REL-01, REL-02, REL-03, REL-04 | Phase 6 | Complete |
| AUD-01 | Phase 7 | Complete |
| AUD-02 | Phase 8 | Complete |
| AUD-03 | Phase 9 | Complete |
| AUD-04 | Phase 10 | Complete |
| AUD-05 | Phase 11 | Complete |
| AUD-06 | Phase 12 | Complete |
| AUD-07 | Phase 13 | Complete |
| AUD-08 | Phase 14 | Complete |
| AUD-09 | Phase 15 | Complete |
| AUD-10 | Phase 16 | Complete |
| AUD-11 | Phase 17 | Complete |

**Coverage:**
- v2.0 + v3.0 requirements: 37 total
- Mapped to phases: 37
- Unmapped: 0

---
*Requirements defined: 2026-11-27*
*Last updated: 2026-11-27 after v2.0 initialization*
