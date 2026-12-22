"""Shared per-baby sleep timer

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-22

Active sleep sessions are persisted so every family parent can see the same
timer. Starting logs a sleep event; stopping writes the duration and a wakeup.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0028"
down_revision: str | Sequence[str] | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "sleep_timers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baby_id", sa.Integer(), sa.ForeignKey("babies.id"), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "started_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column(
            "sleep_event_id",
            sa.Integer(),
            sa.ForeignKey("care_events.id"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("baby_id", name="uq_sleep_timers_baby_id"),
    )


def downgrade() -> None:
    op.drop_table("sleep_timers")
