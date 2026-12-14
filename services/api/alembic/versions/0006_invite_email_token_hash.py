"""Store hashed invite tokens and optional bound email

Revision ID: 0006_invite_email
Revises: 0005
Create Date: 2026-12-14

Note: revision id avoids colliding with parallel admin RBAC ``0006`` on
``feat/admin-rbac``. After that lands on main, rebase this chain onto it.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_invite_email"
down_revision: Union[str, Sequence[str], None] = "0005"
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
