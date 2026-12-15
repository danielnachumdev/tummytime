"""Rename care_events.created_by_user_id to reporter_user_id

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-15

Exposes who logged or last updated a care event as ``reporter_user_id``.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: Union[str, Sequence[str], None] = "0007"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("care_events") as batch:
        batch.alter_column(
            "created_by_user_id",
            new_column_name="reporter_user_id",
            existing_type=sa.Integer(),
            existing_nullable=False,
        )


def downgrade() -> None:
    with op.batch_alter_table("care_events") as batch:
        batch.alter_column(
            "reporter_user_id",
            new_column_name="created_by_user_id",
            existing_type=sa.Integer(),
            existing_nullable=False,
        )
