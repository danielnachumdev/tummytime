"""Generalize share links and copy existing album shares

Revision ID: 0023
Revises: 0022
Create Date: 2026-12-20

Keeps ``album_share_links`` in place and copies every minted album share
(token hash, name, expiry, revoke state) into ``share_links``.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0023"
down_revision: str | Sequence[str] | None = "0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "share_links",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("baby_id", sa.Integer(), sa.ForeignKey("babies.id", ondelete="CASCADE"), nullable=False),
        sa.Column(
            "family_id",
            sa.Integer(),
            sa.ForeignKey("families.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column("resource_key", sa.String(32), nullable=True),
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
    op.create_index("ix_share_links_baby_id", "share_links", ["baby_id"])
    op.create_index("ix_share_links_family_id", "share_links", ["family_id"])
    op.create_index("ix_share_links_kind", "share_links", ["kind"])
    op.execute(
        sa.text(
            """
            INSERT INTO share_links (
                id, baby_id, family_id, kind, resource_key, name, token_hash,
                token_prefix, expires_at, revoked_at, created_by_user_id, created_at
            )
            SELECT
                id, baby_id, family_id, 'album', NULL, name, token_hash,
                token_prefix, expires_at, revoked_at, created_by_user_id, created_at
            FROM album_share_links
            """
        )
    )


def downgrade() -> None:
    op.drop_index("ix_share_links_kind", table_name="share_links")
    op.drop_index("ix_share_links_family_id", table_name="share_links")
    op.drop_index("ix_share_links_baby_id", table_name="share_links")
    op.drop_table("share_links")
