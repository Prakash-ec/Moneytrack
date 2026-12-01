---
phase: 02-backend-sms-ingest-deploy-types
plan: 01
subsystem: backend-sms-and-typing
tags: [sms-ingest, tenancy, savepoint, mypy, dockerfile]
requires:
  - phase: 01-backend-core-atomicity-contracts
provides:
  - Server-side SmsSourceMessage persistence for PENDING_REVIEW and CONFLICT_REVIEW
  - Strict tenant scoping on Layer 1B TransactionEvidence and linked entries
  - Savepoint-protected auto-bank creation and N+1 eager loading
  - Zero mypy errors across all 95 backend source files
  - Dockerfile startup migration execution (`alembic upgrade head`)
affects: [phase-03, phase-05, phase-06]
tech-stack:
  added: []
  patterns: [nested savepoint with IntegrityError fallback, tenant-first lookup]
key-files:
  created: []
  modified:
    - backend/app/services/sms_ingest.py
    - backend/app/services/expense_types.py
    - backend/app/services/type_learnings.py
    - backend/app/services/receipt_parser.py
    - backend/app/services/receipt_text.py
    - backend/app/schemas/expense.py
    - backend/app/schemas/bank_account.py
    - backend/app/schemas/cashflow.py
    - backend/app/api/routes/health.py
    - backend/app/core/config.py
    - backend/Dockerfile
key-decisions:
  - Kept ambiguous UNKNOWN SMS ingest quarantined as `PENDING_REVIEW` (`status="queued"`) without ledger creation.
requirements-completed: [SMSB-01, SMSB-02, SMSB-03, DEP-01]
completed: 2026-11-27
---

# Phase 02: Backend SMS Ingest, Deploy & Typing Summary

**Hardened server-side SMS audit evidence persistence, tenant isolation, savepoint atomicity, Dockerfile migrations, and cleared all mypy errors across `backend/app`.**

## Accomplishments
- Updated `backend/app/services/sms_ingest.py` so `UNKNOWN` direction and `conflict_review` SMS ingest calls persist `SmsSourceMessage` (`PENDING_REVIEW` / `CONFLICT_REVIEW`) before returning.
- Enforced `user_id` scoping in Layer 1B `TransactionEvidence` and linked `Expense`/`Income` lookups, switched auto-created `BankAccount` to `with db.begin_nested()`, eager-loaded `sms_evidence` in Layer 3, preferred tenant-owned categories over system defaults, and used single-transaction balance recalculation.
- Resolved all mypy type issues across `backend/app` (0 errors in 95 source files) and cleaned ruff checks on all touched files.
- Updated `backend/Dockerfile` startup command to run `alembic upgrade head` prior to launching `uvicorn`.

## Verification
- `backend\.venv\Scripts\python -m mypy backend\app` -> `Success: no issues found in 95 source files`.
- `backend\.venv\Scripts\python -m ruff check <all phase 1 & 2 files>` -> `All checks passed!`.
- `backend\.venv\Scripts\python -m pytest backend\tests\test_receipt_parser.py ... -q` -> passed.
