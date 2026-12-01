# MoneyTrack — Real-World Feature Limitations Matrix (`Phase 14`)

**Audit Date:** 2026-12-01  
**Purpose:** Honest capability classification across all major application modules so release stakeholders know exact operational boundaries.

| Feature / Workflow | Classification | Evidence & Operational Boundary |
|---|---|---|
| Email/Password Registration & JWT Login | **Fully Working** | Multi-user auth, UTF-8 `<= 72B` validation, isolated accounts verified on SQLite, PG 18, and Chromium. |
| Firebase Auth Integration | **Configured / Stubbed (Future-Ready)** | `GET /api/auth/provider` & `user_external_identities` exist cleanly, while live Firebase SDK login stays disabled intentionally until configured. |
| Manual Expense, Income & Ledger CRUD | **Fully Working** | Atomic single-transaction DB updates, row-locked balance recalc, idempotency keys, search/filter/pagination verified. |
| Internal Account Transfers | **Fully Working** | Pair-sorted row locks prevent deadlocks; zero impact on gross income/expense KPIs. |
| Reversals & Refunds | **Partially Working / Manual Review Flow** | Transaction reversals/refunds track cleanly in backend ledger (`test_financial_oracle_e2e.py`), though complex multi-split bank partial refunds require manual entry. |
| Monthly & Category Budgets | **Fully Working** | Create/edit/delete/month scoping, overspend negative remaining computation, multi-user isolation verified. |
| Analytics, Cashflow & Weekly Reports | **Fully Working** | Dashboard, cashflow, trends (`parseISODate` UTC fix), income-type aggregation, and `divide_round` weekly summary verified. |
| CSV Export & JSON v2 Backup / Restore | **Fully Working** | Checksummed v2 backup, duplicate-amount preservation inside single restore, empty-mask account restore fix, atomic corrupt-payload rollback verified. |
| Offline Web Expense Queue (`offlineQueue.ts`) | **Fully Working (Local Storage Scoped)** | Queues manual expenses offline per `user_id` and syncs once per online session without infinite retry loops; cleared if user clears browser site data. |
| Receipt OCR Scanner (`ScannerPage.tsx`, `groq_vision.py`) | **Partially Working / Environment Dependent** | Regex text parser works locally (`ocr.py`/`receipt_parser.py`); image vision extraction requires `GROQ_API_KEY` env var (fails gracefully with manual fallback if unset). |
| Android Real-Time Bank SMS Parsing (`SmsParser.kt`) | **Working in Unit Tests / Device Unverified** | `122` debug+release Kotlin JUnit tests verify Indian bank formats (HDFC/ICICI/SBI/Axis/SDCCB/JioPay), credit card debits, and non-financial quarantine; physical carrier delivery unverified (`adb devices` = 0). |
| Regional / Unseen Bank SMS Formats | **Manual Intervention Required** | Unrecognized sender/phrasing or ambiguous direction (`UNKNOWN`) intentionally routes to `PENDING_REVIEW` (`AMBIGUOUS_REVIEW`) rather than guessing debit/credit. |
| Web Simulated Historical SMS Import (`SmsReviewPage.tsx`) | **Preview / Simulation Only (Non-Native)** | On web browsers without Capacitor Android runtime, sample SMS rows stay local in browser state (`sim-*` never posted to real backend ledger). |
| Background Database Auto-Suspend / Cold Start | **Working Without Keep-Alive** | `KEEP_ALIVE_ENABLED=false` verified; PostgreSQL 18 `pg_ctl restart` cold-start recovery measured at `202.14 ms`. |
| Production Render / Aiven Deployment & Final APK | **Intentionally Deferred** | Held pending user sign-off per audit scope (`git push`, Render deploy, `gradlew assembleDebug`/`assembleRelease` not executed). |
