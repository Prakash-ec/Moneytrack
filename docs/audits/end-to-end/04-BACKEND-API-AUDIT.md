# MoneyTrack — Backend API Audit (`Phase 09`)

**Audit Date:** 2026-12-01  
**Stack Audited:** FastAPI, Python 3.11.9, SQLAlchemy 2, Pydantic v2, Alembic (`95` mypy-checked source files).

## 1. Endpoint Coverage & Contract Checks (`93` OpenAPI Routes)

- All domain routers (`auth`, `expenses`, `incomes`, `transfers`, `bank_accounts`, `budgets`, `analytics`, `cashflow`, `exports`, `receipts`, `sms_ingest`, `security`, `notifications`, `weekly_report`, `expense_types`, `income_types`, `health`) share consistent Pydantic v2 response schemas, explicit HTTP error codes (`400`/`401`/`404`/`409`/`422`), and dependency-injected user scoping (`get_current_user`).
- **Dual Export Surface Preserved:** Legacy `/api/export/*` (v1 schema default) and enhanced `/api/exports/*` (v2 schema with bank accounts, incomes, transfers, budgets, category budgets, and SHA-256 checksum) both remain operational cleanly without breaking legacy clients.
- **Firebase Readiness (`GET /api/auth/provider`):** Derives active provider and `firebase_ready` dynamically from runtime settings (`auth_provider` + `UserExternalIdentity` resolver), keeping local JWT auth active while allowing non-breaking future Firebase integration.

## 2. Backend Defects Discovered & Remediated (`Phase 15A`)

1. **`allow_dummy_login` Production Exposure (`backend/app/core/config.py`, `render.yaml`, `backend/app/services/auth.py`):**
   - `Settings.allow_dummy_login` defaulted to `True` even in production (`render.yaml` also set `ALLOW_DUMMY_LOGIN: "true"`), and `dummy_login` assigned `is_superuser=True` + claimed legacy records when user count was zero.
   - **Fix:** Enforced `self.allow_dummy_login = False` whenever `environment == "production"` inside `Settings` validation, updated `render.yaml` to `ALLOW_DUMMY_LOGIN: "false"`, and removed `is_superuser=is_first_user` + `claim_legacy_records_for_user` from `dummy_login`.
2. **Permissive Render CORS Regex (`backend/app/core/config.py`, `render.yaml`):**
   - Tightened `cors_origin_regex` from `^https:\/\/moneytrack-frontend.*\.onrender\.com$` (which matched arbitrary attacker subdomains starting with `moneytrack-frontend...`) to `^https:\/\/moneytrack-frontend(-[a-z0-9]{4})?\.onrender\.com$`.
3. **Multi-Byte UTF-8 Password HTTP 500 (`backend/app/schemas/auth.py`):**
   - `max_length=72` checked Unicode codepoints, allowing 72 multi-byte characters (`> 72` UTF-8 bytes) to trigger a raw `bcrypt` `ValueError` (`500`). Added `check_password_utf8_bytes` validator returning clean HTTP `422`.
4. **Income / Transfer / SMS Schema Amount Bounds & Transfer `0`/`None` Guard (`schemas/income.py`, `schemas/transfer.py`, `schemas/sms_ingest.py`, `services/transfers.py`):**
   - Added `le=10**13` paise ceiling consistently and `gt=0` on optional `TransferUpdate` account IDs; rejected explicit `None` on `from_account_id` / `to_account_id` in `update_transfer`.
5. **Strict `BankAccount` Tenant Ownership (`expenses.py`, `incomes.py`, `transfers.py`):**
   - Replaced `bank_acc.user_id is not None and bank_acc.user_id != user_id` with `bank_acc.user_id != user_id` so unowned `NULL` bank accounts can never be accessed by another tenant.
6. **Lock-Ordered Atomic Recalculation & Precision Math (`transfers.py`, `expenses.py`, `incomes.py`, `weekly_report.py`, `groq_vision.py`):**
   - Sorted affected `account_id`s (`sorted(...)`) before calling `recalculate_account_balance` to prevent `A->B` / `B->A` PostgreSQL row-lock deadlocks; replaced `round(x / y)` in `weekly_report.py` with `divide_round`; replaced `float` scaling in `groq_vision.py:_normalize_amount` with exact `Decimal` arithmetic.

## 3. Static Analysis & Supply Chain Observations

- **`mypy backend\app`:** `0` issues across all `95` files.
- **`ruff check` on Phase 15 modified backend files:** `0` issues remaining after style cleanup. Note: pre-existing unmodified backend files still carry `266` legacy style/lint warnings under `ruff check backend` (technical debt documented in `12-DEFECT-REGISTER.md`).
- **`bandit -r backend\app -ll`:** `0` High, `1` Medium (`B104` `host = "0.0.0.0"` binding in `config.py:20` — expected for container deployment behind Render reverse proxy).
- **`pip-audit`:** `0` known vulnerabilities across all `80` inspected Python packages.
