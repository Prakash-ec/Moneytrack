---
phase: 03-android-sms-sync-privacy
plan: 01
subsystem: android-sms-engine
tags: [android, kotlin, sms-parser, workmanager, transaction-store, privacy]
requires:
  - phase: 02-backend-sms-ingest-deploy-types
provides:
  - Accurate UNKNOWN/PENDING direction propagation across SmsPlugin JS bridge
  - Companion-locked TransactionStore with corrupt JSON quarantine and updateSyncOutcome
  - SyncWorker queued vs conflict_review handling and org.json type parsing
  - BigDecimal minor-unit SmsParser precision and reversed-back credit handling
  - Multipart PDU concatenation, pre-store reconciliation, and lockscreen private notifications
affects: [phase-04, phase-05, phase-06]
tech-stack:
  added: []
  patterns: [BigDecimal minor-unit parsing, companion process locks, VISIBILITY_PRIVATE]
key-files:
  created: []
  modified:
    - android/app/src/main/java/com/moneytrack/app/plugins/SmsPlugin.kt
    - android/app/src/main/java/com/moneytrack/app/sms/TransactionStore.kt
    - android/app/src/main/java/com/moneytrack/app/sms/SmsTransaction.kt
    - android/app/src/main/java/com/moneytrack/app/sms/SyncWorker.kt
    - android/app/src/main/java/com/moneytrack/app/sms/SmsParser.kt
    - android/app/src/main/java/com/moneytrack/app/sms/SmsReceiver.kt
    - android/app/src/main/java/com/moneytrack/app/sms/SmsNotificationHelper.kt
key-decisions:
  - Added optional `serverStatus` field to `SyncResult` so WorkManager distinguishes backend `queued` and `conflict_review` outcomes cleanly without breaking existing positional constructors.
requirements-completed: [AND-01, AND-02, AND-03, AND-04, AND-05]
completed: 2026-11-27
---

# Phase 03: Android SMS Engine & Offline Sync Summary

**Hardened Android Kotlin SMS capture, BigDecimal currency conversion, WorkManager sync state transitions, thread-safe queue storage, multipart PDU reassembly, and lockscreen notification privacy.**

## Accomplishments
- Updated `SmsPlugin.kt` to expose `r.parsed.status.name` in `recordToJson`, accept `"CREDIT"`/`"DEBIT"` in `confirmTransaction` and `updateTransaction`, map direction choices via `applyUserDirection` to valid `FinancialTxnType` values, and reject confirming ambiguous `UNKNOWN`/`PENDING` items without explicit direction.
- Moved `queueLock` and `settingsLock` to the `TransactionStore` companion object, quarantined corrupt JSON queue/settings files cleanly on `JSONException`, preserved `maxOf(retryCount)`, and added `updateSyncOutcome(...)` for authoritative sync transitions.
- Updated `SyncWorker.kt` & `SmsTransaction.kt` so server `"queued"` resets records to `PENDING_REVIEW` instead of `SYNCED`, `"conflict_review"` marks `FAILED` with capped retries instead of infinite WorkManager loops, and `parseExpenseTypesJson` uses `JSONArray`/`JSONObject`.
- Switched `SmsParser.toPaise` to `BigDecimal.movePointRight(2)` and prioritized `"reversed back"`/`"reversed to"` non-failed credits before standalone `REVERSAL`.
- Updated `SmsReceiver.kt` to assemble multipart PDUs per sender and run `SmsReconciliation.reconcile` before persisting/notifying, and set `NotificationCompat.VISIBILITY_PRIVATE` in `SmsNotificationHelper.kt`.

## Verification
- `gradlew.bat test` exited 0 (`BUILD SUCCESSFUL`; `testDebugUnitTest` and `testReleaseUnitTest` passed).
