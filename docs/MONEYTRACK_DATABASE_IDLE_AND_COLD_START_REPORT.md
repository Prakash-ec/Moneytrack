# MoneyTrack Database Idle & Cold-Start Behavior Report

## 1. Zero Artificial Keep-Alive Policy Compliance

- **No GitHub keep-alive cron**: `.github/workflows/keep_alive.yml` remains absent.
- **No frontend keep-alive polling**: `frontend/src/services/keepAlive.ts` (`startKeepAliveService`) is a no-op stub verified by Vitest (`auditRegressions.test.ts` confirms zero `fetch` calls and zero `setInterval` timers).
- **No mount-time DB status queries**: Removed `DatabaseStatus` / unsolicited `/health/db` checks on `AppLayout` mount so viewing static/cached UI never wakes a scaled-to-zero PostgreSQL instance unnecessarily.
- **Health endpoint split**: `GET /health` returns liveness cleanly without issuing `SELECT 1` against PostgreSQL (measured `4.56 ms` median, 0 DB calls).

## 2. Connection Pool & Cold-Start Resilience

Updated `backend/app/db/session.py` (`_engine_kwargs`) for PostgreSQL connections:
- `pool_pre_ping=True` — gracefully recycles stale connections after DB scale-to-zero suspend.
- `pool_recycle=270` — recycles pooled connections before typical 5-minute serverless idle cutoffs.
- `pool_size=5`, `max_overflow=5`, `pool_timeout=30` — keeps connection footprint small and bounded on free/starter Postgres tiers.
- `connect_args={"connect_timeout": 10}` — bounds initial TCP/TLS dial wait during cold DB wakeups rather than hanging workers indefinitely.

## 3. Frontend Cold-Start UX Handling

- `frontend/src/providers/AuthProvider.tsx` displays cached user shell immediately on reload when `localStorage` holds a token and user object, validating `/api/auth/me` in the background.
- Transient network/5xx errors caused by a cold-starting backend or sleeping DB preserve the cached session instead of unexpectedly logging the user out (only explicit HTTP `401`/`403` clears the token).
- `frontend/src/hooks/useApiQuery.ts` surfaces `isCached` and `lastUpdatedAt` state, allowing `HomePage.tsx` to display `Saved snapshot · Syncing live…` while live dashboard data loads and `Live synced` once refreshed.

## 4. Environment Boundary Note

No production Neon or Aiven credentials were modified, migrated, or queried during this cycle. Local development & live browser preview ran exclusively against an isolated scratch SQLite database (`RUN_STARTUP_MIGRATIONS=false`, `KEEP_ALIVE_ENABLED=false`).
