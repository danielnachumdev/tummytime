"""baby birth weight and height

Revision ID: 0004
Revises: 0003
Create Date: 2026-05-14

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, Sequence[str], None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("babies", sa.Column("birth_weight_kg", sa.Float(), nullable=True))
    op.add_column("babies", sa.Column("birth_height_cm", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("babies", "birth_height_cm")
    op.drop_column("babies", "birth_weight_kg")
