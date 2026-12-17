"""Add milestones.kind for developmental vs memory moments

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-17

- ``milestones.kind``: ``developmental`` (default) or ``memory``.
- Existing rows backfilled to ``developmental``.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: Union[str, Sequence[str], None] = "0013"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "milestones",
        sa.Column(
            "kind",
            sa.String(32),
            nullable=False,
            server_default="developmental",
        ),
    )


def downgrade() -> None:
    op.drop_column("milestones", "kind")
