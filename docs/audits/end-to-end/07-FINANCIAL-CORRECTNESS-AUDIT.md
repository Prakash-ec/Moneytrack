# MoneyTrack — Financial Correctness & Backup Integrity Audit (`Phases 10 & 12`)

**Audit Date:** 2026-12-01  
**Invariant Basis:** `AGENTS.md` Non-Negotiable Financial Invariants `1–9` and `backend/app/core/money.py`.

## 1. Integer Paise Precision & Rounding Audit

- **Storage & Ledger Arithmetic:** Monetary values across SQLAlchemy models (`Expense`, `Income`, `AccountTransfer`, `BankAccount`, `Budget`, `CategoryBudget`, `TransactionReversal`) and Pydantic schemas are stored and computed in integer paise (`BigInteger`/`int`).
- **Remediations Applied in Phase 15:**
  - `backend/app/services/weekly_report.py`: replaced `round(total_expense_paise / max(1, days_count))` with `divide_round(...)`.
  - `backend/app/services/groq_vision.py`: replaced `float` rupee parsing (`round(num * 100)`) in `_normalize_amount` with `Decimal` exact quantization (`ROUND_HALF_UP`).

## 2. Independent Oracle Validation (`test_financial_oracle_e2e.py`)

Verified in SQLite transaction & multi-thread execution (`test_20_financial_oracle_scenarios` + `test_15_16_concurrent_expense_and_income_writes`):
1. **Opening Balances & Cross-Endpoint Consistency:** Cashflow (`total_bank_balance_paise`), Analytics Dashboard (`summary`, `by_type`, `trends`), Budgets (`spent`, `remaining`, `category_breakdown`), and individual `BankAccount.current_balance_paise` matched the oracle to the exact paisa (`37525` paise Jan expenses, `245000` paise Jan incomes, `net_cashflow_paise = 207475`).
2. **Transfers & Date Boundaries:** Internal transfer (`100000` paise `a1 -> a2`) shifted account balances atomically without inflating expense or income metrics; Dec 31 and Feb 01 entries stayed excluded from Jan 01–31 queries; `today_ist()` rolled over cleanly at `01:30 IST`.
3. **Reversals & Refunds (`reversals.py`):** Partial refund (`10000` paise) updated `Expense.net_amount_paise` (`25025 - 10000`), over-refund attempt (`999999` paise) stayed `PENDING_REVIEW`, and completed income reversal (`200000` paise) excluded the reversed income from `/api/income-types`.
4. **Concurrency & Locking:** 4-worker `ThreadPoolExecutor` (`5` expenses `1000` + `4` incomes `2500` on opening `100000`) converged deterministically to `105000` paise. Lock-sorted account IDs added across `transfers.py`, `expenses.py`, and `incomes.py`.
5. **Invalid Value Rejection:** `0`, negative, and oversized inputs cleanly returned `422`.

## 3. Data Export, Backup v2 & Restore Audit (`test_backup_restore_e2e.py`, `exports.py`)

- **CSV Export (`/api/exports/expenses.csv`):** Verified formatted rupee totals and strict tenant isolation (`Fresh Mart` hidden from User B).
- **JSON v2 Backup & Checksum Verification (`/api/exports/backup.json`):** Contains `expense_types`, `income_types`, `bank_accounts`, `expenses`, `incomes`, `transfers`, `budgets`, `category_budgets`, and SHA-256 `checksum`; verified `hashed_password` and `secret_key` absence.
- **Cross-Tenant Restore & Duplicate / Corrupt Safety:**
  - Restoring User A's v2 backup into empty User B created `2` accounts, `1` budget, `1` category budget, `1` income, `1` expense, `1` transfer with exact ending balance `805000` paise; immediate duplicate re-import skipped duplicates cleanly (`skipped_expenses == 1`) with unchanged balance.
  - Corrupt negative-amount row mid-payload aborted atomically (`HTTP 400`, zero partial rows inserted).
  - **Phase 15 Restore Fixes (`exports.py`):** Preserved legitimate identical same-day expenses/incomes/transfers within a single backup batch, key-matched empty-mask accounts safely, and executed `recalculate_account_balance(..., commit=False)` prior to `db.commit()` (verified via User C test: `restored_expenses == 2`, `A1 == 87000`, `A2 == 65000`).
