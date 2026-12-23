"""Emailed invites and beta waitlist

Revision ID: 0030
Revises: 0029
Create Date: 2026-12-23

Invites remember when their current link was delivered by email, so accepting
an emailed, email-bound invite proves the address without a second code.
Rejected beta requests get a single-purpose hashed token that moves them onto
the waitlist when the requester asks to hear about open spots.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0030"
down_revision: str | Sequence[str] | None = "0029"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "family_invites",
        sa.Column("emailed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "beta_access_requests",
        sa.Column("waitlist_token_hash", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "beta_access_requests",
        sa.Column("waitlisted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_beta_access_requests_waitlist_token_hash",
        "beta_access_requests",
        ["waitlist_token_hash"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        "ix_beta_access_requests_waitlist_token_hash",
        table_name="beta_access_requests",
    )
    with op.batch_alter_table("beta_access_requests") as batch:
        batch.drop_column("waitlisted_at")
        batch.drop_column("waitlist_token_hash")
    with op.batch_alter_table("family_invites") as batch:
        batch.drop_column("emailed_at")
