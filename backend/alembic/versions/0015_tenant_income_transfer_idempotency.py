"""Scope incomes and account_transfers idempotency_key uniqueness by user_id.

Revision ID: 0015_tenant_inc_tr_idemp
Revises: 0014_identities_and_indexes
Create Date: 2026-11-27
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0015_tenant_inc_tr_idemp"
down_revision: str | None = "0014_identities_and_indexes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _drop_single_column_uniques(
    table_name: str,
    col_name: str,
    inspector: sa.Inspector,
) -> None:
    """Drop global unique constraints and unique indexes targeting only col_name."""
    uniques = inspector.get_unique_constraints(table_name)
    indexes = inspector.get_indexes(table_name)
    dropped_constraints: set[str] = set()

    with op.batch_alter_table(table_name) as batch_op:
        for uq in uniques:
            name = uq.get("name")
            if uq.get("column_names") == [col_name] and name:
                batch_op.drop_constraint(name, type_="unique")
                dropped_constraints.add(name)
        for idx in indexes:
            name = idx.get("name")
            if (
                idx.get("unique")
                and idx.get("column_names") == [col_name]
                and name
                and name not in dropped_constraints
            ):
                batch_op.drop_index(name)


def _upgrade_table(bind: sa.Connection, table_name: str, uq_name: str, idx_name: str) -> None:
    inspector = sa.inspect(bind)
    if table_name not in inspector.get_table_names():
        return

    _drop_single_column_uniques(table_name, "idempotency_key", inspector)
    inspector = sa.inspect(bind)

    existing_uq = {uq.get("name") for uq in inspector.get_unique_constraints(table_name)}
    existing_idx = {idx.get("name") for idx in inspector.get_indexes(table_name)}

    with op.batch_alter_table(table_name) as batch_op:
        if idx_name not in existing_idx:
            batch_op.create_index(idx_name, ["idempotency_key"], unique=False)
        if uq_name not in existing_uq:
            batch_op.create_unique_constraint(uq_name, ["user_id", "idempotency_key"])


def _downgrade_table(bind: sa.Connection, table_name: str, uq_name: str, single_uq_name: str) -> None:
    inspector = sa.inspect(bind)
    if table_name not in inspector.get_table_names():
        return

    existing_uq = {uq.get("name") for uq in inspector.get_unique_constraints(table_name)}
    with op.batch_alter_table(table_name) as batch_op:
        if uq_name in existing_uq:
            batch_op.drop_constraint(uq_name, type_="unique")
        batch_op.create_unique_constraint(single_uq_name, ["idempotency_key"])


def upgrade() -> None:
    bind = op.get_bind()
    _upgrade_table(bind, "incomes", "uq_incomes_user_idempotency_key", "ix_incomes_idempotency_key")
    _upgrade_table(
        bind,
        "account_transfers",
        "uq_account_transfers_user_idempotency_key",
        "ix_account_transfers_idempotency_key",
    )


def downgrade() -> None:
    bind = op.get_bind()
    _downgrade_table(
        bind,
        "account_transfers",
        "uq_account_transfers_user_idempotency_key",
        "uq_account_transfers_idempotency_key",
    )
    _downgrade_table(
        bind,
        "incomes",
        "uq_incomes_user_idempotency_key",
        "uq_incomes_idempotency_key",
    )
