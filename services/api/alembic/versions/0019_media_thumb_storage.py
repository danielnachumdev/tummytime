"""Add milestone_media.thumb_storage_key

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-18

Optional sibling JPEG preview for image media. New uploads generate a thumb
beside the original; older rows may stay null until the first /thumb request
lazy-generates one.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0019"
down_revision: str | Sequence[str] | None = "0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "milestone_media",
        sa.Column("thumb_storage_key", sa.String(length=500), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("milestone_media", "thumb_storage_key")
