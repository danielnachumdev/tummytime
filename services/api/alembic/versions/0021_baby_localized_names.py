"""Add English and Hebrew baby names

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-20

Existing ``babies.name`` values are copied into both locale columns so
current albums keep a name until a parent edits either language.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0021"
down_revision: str | Sequence[str] | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("babies", sa.Column("name_en", sa.String(length=200), nullable=True))
    op.add_column("babies", sa.Column("name_he", sa.String(length=200), nullable=True))
    op.execute(sa.text("UPDATE babies SET name_en = name, name_he = name"))


def downgrade() -> None:
    op.drop_column("babies", "name_he")
    op.drop_column("babies", "name_en")
