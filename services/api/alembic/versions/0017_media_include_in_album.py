"""Add milestone_media.include_in_album

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-17

Per-media flag: when false, the file stays on the milestone (gallery, firsts,
Wrapped) but is omitted from album preview, share links, and album exports.
Existing rows default to included.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0017"
down_revision: str | Sequence[str] | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "milestone_media",
        sa.Column(
            "include_in_album",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
    )


def downgrade() -> None:
    op.drop_column("milestone_media", "include_in_album")
