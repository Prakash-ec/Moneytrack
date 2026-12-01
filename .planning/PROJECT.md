# MoneyTrack

## What This Is

MoneyTrack is an offline-capable personal finance tracker built with React 18 / TypeScript / Vite / Tailwind CSS, FastAPI / SQLAlchemy 2 / Pydantic 2 / PostgreSQL (SQLite locally), and an Android Capacitor 8.5 / Kotlin native SMS parsing and background sync engine. It tracks expenses, multi-bank accounts, incomes, internal transfers, category budgets, receipt OCR, security alerts, and automated bank SMS reconciliation using integer paise arithmetic.

## Core Value

Financial correctness, strict multi-tenant user isolation, atomic balance ledger integrity, and safe deterministic SMS classification across backend, frontend, and Android mobile platforms.

## Current Milestone: v2.0 Full Audit Remediation and Workflow Hardening

**Goal:** Systematically resolve every remaining confirmed bug from the OpenCode audits alongside critical cross-layer workflow failures uncovered in end-to-end inspection of backend, frontend, and Android.

**Target features:**
- Database row locks, atomic ledger/balance transactions, PostgreSQL date-type compatibility, bounded uploads, and schema contract parity
- Persistent audit trail for ambiguous (`UNKNOWN`) and conflicting (`conflict_review`) SMS ingestions + zero `mypy` errors + deployment migration readiness
- Android thread-safe `TransactionStore`, `BigDecimal` money parsing, multipart SMS concatenation, explicit `UNKNOWN` direction handling, and lockscreen privacy
- Full v2 JSON backup/restore wiring, transfer idempotency, honest web/mobile SMS gating, and aligned receipt upload validation
- Comprehensive automated regression tests across `pytest`, `vitest`, and Android JUnit plus debug APK delivery

## Requirements

### Validated

- ✓ Figma Make design system, responsive mobile/desktop shell, and motion interactions — v1.0
- ✓ Core personal finance pages (Overview, Expenses, Income, Bank Accounts, Transfers, Budgets, Breakdown, Trends, Scanner, SMS Review, Security, Notifications, Settings) — v1.0
- ✓ Integer paise storage, idempotency keys, and multi-user authentication foundation — v1.0

### Active

- [ ] **BE-01..BE-05**: Backend locking (`FOR UPDATE`), atomic ledger commits, PostgreSQL `WeeklyReport` date fix, bounded receipt upload (`P14`), `Transfer` schema `reference`/`note` parity, and `exports` v2 integrity
- [ ] **SMSB-01..SMSB-03, DEP-01**: Persist ambiguous/conflict SMS source evidence (`P7`), fix Layer 1B tenant checks & N+1 eager loading, zero `mypy` errors across `backend/app`, and run `alembic upgrade head` in `backend/Dockerfile`
- [ ] **AND-01..AND-05**: Companion locks & corrupt-JSON recovery (`C23`, `P17`), `SyncWorker` `queued`/`conflict_review` state fixes (`C24`, `C25`), `SmsPlugin` `UNKNOWN` direction propagation (`C17`), `BigDecimal` parser (`P2`, `P19`), multipart SMS assembly (`P16`), and notification privacy (`P23`)
- [ ] **FE-01..FE-05**: Frontend `/exports/backup.json` & `/exports/restore` v2 wiring, transfer idempotency, `SmsReviewPage` explicit Income/Expense selector on ambiguous SMS (`C17`, `C48`), aligned receipt upload formats, retry-friendly `ExpenseForm`, and optimistic notification preferences
- [ ] **QA-01..QA-04**: Regression test suites covering all fixed backend, Android, and frontend bugs + zero `mypy` errors
- [ ] **REL-01..REL-04**: Full verification suite (`pytest`, `mypy`, `tsc`, `vitest`, `vite build`, `cap copy android`, `gradlew test`, `gradlew assembleDebug` + `release/MoneyTrack.apk`)

### Out of Scope

- Changing core visual identity (`#16845B` / `#36B889`) or redesigning screens — v2.0 preserves UI consistency while fixing correctness and workflows
- Adding Neon/Render database keep-alive pings — serverless auto-suspend must remain intact per financial & infrastructure constraints
- Auto-posting `UNKNOWN` / `AMBIGUOUS_REVIEW` SMS as debits or credits without explicit user confirmation

## Constraints

- **Financial Integrity**: Integer paise only everywhere (including Kotlin `SmsParser` via `BigDecimal`); never infer a debit for an ambiguous SMS.
- **Database Safety**: Never edit applied Alembic migrations or overwrite `backend/data/moneytrack.db`.
- **Platform Compatibility**: Preserve full Android API 24–36 compatibility and mobile WebView responsiveness.

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Keep `/api/export/*` at v1 and wire frontend to `/api/exports/*` (v2) | Preserves backward-compatibility tests (`test_restore.py`) while restoring full multi-entity backups in Settings UI | — Pending |
| Require explicit user Income vs Expense choice before confirming `UNKNOWN` SMS | Prevents financial invariant #3 violations when bank SMS direction is ambiguous | — Pending |
| Use companion-object locks + dedicated `updateSyncOutcome` in Android `TransactionStore` | Prevents multi-instance race conditions across `SmsReceiver`, `SyncWorker`, and `SmsPlugin` | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition**:
1. Requirements invalidated -> Move to Out of Scope with reason
2. Requirements validated -> Move to Validated with phase reference
3. New requirements emerged -> Add to Active
4. Decisions to log -> Add to Key Decisions

---
*Last updated: 2026-11-27 after v2.0 milestone initialization*
