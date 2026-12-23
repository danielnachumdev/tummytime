"""Beta requests name the family space

Revision ID: 0031
Revises: 0030
Create Date: 2026-12-23

The request form now asks for the family name (the parent adds their own name
when accepting the invite). New rows store ``family_name`` and leave
``display_name`` empty; older rows keep their requester ``display_name``.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0031"
down_revision: str | Sequence[str] | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("beta_access_requests") as batch:
        batch.add_column(sa.Column("family_name", sa.String(length=200), nullable=True))
        batch.alter_column("display_name", existing_type=sa.String(length=200), nullable=True)


def downgrade() -> None:
    op.execute(
        "UPDATE beta_access_requests SET display_name = family_name WHERE display_name IS NULL"
    )
    with op.batch_alter_table("beta_access_requests") as batch:
        batch.alter_column("display_name", existing_type=sa.String(length=200), nullable=False)
        batch.drop_column("family_name")
