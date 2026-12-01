# MoneyTrack — Database & Multi-Tenant Isolation Audit (`Phase 09`)

**Audit Date:** 2026-12-01  
**Engines Validated:** Local SQLite (`backend/tests` temp DBs + preserved `backend/data/moneytrack.db`) and Disposable PostgreSQL 18 (`validate_postgres18.py`).

## 1. Schema, Constraint & Migration Integrity (`0001`–`0015`)

- **New Revision Added (`0015_tenant_income_transfer_idempotency.py`):**
  - Previously, `incomes.idempotency_key` and `account_transfers.idempotency_key` carried single-column `unique=True` constraints in SQLAlchemy models and DB migrations, causing User B to collide (`IntegrityError`) if using the same offline key string as User A.
  - Added migration `0015` (shortened revision ID `0015_tenant_inc_tr_idemp` — `24` chars to respect PostgreSQL `alembic_version.version_num` `VARCHAR(32)` limit caught during PG 18 validation) dropping global unique constraints and adding composite `uq_incomes_user_idempotency_key` (`["user_id", "idempotency_key"]`) and `uq_account_transfers_user_idempotency_key` (`["user_id", "idempotency_key"]`), mirrored in `Income` and `AccountTransfer` models.

## 2. Live PostgreSQL 18 Validation Results (`validate_postgres18.py`)

Executed against a fresh disposable PostgreSQL 18 cluster (`127.0.0.1:5439`, cleaned up completely after test completion):

| Check | Observed Result |
|---|---|
| Full chain `alembic upgrade head` (`0001` -> `0015`) | **PASS** (`7,791.81 ms`, `0015_tenant_inc_tr_idemp (head)`) |
| Schema introspection (`user_external_identities`, FK cascade, composite indexes) | **PASS** |
| Downgrade & re-upgrade (`0015` -> `0014_identities_and_indexes` -> `head`) | **PASS** |
| Warm `/health` median latency (10 runs, 0 DB queries) | `5.31 ms` |
| Warm `/api/analytics/dashboard` median latency (10 runs) | `26.68 ms` |
| Warm `/api/expenses` median latency (10 runs) | `12.26 ms` |
| Cold-restart / `pool_pre_ping` first-request recovery after `pg_ctl restart` | `202.14 ms` (**PASS**) |
| Active DB connections (`pg_stat_activity`) after health check | `1` (zero keep-alive leakage) |

## 3. Serverless Zero-Waste / No Keep-Alive Compliance

- Confirmed `KEEP_ALIVE_ENABLED: "false"` in `render.yaml` and `startKeepAliveService()` no-op behavior verified in Vitest (`auditRegressions.test.ts`), preserving database auto-suspend behavior without synthetic pings.

## 4. Multi-Tenant Isolation Proof

- Verified across `test_financial_oracle_e2e.py`, `test_backup_restore_e2e.py`, `test_user_journeys_e2e.py`, and `test_post_restructuring_validation.py` that User B cannot read or mutate User A's accounts, categories, expenses, incomes, transfers, CSV exports, or JSON backups, while shared idempotency keys (`Idempotency-Key`) succeed independently across tenants for Expenses, Incomes, and Transfers.
