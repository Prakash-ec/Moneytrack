# MoneyTrack — Android Application Audit (`Phase 08`)

**Audit Date:** 2026-12-01  
**Package:** `com.moneytrack.app` (`Capacitor 8.5`, Kotlin Android native shell)

## 1. Inspected Android Components

| File | Responsibility |
|---|---|
| `android/app/src/main/AndroidManifest.xml` | App permissions (`RECEIVE_SMS`, `READ_SMS`, `POST_NOTIFICATIONS`, `INTERNET`, `ACCESS_NETWORK_STATE`), deep link scheme `com.moneytrack.app://`, exported component policies (`allowBackup=false`, `networkSecurityConfig`) |
| `android/app/build.gradle` | SDK versions, Kotlin JVM 17 target, release signing configuration, dependencies (`androidx.work:work-runtime-ktx`, `capacitor-android`) |
| `android/app/src/main/java/com/moneytrack/app/MainActivity.kt` | Capacitor BridgeActivity initialization & deep link forwarding (`SmsPlugin.handleDeepLink`) |
| `android/app/src/main/java/com/moneytrack/app/plugins/SmsPlugin.kt` | Capacitor JS bridge (`checkPermissions`, `requestPermissions`, `setAuthToken`, `getPendingTransactions`, `confirmTransaction`, `rejectTransaction`, `updateTransaction`, `syncNow`, triggers) |
| `android/app/src/main/java/com/moneytrack/app/security/SecureTokenStore.kt` | Hardware AndroidKeyStore AES-256-GCM encrypted JWT persistence |
| `android/app/src/main/java/com/moneytrack/app/sms/SmsReceiver.kt` | Real-time incoming `SMS_RECEIVED` broadcast handling & immediate WorkManager dispatch |
| `android/app/src/main/java/com/moneytrack/app/sms/SmsParser.kt` | Deterministic rule-based INR amount (`BigDecimal`), direction, account suffix, UPI/bank reference, merchant, date, and category parser |
| `android/app/src/main/java/com/moneytrack/app/sms/SmsEligibility.kt` | Deterministic quarantine rules (OTP, promo, data quota, balance-only, failed, reversal vs review/sync) |
| `android/app/src/main/java/com/moneytrack/app/sms/SmsReconciliation.kt` | Same-device SMS queue duplicate/multipart enrichment without dropping distinct transactions |
| `android/app/src/main/java/com/moneytrack/app/sms/TransactionStore.kt` | Atomic JSON file persistence, settings persistence, schema-recovery from corrupt JSON |
| `android/app/src/main/java/com/moneytrack/app/sms/SyncWorker.kt` | WorkManager background HTTP sync to `/api/sms/ingest` with `Idempotency-Key` |
| `android/app/src/main/java/com/moneytrack/app/sms/WeeklyReportWorker.kt` | Periodic weekly summary local notification scheduler |
| `android/app/src/main/java/com/moneytrack/app/sms/SmsNotificationHelper.kt` | Notification channels, stable notification IDs, deep links, individual notification cancellation |

## 2. Lifecycle, Signing & Environment Checks

- **Release Signing Hardening (`android/app/build.gradle`):** Previously fell back to `signingConfigs.debug` whenever release keystore environment/Gradle properties were absent. Fixed to throw `GradleException` on `*Release` assemble/bundle tasks when release keystore secrets are missing, preventing accidental debug-signed release artifacts.
- **Permissions Behavior on Android < 13 (`SmsPlugin.checkPermissions`):** Fixed `POST_NOTIFICATIONS` check on API < 33 (`Build.VERSION_CODES.TIRAMISU`) to inspect `NotificationManagerCompat.areNotificationsEnabled()` rather than returning `DENIED`.
- **Sync Queue Mutation Guard (`SmsPlugin.kt`):** Guarded `confirmTransaction`, `rejectTransaction`, and `updateTransaction` against mutating records already marked `CandidateStatus.SYNCED`.
- **Encrypted Token Concurrency (`SecureTokenStore.kt`):** Replaced instance `@Synchronized` lock with `companion object` process-wide `LOCK` across `SmsPlugin` and `SyncWorker`, and made `saveToken()` return `Boolean` (`false` cleanly rejected via `call.reject(...)` if release Keystore encryption fails).
- **Physical Device Gap (Explicit):** `adb.exe devices` reported **0 attached physical devices or emulators** during this audit. Live carrier SMS broadcast delivery, OEM battery/background restrictions (e.g., Xiaomi/OnePlus/Samsung Doze behavior), runtime permission prompt UX, and release APK installation were **NOT tested on real hardware**.

## 3. Gradle Verification Status

- `cd android && gradlew.bat test` (both `testDebugUnitTest` & `testReleaseUnitTest`, including new `AuditRegressionTest` cases): **BUILD SUCCESSFUL** (`151 actionable tasks: 12 executed, 139 up-to-date`).
- APK packaging (`assembleDebug` / `assembleRelease`) withheld pending Release Gate approval.
