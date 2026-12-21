"""Add care detail fields, head circumference, and pump sessions

Revision ID: 0026
Revises: 0025
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0026"
down_revision: str | Sequence[str] | None = "0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("care_events", sa.Column("amount", sa.Float(), nullable=True))
    op.add_column("care_events", sa.Column("amount_unit", sa.String(length=16), nullable=True))
    op.add_column("care_events", sa.Column("label", sa.String(length=200), nullable=True))
    op.add_column("care_events", sa.Column("detail", sa.String(length=500), nullable=True))
    op.add_column("care_events", sa.Column("milk_kind", sa.String(length=16), nullable=True))
    op.add_column("care_events", sa.Column("start_side", sa.String(length=8), nullable=True))
    op.add_column("measurements", sa.Column("head_cm", sa.Float(), nullable=True))
    op.create_table(
        "pump_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("family_id", sa.Integer(), sa.ForeignKey("families.id"), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("start_side", sa.String(length=8), nullable=True),
        sa.Column("left_duration_seconds", sa.Integer(), nullable=True),
        sa.Column("right_duration_seconds", sa.Integer(), nullable=True),
        sa.Column("left_amount_ml", sa.Float(), nullable=True),
        sa.Column("right_amount_ml", sa.Float(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("reporter_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_pump_sessions_family_id", "pump_sessions", ["family_id"])


def downgrade() -> None:
    op.drop_index("ix_pump_sessions_family_id", table_name="pump_sessions")
    op.drop_table("pump_sessions")
    op.drop_column("measurements", "head_cm")
    op.drop_column("care_events", "start_side")
    op.drop_column("care_events", "milk_kind")
    op.drop_column("care_events", "detail")
    op.drop_column("care_events", "label")
    op.drop_column("care_events", "amount_unit")
    op.drop_column("care_events", "amount")
