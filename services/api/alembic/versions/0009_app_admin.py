"""App-wide admin replaces family-level admin

Revision ID: 0009
Revises: 0008
Create Date: 2026-12-15

- ``users.is_app_admin`` / ``users.disabled_at`` / ``users.session_epoch``.
- ``family_invites.role``: membership role granted on accept (default ``parent``).
- The earliest user (lowest id) becomes the app admin so the existing install
  keeps an administrator.
- Family ``admin`` / legacy ``owner`` memberships become ``parent``.
- The family ``admin`` RBAC role and the ``users:admin`` / ``family:invite``
  permissions are removed; tokens downscoped to ``admin`` become undownscoped
  (equivalent, since ``admin`` held every permission).
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: Union[str, Sequence[str], None] = "0008"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_OBSOLETE_PERMISSIONS = "('users:admin', 'family:invite')"


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "is_app_admin", sa.Boolean(), nullable=False, server_default=sa.text("0")
        ),
    )
    op.add_column(
        "users", sa.Column("disabled_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "users",
        sa.Column(
            "session_epoch", sa.Integer(), nullable=False, server_default=sa.text("0")
        ),
    )
    op.add_column(
        "family_invites",
        sa.Column(
            "role", sa.String(length=32), nullable=False, server_default="parent"
        ),
    )

    op.execute(
        "UPDATE users SET is_app_admin = 1 "
        "WHERE id = (SELECT MIN(id) FROM users)"
    )
    op.execute(
        "UPDATE family_memberships SET role = 'parent' "
        "WHERE role IN ('admin', 'owner')"
    )

    op.execute(
        "UPDATE api_tokens SET role_id = NULL "
        "WHERE role_id IN (SELECT id FROM roles WHERE name = 'admin')"
    )
    op.execute(
        "DELETE FROM role_permissions "
        "WHERE role_id IN (SELECT id FROM roles WHERE name = 'admin')"
    )
    op.execute("DELETE FROM roles WHERE name = 'admin'")
    op.execute(
        "DELETE FROM role_permissions WHERE permission_id IN "
        f"(SELECT id FROM permissions WHERE code IN {_OBSOLETE_PERMISSIONS})"
    )
    op.execute(f"DELETE FROM permissions WHERE code IN {_OBSOLETE_PERMISSIONS}")


def downgrade() -> None:
    # App admins regain the family admin membership role; the RBAC catalog is
    # re-seeded by the previous release's startup seeder.
    op.execute(
        "UPDATE family_memberships SET role = 'admin' "
        "WHERE user_id IN (SELECT id FROM users WHERE is_app_admin = 1)"
    )
    with op.batch_alter_table("family_invites") as batch:
        batch.drop_column("role")
    with op.batch_alter_table("users") as batch:
        batch.drop_column("session_epoch")
        batch.drop_column("disabled_at")
        batch.drop_column("is_app_admin")
