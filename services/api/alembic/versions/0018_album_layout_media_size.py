"""Add media width/height and milestones.album_layout

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-18

- ``milestone_media.width`` / ``height``: optional display size from the
  uploaded image (EXIF orientation respected). Null for video/audio or when
  size cannot be read; existing rows stay null (layout scoring treats as neutral).
- ``milestones.album_layout``: optional parent override template id; null = auto.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0018"
down_revision: str | Sequence[str] | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "milestone_media",
        sa.Column("width", sa.Integer(), nullable=True),
    )
    op.add_column(
        "milestone_media",
        sa.Column("height", sa.Integer(), nullable=True),
    )
    op.add_column(
        "milestones",
        sa.Column("album_layout", sa.String(64), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("milestones", "album_layout")
    op.drop_column("milestone_media", "height")
    op.drop_column("milestone_media", "width")
