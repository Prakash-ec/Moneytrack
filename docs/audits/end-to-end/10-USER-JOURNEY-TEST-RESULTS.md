# MoneyTrack — Complete User Journey Test Results (`Phase 14`)

**Audit Date:** 2026-12-01  
**Automated E2E Suite:** `backend/tests/test_user_journeys_e2e.py` (`test_user_journeys_a_to_l`) paired with live browser Chromium CDP verification (`scratch/run_phase11_interactive_audit.mjs`).

## Journeys `A–L` Execution Matrix

| Journey | Scenario Covered | Verification Method | Result |
|---|---|---|---|
| **A** | New user register -> login -> category seed -> bank account opening balance (`1000000` paise) -> dashboard | `test_user_journeys_e2e.py` + CDP Login | **PASS** |
| **B & C** | Manual expense (`25000`) + manual income (`500000`) -> ledger -> cashflow & balance (`1475000`) | `test_user_journeys_e2e.py` | **PASS** |
| **D** | Monthly budget (`30000`) -> warn/within -> second expense (`15000`) -> overspend (`spent: 40000, remaining: -10000`) | `test_user_journeys_e2e.py` | **PASS** |
| **E** | Edit expense (`15000 -> 30000`) -> budget recalc (`45000`) -> delete expense -> restore (`15000`) | `test_user_journeys_e2e.py` | **PASS** |
| **F** | Ambiguous `UNKNOWN` SMS ingest (`Rs. 200 on card XX7777`) -> stays `status == "queued"` (never auto-debited) | `test_user_journeys_e2e.py` | **PASS** |
| **G & H** | Confirmed debit SMS (`45000`, `XX7777`, Ref `9988771`) replayed twice w/ same `Idempotency-Key` -> `replayed: True`, `1` row; distinct Ref `9988772` -> second expense created | `test_user_journeys_e2e.py` | **PASS** |
| **I** | Second tenant registration -> cross-user `/api/incomes/{id}` rejected (`403`/`404`), analytics isolated (`0`) | `test_user_journeys_e2e.py` | **PASS** |
| **J** | Analytics by-type report (`105000` = `15000 + 45000 + 45000`) agrees with opening + income - net balance oracle (`1395000`) | `test_user_journeys_e2e.py` | **PASS** |
| **K** | Full client/app restart (`TestClient` tear-down & fresh boot reading persisted SQLite) -> exact state retained | `test_user_journeys_e2e.py` | **PASS** |
| **L** | `/health` zero-DB liveness returns `200`; cold PostgreSQL restart recovery verified cleanly (`202.14 ms`) | `test_user_journeys_e2e.py` + `validate_postgres18.py` | **PASS** |

## Interactive Browser Note

- Live Chromium CDP verified `11` desktop routes (`1280x800`) and `7` mobile routes (`390x844`) with zero horizontal overflow (`overflowPx <= 0`), zero console errors, zero `>=400` failed HTTP requests, working `Modal` Escape/focus behavior, working Light/Dark theme switch, and `CommandPalette` `role="dialog"` accessibility.
- Client-side expense form validation blocked saving when `expense_type_id` was not selected (no API request emitted; `failedRequests: []`).
