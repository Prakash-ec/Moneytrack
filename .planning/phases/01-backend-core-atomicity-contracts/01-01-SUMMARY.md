---
phase: 01-backend-core-atomicity-contracts
plan: 01
subsystem: backend-core
tags: [atomicity, postgresql, pydantic, uploads, exports]
requires: []
provides:
  - Row-locked bank account recalculation and refund guards
  - Atomic ledger/balance single-transaction commits
  - PostgreSQL-safe Date comparisons in weekly report queries
  - Transfer reference/note alias normalization and computed fields
  - Bounded 64 KB chunked upload size enforcement on receipts
affects: [phase-02, phase-05, phase-06]
tech-stack:
  added: []
  patterns: [with_for_update row locking, bounded async chunk streaming, alias model_validator]
key-files:
  created: []
  modified:
    - backend/app/services/bank_accounts.py
    - backend/app/services/reversals.py
    - backend/app/services/expenses.py
    - backend/app/services/incomes.py
    - backend/app/services/weekly_report.py
    - backend/app/schemas/transfer.py
    - backend/app/schemas/income.py
    - backend/app/schemas/notification_log.py
    - backend/app/api/routes/security.py
    - backend/app/api/routes/receipts.py
    - backend/app/services/exports.py
key-decisions:
  - Kept legacy `/api/export/*` v1 routes intact while exposing v2 `/api/exports/*` so existing v1 compatibility tests remain valid.
requirements-completed: [BE-01, BE-02, BE-03, BE-04, BE-05]
completed: 2026-11-27
---

# Phase 01: Backend Core Atomicity & Contracts Summary

**Completed row locking, atomic ledger commits, PostgreSQL-compatible weekly reports, schema contracts, bounded uploads, and backup restore guards.**

## Accomplishments
- Added `.with_for_update()` row locking on `BankAccount` in `backend/app/services/bank_accounts.py` and `Expense` in `backend/app/services/reversals.py`, plus positive refund amount enforcement (`refund_amount_paise <= 0`).
- Updated `backend/app/services/expenses.py` and `backend/app/services/incomes.py` to recalculate account balances with `commit=False` inside the same database transaction before committing.
- Fixed PostgreSQL `Date` comparison in `backend/app/services/weekly_report.py` (`prev_start_date` / `prev_end_date` as `date` objects) and added `joinedload` eager loading for `expense_type` and `bank_account`.
- Normalized `reference`/`note` aliases on `TransferCreate`/`TransferUpdate` and exposed computed fields on `TransferRead` (`backend/app/schemas/transfer.py`), removed duplicate `total_paise` in `backend/app/schemas/income.py`, bounded `max_alerts_per_day` in `backend/app/schemas/notification_log.py`, and accepted both `status` and `status_filter` in `backend/app/api/routes/security.py`.
- Enforced bounded 64 KB chunk streaming up to `MAX_IMAGE_SIZE_BYTES` in `backend/app/api/routes/receipts.py` and hardened bool rejection, `today_ist()`, and income-type key normalization in `backend/app/services/exports.py`.
- Cleaned ruff lint issues across all modified Phase 1 files.

## Verification
- Targeted `pytest` across financial correctness, weekly report, security, restore, receipts, and exports suites passed.
- `mypy backend\app` exited 0 (0 issues across 95 source files) and `ruff check` exited 0 on all modified Phase 1 files.
