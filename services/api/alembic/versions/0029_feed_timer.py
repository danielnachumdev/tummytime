"""Shared per-baby feed timer

Revision ID: 0029
Revises: 0028
Create Date: 2026-12-22

When a family chooses timer feed logging, the active feed session is stored so
every parent sees the same elapsed time. Starting logs the feed; stopping writes
the duration.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0029"
down_revision: str | Sequence[str] | None = "0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "feed_timers",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baby_id", sa.Integer(), sa.ForeignKey("babies.id"), nullable=False),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "started_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id"),
            nullable=False,
        ),
        sa.Column(
            "feed_event_id",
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
        sa.UniqueConstraint("baby_id", name="uq_feed_timers_baby_id"),
    )


def downgrade() -> None:
    op.drop_table("feed_timers")
