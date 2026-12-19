"""Decouple users from login credentials

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-20

Account fields stay on ``users``. Each way a person signs in lives in
``auth_identities``. Existing password hashes are copied onto one
``password`` identity per user, then ``users.password_hash`` is dropped.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0020"
down_revision: str | Sequence[str] | None = "0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "auth_identities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("subject", sa.String(length=320), nullable=False),
        sa.Column("secret_hash", sa.String(length=255), nullable=True),
        sa.Column("email", sa.String(length=320), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("provider", "subject", name="uq_auth_identities_provider_subject"),
    )
    op.create_index("ix_auth_identities_user_id", "auth_identities", ["user_id"])
    op.execute(
        sa.text(
            "INSERT INTO auth_identities (user_id, provider, subject, secret_hash, email) "
            "SELECT id, 'password', email, password_hash, email FROM users"
        )
    )
    with op.batch_alter_table("users") as batch:
        batch.drop_column("password_hash")


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("password_hash", sa.String(length=255), nullable=True))
    op.execute(
        sa.text(
            "UPDATE users SET password_hash = ("
            "SELECT secret_hash FROM auth_identities "
            "WHERE auth_identities.user_id = users.id "
            "AND auth_identities.provider = 'password'"
            ")"
        )
    )
    op.execute(sa.text("UPDATE users SET password_hash = '' WHERE password_hash IS NULL"))
    with op.batch_alter_table("users") as batch:
        batch.alter_column("password_hash", existing_type=sa.String(length=255), nullable=False)
    op.drop_index("ix_auth_identities_user_id", table_name="auth_identities")
    op.drop_table("auth_identities")
