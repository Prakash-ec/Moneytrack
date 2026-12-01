# MoneyTrack Performance Optimization Report

## 1. Bottlenecks Identified & Resolved

| Area | Before | Optimization Applied | Code Reference |
|---|---|---|---|
| Overview Initial Load | 6–7 separate HTTP requests on mount (`analytics/summary`, `by-type`, `trends`, `cashflow`, `expenses`, `budgets/summary`, `notifications`) | Consolidated into 1 HTTP request `GET /api/analytics/dashboard`; period `Expense` rows queried once and reused across summary, breakdown, trends, and recent expenses | `backend/app/services/analytics.py` (`dashboard`), `frontend/src/pages/HomePage.tsx` |
| Budget Summary Queries | N+1 query loop calling `calculate_category_spending()` per category budget | Replaced with single `GROUP BY` query `calculate_all_category_spending()` so `build_budget_summary()` executes 2 aggregate queries total | `backend/app/services/budgets.py` |
| Auth Startup Blocking | `AuthProvider` blocked first paint behind `/api/auth/me` round-trip | Renders cached shell immediately (`isLoading=false` when token + user exist locally), validates session & setup status concurrently via `Promise.allSettled` | `frontend/src/providers/AuthProvider.tsx` |
| Duplicate In-Flight Fetches | Parallel mounts firing identical GET endpoints issued duplicate requests | Added `inflightRequests` deduplication map in `useApiQuery` | `frontend/src/hooks/useApiQuery.ts` |
| Database Query Paths | Unindexed composite user+date / user+status filters | Added `ix_expenses_user_date`, `ix_incomes_user_date`, `ix_security_alerts_user_status`, `ix_notification_logs_user_read` | `backend/alembic/versions/0014_identities_and_indexes.py` |

## 2. Measured Micro-Benchmarks

Run via scratch harness `measure_perf.py` against in-process FastAPI `TestClient` with SQLite (`RUN_STARTUP_MIGRATIONS=false`, `KEEP_ALIVE_ENABLED=false`):

| Metric / Endpoint | Observed Result |
|---|---|
| App import time (`app.main`) | `3208.47 ms` |
| Local SQLite schema init | `500.38 ms` |
| `GET /health` (0-DB liveness) | Median `4.56 ms` (min `3.25 ms`, max `57.29 ms`) |
| `GET /api/analytics/dashboard` (consolidated) | Median `22.09 ms` (min `18.81 ms`, max `38.75 ms`) |
| `GET /api/budgets/summary` | Median `10.29 ms` (min `8.87 ms`, max `14.63 ms`) |
| `GET /api/expenses` (paginated) | Median `10.43 ms` (min `8.50 ms`, max `24.98 ms`) |
| 5-call subset (`summary`, `by-type`, `trends`, `cashflow`, `expenses`) in-process | Median `13.33 ms` (excludes `budgets/summary` + `notifications/unread-count` and network/TLS RTT) |

> Note: Over public HTTPS + serverless PostgreSQL cold wakeups, collapsing 7 parallel requests into 1 `GET /api/analytics/dashboard` call avoids repeated JWT middleware overhead, concurrent connection pool contention, and browser connection queuing, even when SQLite loopback ASGI calls have negligible transport latency.

## 3. Frontend Production Bundle Metrics

Measured from Vite production build (`npm --prefix frontend run build`, Vite 6.4.5):
- `index.html`: `1.90 kB` (gzip `0.79 kB`)
- Main entry bundle `index-*.js`: `83.93 kB` (gzip `23.99 kB`)
- Lazy route chunks: `HomePage` `24.81 kB` (gzip `6.78 kB`), `BudgetsPage` `10.88 kB` (gzip `3.50 kB`), `AnalyticsPage` `2.76 kB` (gzip `1.31 kB`)
- Shared vendor chunks cleanly split (`charts`, `vendor`, `forms`, `router`, `icons`)
