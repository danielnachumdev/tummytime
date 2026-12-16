"""Daily routine catalog + per-day checks

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-16

- ``routine_items``: seeded age-band activity catalog (en/he + optional media JSON).
- ``routine_day_checks``: family-shared checked state keyed by baby + local date + item key.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: Union[str, Sequence[str], None] = "0011"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "routine_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("key", sa.String(64), nullable=False, unique=True),
        sa.Column("days_from", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("days_to", sa.Integer(), nullable=False, server_default="365"),
        sa.Column("sort", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("category", sa.String(32), nullable=False, server_default="care"),
        sa.Column("title_en", sa.String(200), nullable=False),
        sa.Column("body_en", sa.Text(), nullable=False),
        sa.Column("title_he", sa.String(200), nullable=False),
        sa.Column("body_he", sa.Text(), nullable=False),
        sa.Column("media_json", sa.Text(), nullable=False, server_default="[]"),
    )
    op.create_table(
        "routine_day_checks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baby_id", sa.Integer(), sa.ForeignKey("babies.id"), nullable=False),
        sa.Column("local_date", sa.Date(), nullable=False),
        sa.Column("item_key", sa.String(64), nullable=False),
        sa.Column("checked", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("baby_id", "local_date", "item_key"),
    )
    op.create_index(
        "ix_routine_day_checks_baby_date",
        "routine_day_checks",
        ["baby_id", "local_date"],
    )


def downgrade() -> None:
    op.drop_index("ix_routine_day_checks_baby_date", table_name="routine_day_checks")
    op.drop_table("routine_day_checks")
    op.drop_table("routine_items")
