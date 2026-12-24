"""Add optional birth head circumference on babies

Revision ID: 0033
Revises: 0032
Create Date: 2026-12-24

Birth weight and length already live on the baby row. Head circumference
is the matching optional birth measurement and stays nullable for existing
babies.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0033"
down_revision: str | Sequence[str] | None = "0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("babies") as batch:
        batch.add_column(sa.Column("birth_head_cm", sa.Float(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("babies") as batch:
        batch.drop_column("birth_head_cm")
