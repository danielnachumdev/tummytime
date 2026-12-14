"""Store hashed invite tokens and optional bound email

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-14

Chains after admin role ``0006``.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: Union[str, Sequence[str], None] = "0006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("family_invites") as batch:
        batch.add_column(sa.Column("email", sa.String(length=320), nullable=True))
        batch.alter_column(
            "token",
            new_column_name="token_hash",
            existing_type=sa.String(length=64),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("family_invites") as batch:
        batch.alter_column(
            "token_hash",
            new_column_name="token",
            existing_type=sa.String(length=64),
            existing_nullable=False,
        )
        batch.drop_column("email")
