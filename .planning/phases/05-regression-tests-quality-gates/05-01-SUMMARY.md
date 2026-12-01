---
phase: 05-regression-tests-quality-gates
plan: 01
subsystem: qa-regression-suites
tags: [pytest, junit, vitest, mypy, ruff]
requires:
  - phase: 04-frontend-api-backup-workflows
provides:
  - Backend pytest regression cases for transfers, weekly reports, UNKNOWN/conflict SMS persistence, streaming uploads, v2 backup/restore, and security filter
  - Android JUnit tests for BigDecimal toPaise, reversed-back credits vs reversals, corrupt JSON quarantine, updateSyncOutcome, org.json type parsing, and multipart SMS reconciliation
  - Frontend Vitest coverage for /exports/* v2 URLs, transfer Idempotency-Key forwarding, 25s timeout copy, ambiguous SMS direction helpers, and receipt MIME parity
affects: [phase-06]
tech-stack:
  added: []
  patterns: [pure shared SMS direction helper module for Vitest & React]
key-files:
  created:
    - frontend/src/utils/smsDirection.ts
  modified:
    - backend/tests/test_audit_regressions.py
    - android/app/src/test/java/com/moneytrack/app/sms/AuditRegressionTest.kt
    - frontend/src/utils/auditRegressions.test.ts
    - frontend/src/utils/receipt.test.ts
    - frontend/src/pages/SmsReviewPage.tsx
key-decisions:
  - Extracted pure SMS direction classification helpers into `frontend/src/utils/smsDirection.ts` (re-exported from `SmsReviewPage.tsx`) so Node-based Vitest tests validate production logic without needing a DOM environment.
requirements-completed: [QA-01, QA-02, QA-03, QA-04]
completed: 2026-11-27
---

# Phase 05: Cross-Layer Regression Tests & Static Quality Gates Summary

**Added automated regression tests across Backend (`pytest`), Android (`JUnit`), and Frontend (`Vitest`) for every v2.0 fix and enforced clean `mypy` and `ruff` checks.**

## Accomplishments
- Added 6 backend regression tests in `backend/tests/test_audit_regressions.py` (all 22 file tests passing) and fixed all ruff import lints.
- Added 4 Android JUnit regression tests in `android/app/src/test/java/com/moneytrack/app/sms/AuditRegressionTest.kt` covering `SmsParser`, `TransactionStore`, `SyncWorker`, and `SmsReconciliation` (`gradlew.bat test` passing).
- Extracted `frontend/src/utils/smsDirection.ts` and added 4 new Vitest regression tests across `frontend/src/utils/auditRegressions.test.ts` and `frontend/src/utils/receipt.test.ts` (`tsc --noEmit` 0 errors; all 72 Vitest tests passing).

## Verification
- `backend\.venv\Scripts\python -m pytest backend\tests\test_audit_regressions.py -q` -> 22 passed.
- `backend\.venv\Scripts\python -m mypy backend\app` -> `Success: no issues found in 95 source files`.
- `ruff check` on all 22 modified backend modules -> `All checks passed!`.
- `npm --prefix frontend run typecheck && npm --prefix frontend run test` -> 9 files, 72 tests passed.
- `gradlew.bat test` -> exited 0 (`BUILD SUCCESSFUL`).
