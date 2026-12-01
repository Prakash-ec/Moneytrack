# MoneyTrack — SMS Automation Pipeline Audit (`Phase 08`)

**Audit Date:** 2026-12-01  
**Scope:** End-to-end deterministic SMS ingestion path (`SmsReceiver` -> `SmsParser` -> `SmsEligibility` -> `SmsReconciliation` -> `TransactionStore` -> `SyncWorker` -> Backend `/api/sms/ingest`).

## 1. Safety & Invariant Compliance

| Invariant | Verification Outcome | Notes / Remediations |
|---|---|---|
| Integer paise (`Long`) | **PASS** | `SmsParser.toPaise` uses `BigDecimal` scaled by `movePointRight(2)` with `RoundingMode.HALF_UP`, rejecting `<= 0` or overflow values. |
| Ambiguity over deduction | **REMEDIATED & PASS** | Removed generic `"txn"`, `"transaction"`, `"upi"`, `"amount"` from `DEBIT_SUCCESS_KEYWORDS` and guarded `classifyTransaction` so `TxnStatus.UNKNOWN` / `PENDING` always returns `AMBIGUOUS_REVIEW` (never `CARD_PAYMENT`/`UPI_DEBIT`). |
| Quarantine non-financial SMS | **REMEDIATED & PASS** | Quarantines OTP, TRAI `-P` promotions, telecom MB/GB quotas (English & Tamil), balance-only alerts, failed, and reversed SMS while fixing false-positive blocks on `"verify"` notices and `"Fresh Market"` merchants. |
| Distinct identical amounts | **PASS** | `Fingerprint.of(...)` distinguishes consecutive same-day identical amounts via `reference` OR `availableBalancePaise`. |
| Idempotent backend delivery | **PASS** | `SyncWorker` sends `Idempotency-Key` and handles server `"created"`, `"replayed"`, `"queued"`, and `"conflict_review"` outcomes cleanly. |

## 2. Critical Parser, Store & Sync Fixes Executed (`Phase 15B`)

1. **Credit Card Debit Misclassification (`SmsParser.kt`):** Bare `"credit"` in `CREDIT_KEYWORDS` previously misclassified `"Rs. 1,450.00 spent on your HDFC Bank Credit Card..."` as `CREDIT` income. Removed bare `"credit"` and added explicit Credit Card debit rules.
2. **Equal Transaction Amount == Remaining Balance (`SmsParser.kt`):** `extractAmount` previously filtered out any amount matching `balanceValues` by numeric equality, causing genuine transactions equal to the remaining balance (`Debited Rs. 500 ... Avail Bal Rs. 500`) to extract `null`. Replaced numeric value exclusion with regex span-overlap checking (`overlapsBalanceSpan`).
3. **False OTP & Promo Rejections (`SmsParser.kt`, `SmsEligibility.kt`, `TransactionStore.kt`):** Narrowed `OTP_KEYWORDS` (removed bare `"verify"`, `"verifying"`, `"authenticate"` -> `"verify otp"`, `"verifying otp"`, `"security code"`) and removed bare `"market"` / refined `"audible"` -> `"audible premium"`.
4. **Transaction Status Loss in Storage Deserialization (`TransactionStore.kt`):** `parsedFromJson` mapped `"FAILED"` and `"REVERSAL"` back to `TxnStatus.UNKNOWN`. Preserved `"FAILED"` and `"REVERSAL"` while keeping `"PENDING"` safely mapped to `TxnStatus.UNKNOWN`.
5. **Stranded Auth-Failed Sync Items (`SyncWorker.kt`, `SmsPlugin.kt`):** Auth-failed queue items stayed permanently `FAILED` even after user sign-in refreshed the token. Updated `SmsPlugin.setAuthToken` to recover auth-failed items to `READY_TO_SYNC` + enqueue sync, and updated `SyncWorker` to retry them whenever a non-blank token is stored.
6. **WorkManager Queue Dedup (`SmsPlugin.kt`, `SmsReceiver.kt`) & Log PII Hygiene (`SmsNotificationHelper.kt`):** Switched `enqueueSync` calls from `workManager.enqueue(...)` to `enqueueUniqueWork("sms-sync-immediate", ExistingWorkPolicy.KEEP, ...)` and removed raw `title` (amount + merchant) from `Log.i(...)` in `SystemNotificationDispatcher`. Also enforced `store.getSettings().notificationsEnabled` inside `showReviewNotification`.

## 3. Unit Test Adjustments Noted Transparently

- In `SmsParserTest.kt` (`parses INR amount variants`), `"Amount: Rs 1,000.00"` (which has no debit/credit verb) previously asserted `TxnStatus.DEBIT` only because `"amount"` was inside `DEBIT_SUCCESS_KEYWORDS`. Updated that debit-variant fixture string to `"Amount debited: Rs 1,000.00"` and added dedicated ambiguity regression tests in `AuditRegressionTest.kt` confirming verb-less alerts stay `TxnStatus.UNKNOWN` / `AMBIGUOUS_REVIEW`.

## 4. Known Real-World Limitations

- Physical device carrier delivery (`Telephony.Sms.Intents.SMS_RECEIVED_ACTION`), multi-SIM slot behavior, and OEM battery optimization exemptions could not be runtime-tested (`adb devices` = `0`).
- Regional/vernacular bank formats outside Tamil JioPay/recharge patterns and tested Indian banks (HDFC, ICICI, SBI, Axis, SDCCB, JioPay) may fall back to `AMBIGUOUS_REVIEW` by design.
