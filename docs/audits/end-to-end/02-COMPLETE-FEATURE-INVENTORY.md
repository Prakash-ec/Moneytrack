# MoneyTrack — Complete Feature Inventory (`Phase 07`)

**Audit Date:** 2026-12-01  
**Inventory Sources:** FastAPI OpenAPI schema (`93` endpoints across `17` routers), React router tree (`frontend/src/App.tsx`), SQLAlchemy ORM (`backend/app/models/__init__.py`), Alembic revisions (`0001`–`0015`), and Android Kotlin modules (`android/app/src/main/java/com/moneytrack/app/`).

## 1. Backend Surface Inventory (`93` OpenAPI Operations, `17` Route Modules)

| Router Module | Tag(s) | Operations | Primary Responsibilities |
|---|---|---|---|
| `health.py` | `Health` | 3 | `/api/health/live` (zero-DB liveness), `/api/health`, `/api/health/db` (keepalive status) |
| `auth.py` | `Authentication` | 6 | `/api/auth/setup-status`, `/register`, `/login`, `/dummy-login` (prod-locked), `/me`, `/provider` |
| `expense_types.py` | `Expense types` | 9 | Expense category/type CRUD, archiving, default fallback lookup |
| `expenses.py` | `Expenses` | 6 | Paginated expense listing, create (`Idempotency-Key`), update, delete, batch lookup |
| `income_types.py` | `Income Types` | 5 | Income category CRUD, period totals aggregation (`/api/income-types`) |
| `incomes.py` | `Incomes` | 6 | Income CRUD with atomic bank account balance updates & idempotency |
| `bank_accounts.py` | `Bank Accounts` | 10 | Account CRUD, balance recalculation (`with_for_update`), statement balance snapshots |
| `transfers.py` | `Internal Transfers` | 6 | Atomic pair-locked inter-account transfers (`from_account_id` -> `to_account_id`) |
| `budgets.py` | `Budgets` | 8 | Monthly overall budget, category limits, summary & overspend computation |
| `analytics.py`, `cashflow.py` | `Analytics`, `Analytics & Cashflow` | 8 | Overview dashboard, category breakdown, trends, cashflow net/closing balance |
| `exports.py` | `Export` | 20 | Legacy `/api/export/*` (v1) + `/api/exports/*` (CSV, JSON v2 w/ SHA-256 checksum, atomic restore) |
| `receipts.py` | `Receipts` | 2 | Chunked receipt image upload (bounded size) + text/Groq vision extraction |
| `sms_ingest.py` | `SMS Intelligence` | 1 | `/api/sms/ingest` idempotent candidate ingestion & reconciliation |
| `security.py` | `security` | 3 | Security anomaly alerts listing, confirm/dispute fraud resolution + helpline guidance |
| `notifications.py` | `notifications` | 6 | Notification logs, read status, notification preferences |
| `weekly_report.py` | `reports` | 4 | Weekly summary retrieval, previous-week comparisons using `divide_round` |

## 2. Database Models & Migration Inventory (`17` Entity Files, `15` Alembic Revisions)

- **Models (`backend/app/models/__init__.py`):** `User`, `UserExternalIdentity`, `BankAccount`, `IncomeType`, `Income`, `AccountTransfer`, `BalanceSnapshot`, `Budget`, `CategoryBudget`, `Expense`, `ExpenseType`, `ExpenseIdempotencyKey`, `SecurityAlert`, `NotificationLog`, `UserPreference`, `SmsSourceMessage`, `TransactionEvidence`, `TransactionReversal`.
- **Alembic Migrations:** `0001_initial_schema` through `0015_tenant_income_transfer_idempotency` (revision ID `0015_tenant_inc_tr_idemp`).

## 3. Frontend UI Inventory (`21` Lazy/Eager Page Components)

- **Onboarding & Auth:** `WelcomePage`, `LoginPage` (`/login`, `/register`), `ProtectedRoute`.
- **Core Navigation & Ledger:** `HomePage` (`/`), `TransactionsPage` (`/transactions`), `ExpensesPage` (`/expenses`), `IncomePage` (`/income`), `TransfersPage` (`/transfers`).
- **Planning & Reporting:** `BudgetsPage` (`/budgets`), `AnalyticsPage` (`/analytics`), `BreakdownPage` (`/breakdown`), `TrendsPage` (`/trends`), `WeeklyReportPage` (`/weekly-report`, `/report`, `/weekly`).
- **Accounts & Config:** `BankAccountsPage` (`/bank-accounts`), `TypesPage` (`/expense-types`), `TypeDetailPage` (`/expense-types/:typeId`), `SettingsPage` (`/settings`).
- **Automation & Safety:** `SmsReviewPage` (`/sms-review`), `ScannerPage` (`/scanner`), `SecurityCentrePage` (`/security`), `NotificationsPage` (`/notifications`), `NotFoundPage` (`*`).
- **Global Shell (`AppLayout.tsx`):** Responsive rail/bottom nav, `CommandPalette`, `ExpenseDialogProvider` (`ExpenseForm`, `TypeSelectSheet`, `ReceiptScannerModal`, `TypeConfirmationDialog`), offline write queue banner.

## 4. Android Native Shell Inventory (`12` Kotlin Classes + `7` Unit Test Suites)

- **Main Source:** `MainActivity`, `SmsPlugin`, `SecureTokenStore`, `SmsReceiver`, `SmsParser`, `SmsEligibility`, `SmsReconciliation`, `TransactionStore`, `SmsTransaction`, `SyncWorker`, `WeeklyReportWorker`, `SmsNotificationHelper`.
- **Unit Test Suites:** `AuditRegressionTest`, `SmsEligibilityTest`, `SmsNotificationHelperTest`, `SmsParserTest`, `SmsReconciliationTest`, `SyncWorkerTest`, `TransactionStoreTest`.
