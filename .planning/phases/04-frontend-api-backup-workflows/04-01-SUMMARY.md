---
phase: 04-frontend-api-backup-workflows
plan: 01
subsystem: frontend-api-and-ui
tags: [react, typescript, exports, idempotency, sms-review, scanner]
requires:
  - phase: 03-android-sms-sync-privacy
provides:
  - v2 backup/restore routing (`/exports/backup.json` & `/exports/restore`)
  - Transfer idempotency key propagation and accurate 25s timeout copy
  - Precision `paiseToAmountInput` editing on IncomePage
  - Ambiguous UNKNOWN/PENDING SMS direction classification guard in SmsReviewPage
  - Aligned JPEG/PNG/WebP scanner validation, unmount camera cleanup, safe toBlob
  - Validation/error cooldown reset in ExpenseForm and optimistic rollback in NotificationsPage
affects: [phase-05, phase-06]
tech-stack:
  added: []
  patterns: [optimistic state rollback, explicit UNKNOWN direction blocking, unmount media cleanup]
key-files:
  created: []
  modified:
    - frontend/src/services/api.ts
    - frontend/src/services/sms.ts
    - frontend/src/types/api.ts
    - frontend/src/pages/TransfersPage.tsx
    - frontend/src/pages/IncomePage.tsx
    - frontend/src/pages/SmsReviewPage.tsx
    - frontend/src/utils/receipt.ts
    - frontend/src/pages/ScannerPage.tsx
    - frontend/src/components/ExpenseForm.tsx
    - frontend/src/pages/NotificationsPage.tsx
key-decisions:
  - Kept the simulated web sample import modal accessible for demo flows while gating native-only SMS permissions, automation toggles, and sync actions behind Capacitor.isNativePlatform().
requirements-completed: [FE-01, FE-02, FE-03, FE-04, FE-05]
completed: 2026-11-27
---

# Phase 04: Frontend API, Backup & Workflow Hardening Summary

**Aligned frontend API clients with v2 backup/restore and transfer idempotency, enforced ambiguous SMS direction safety in SmsReviewPage, synchronized receipt MIME rules, and fixed form/camera/notification edge cases.**

## Accomplishments
- Updated `frontend/src/services/api.ts` to target `/exports/restore` and `/exports/backup.json`, show `'Connection timed out after 25s'`, build `reportBankBalance` params with `toQueryString`, deduplicate `listIncomes` search param (`q ?? search`), and accept an optional `idempotencyKey` on `createTransfer`.
- Extended `frontend/src/types/api.ts` for `AccountTransfer` (`bank_reference`, `description`), `SecuritySummary` optional counts, and `NotificationCenterSummary` (`total_count`, `preferences`, `SMS_REVIEW` category).
- Added stable per-attempt idempotency key generation in `frontend/src/pages/TransfersPage.tsx` and switched `IncomePage.tsx` edit prefill from float division to `paiseToAmountInput`.
- Exported `isDirectionAmbiguous` and `resolveEffectiveDirection` in `frontend/src/pages/SmsReviewPage.tsx`, added `direction` options to `frontend/src/services/sms.ts`, rendered explicit Expense/Income selector pills and Edit modal direction picker for ambiguous SMS, blocked confirming unclarified items, and gated native-only controls cleanly behind `isNative`.
- Aligned `frontend/src/utils/receipt.ts` and `frontend/src/pages/ScannerPage.tsx` to `image/jpeg`, `image/png`, and `image/webp`, added unmount camera cleanup, and handled null `canvas.toBlob` callbacks safely.
- Fixed validation/API error submit cooldown resets in `frontend/src/components/ExpenseForm.tsx` and optimistic update rollback in `frontend/src/pages/NotificationsPage.tsx`.

## Verification
- `npm --prefix frontend run typecheck` -> 0 errors.
- `npm --prefix frontend run test` -> 9 test files passed, 69 tests passed.
