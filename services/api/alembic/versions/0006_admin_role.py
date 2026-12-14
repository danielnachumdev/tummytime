"""Add family admin role mapping

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-14

Promote family creators (legacy membership role ``owner``) to ``admin``.
Invited co-parents remain ``parent``. RBAC catalog (``users:admin`` permission
and ``admin`` role) is seeded idempotently by ``rbac_seeder`` on app startup.

"""

from typing import Sequence, Union

from alembic import op

revision: str = "0006"
down_revision: Union[str, Sequence[str], None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "UPDATE family_memberships SET role = 'admin' WHERE role = 'owner'"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE family_memberships SET role = 'owner' WHERE role = 'admin'"
    )
