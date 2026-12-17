"""Add album_share_links for read-only external album shares

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-17

- ``album_share_links``: named, revocable, optionally expiring share tokens
  (hashed secret; plaintext shown once at create).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016"
down_revision: Union[str, Sequence[str], None] = "0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "album_share_links",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baby_id", sa.Integer(), sa.ForeignKey("babies.id", ondelete="CASCADE"), nullable=False),
        sa.Column(
            "family_id",
            sa.Integer(),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("token_prefix", sa.String(16), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_by_user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index("ix_album_share_links_baby_id", "album_share_links", ["baby_id"])
    op.create_index("ix_album_share_links_family_id", "album_share_links", ["family_id"])


def downgrade() -> None:
    op.drop_index("ix_album_share_links_family_id", table_name="album_share_links")
    op.drop_index("ix_album_share_links_baby_id", table_name="album_share_links")
    op.drop_table("album_share_links")
