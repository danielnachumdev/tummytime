"""App admin via RBAC user_roles (drop users.is_app_admin)

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-15

- ``user_roles`` assigns app-scoped system roles (``app_admin``).
- Seed ``app:admin`` permission + ``app_admin`` role.
- Copy existing ``users.is_app_admin`` rows into ``user_roles``, then drop the column.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: Union[str, Sequence[str], None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "user_roles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "role_id",
            sa.Integer(),
            sa.ForeignKey("roles.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.UniqueConstraint("user_id", "role_id"),
    )

    op.execute(
        "INSERT INTO permissions (code, description) "
        "SELECT 'app:admin', 'Manage users, roles, families, and invites across the app' "
        "WHERE NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'app:admin')"
    )
    op.execute(
        "INSERT INTO roles (name, description, is_system) "
        "SELECT 'app_admin', 'App-wide administrator (users, roles, families, invites)', 1 "
        "WHERE NOT EXISTS (SELECT 1 FROM roles WHERE name = 'app_admin')"
    )
    op.execute(
        "INSERT INTO role_permissions (role_id, permission_id) "
        "SELECT r.id, p.id FROM roles r, permissions p "
        "WHERE r.name = 'app_admin' AND p.code = 'app:admin' "
        "AND NOT EXISTS ("
        "  SELECT 1 FROM role_permissions rp "
        "  WHERE rp.role_id = r.id AND rp.permission_id = p.id"
        ")"
    )
    op.execute(
        "INSERT INTO user_roles (user_id, role_id) "
        "SELECT u.id, r.id FROM users u, roles r "
        "WHERE u.is_app_admin = 1 AND r.name = 'app_admin'"
    )

    with op.batch_alter_table("users") as batch:
        batch.drop_column("is_app_admin")


def downgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "is_app_admin", sa.Boolean(), nullable=False, server_default=sa.text("0")
        ),
    )
    op.execute(
        "UPDATE users SET is_app_admin = 1 "
        "WHERE id IN ("
        "  SELECT ur.user_id FROM user_roles ur "
        "  JOIN roles r ON r.id = ur.role_id "
        "  WHERE r.name = 'app_admin'"
        ")"
    )
    op.drop_table("user_roles")
    op.execute(
        "DELETE FROM role_permissions WHERE role_id IN "
        "(SELECT id FROM roles WHERE name = 'app_admin')"
    )
    op.execute("DELETE FROM roles WHERE name = 'app_admin'")
    op.execute("DELETE FROM permissions WHERE code = 'app:admin'")
