"""Add user_external_identities mapping table and query performance indexes.

Revision ID: 0014_identities_and_indexes
Revises: 0013_tenancy_constraints
Create Date: 2026-11-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014_identities_and_indexes"
down_revision: str | None = "0013_tenancy_constraints"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _ensure_index(inspector: sa.Inspector, table: str, index_name: str, columns: list[str]) -> None:
    if table not in inspector.get_table_names():
        return
    existing = {idx.get("name") for idx in inspector.get_indexes(table)}
    if index_name not in existing:
        op.create_index(index_name, table, columns, unique=False)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "user_external_identities" not in tables:
        op.create_table(
            "user_external_identities",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "user_id",
                sa.Integer(),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("provider", sa.String(length=32), nullable=False),
            sa.Column("external_uid", sa.String(length=191), nullable=False),
            sa.Column("email", sa.String(length=255), nullable=True),
            sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint(
                "provider",
                "external_uid",
                name="uq_user_external_identity_provider_uid",
            ),
        )
        op.create_index(
            "ix_user_external_identities_user_id",
            "user_external_identities",
            ["user_id"],
            unique=False,
        )
        op.create_index(
            "ix_user_external_identities_provider",
            "user_external_identities",
            ["provider"],
            unique=False,
        )
        op.create_index(
            "ix_user_external_identities_external_uid",
            "user_external_identities",
            ["external_uid"],
            unique=False,
        )

    inspector = sa.inspect(bind)
    _ensure_index(inspector, "expenses", "ix_expenses_user_date", ["user_id", "expense_date"])
    _ensure_index(inspector, "incomes", "ix_incomes_user_date", ["user_id", "income_date"])
    _ensure_index(inspector, "security_alerts", "ix_security_alerts_user_status", ["user_id", "status"])
    _ensure_index(inspector, "notification_logs", "ix_notification_logs_user_read", ["user_id", "is_read"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    for table, idx in [
        ("notification_logs", "ix_notification_logs_user_read"),
        ("security_alerts", "ix_security_alerts_user_status"),
        ("incomes", "ix_incomes_user_date"),
        ("expenses", "ix_expenses_user_date"),
    ]:
        if table in inspector.get_table_names():
            existing = {i.get("name") for i in inspector.get_indexes(table)}
            if idx in existing:
                op.drop_index(idx, table_name=table)

    if "user_external_identities" in inspector.get_table_names():
        op.drop_table("user_external_identities")
