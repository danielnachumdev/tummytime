"""optional baby profile avatar

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-14

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, Sequence[str], None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "babies",
        sa.Column("avatar_storage_key", sa.String(500), nullable=True),
    )
    op.add_column(
        "babies",
        sa.Column("avatar_content_type", sa.String(128), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("babies", "avatar_content_type")
    op.drop_column("babies", "avatar_storage_key")
