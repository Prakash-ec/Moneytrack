# MoneyTrack — Security & Privacy Audit (`Phase 13`)

**Audit Date:** 2026-12-01  
**Scope:** Authentication/JWT lifecycle, multi-tenancy authorization, SQL/XSS/CORS controls, upload bounds, Android Keystore & Manifest security, logging PII hygiene, and package advisories.

## 1. Authentication, Session & Transport Security

- **Password Hashing & Length Validation (`security.py`, `schemas/auth.py`):** Uses `bcrypt`. Enforced UTF-8 `<= 72`-byte validation in `UserCreate` and `UserLogin` so multi-byte inputs cleanly return `422` instead of `500`.
- **Dummy Login Production Guard (`config.py`, `services/auth.py`, `render.yaml`):** `allow_dummy_login` is forced `False` when `environment == "production"`, `render.yaml` sets `ALLOW_DUMMY_LOGIN: "false"`, and `dummy_login` can no longer mint `is_superuser=True` or claim legacy records.
- **CORS Origin Regex (`config.py`, `render.yaml`):** Narrowed regex from wildcard prefix match to `^https:\/\/moneytrack-frontend(-[a-z0-9]{4})?\.onrender\.com$`.
- **Upload Bounds (`receipts.py`):** Enforces bounded 64 KB chunk streaming aborted cleanly at `MAX_IMAGE_SIZE_BYTES`.
- **Backup Integrity & Secret Exclusion (`exports.py`):** JSON v2 backups include SHA-256 integrity checksum (`hmac.compare_digest` verification before mutation) and exclude `hashed_password` and application secret keys (`test_backup_restore_e2e.py`).

## 2. Android Privacy & Storage Controls

- **Encrypted Token Store (`SecureTokenStore.kt`):** AES-256-GCM hardware AndroidKeyStore encryption, process-wide `companion object LOCK`, boolean failure propagation in `saveToken`, and strict release-mode rejection of plaintext fallback.
- **Manifest & Build Security (`AndroidManifest.xml`, `build.gradle`):** `allowBackup=false`, network security config enforced, deep link `com.moneytrack.app://` scheme validated, and `*Release` Gradle build tasks now abort if release signing keystore credentials are absent (never signing release artifacts with debug keys).
- **Logcat PII Redaction (`SmsNotificationHelper.kt`):** Removed merchant/amount notification `title` from `Log.i` output.

## 3. Static Analysis & Dependency Vulnerability Scan Results

| Tool | Scope | Findings Summary | Risk Classification |
|---|---|---|---|
| `bandit -r backend\app -ll` | `10,603` Python LOC | `0` High, `1` Medium (`B104`: `host = "0.0.0.0"` in `config.py:20`) | **Low** (Expected container bind behind Render proxy) |
| `pip-audit` | `80` installed Python packages | `0` known vulnerabilities | **Clear** |
| `npm audit --omit=dev` | Production frontend + Capacitor dependencies | `9` advisories: `1` Critical (`cross-spawn`), `3` High (`react-router`, `react-router-dom`, `zod`), `5` Moderate (`@capacitor/cli`, `glob`, `minimatch`, `uuid`, `xcode`) | **Medium-High Open Dependency Debt** (Note: `cross-spawn`/`@capacitor/cli`/`xcode`/`glob`/`minimatch` are CLI build/Capacitor tooling rather than browser runtime; `react-router` & `zod` advisories relate primarily to SSR manifest/unbounded validation and were not upgraded inside this non-breaking audit) |

## 4. Open Security & Operational Recommendations Prior to Public Store Release

1. Update `react-router` / `react-router-dom` and evaluate `zod` / `@capacitor/cli` patch upgrades in a dedicated dependency maintenance PR with full regression testing.
2. Add API rate limiting (`slowapi` or reverse-proxy rules) on `/api/auth/login` and `/api/auth/register` if deploying beyond personal/invite usage.
3. Verify external receipt OCR privacy consent disclosure matches Groq cloud inference policy cleanly (frontend notice updated in `ScannerPage.tsx`).
