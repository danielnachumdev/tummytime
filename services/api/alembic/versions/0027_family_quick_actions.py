"""Store family quick-action preferences

Revision ID: 0027
Revises: 0026
Create Date: 2026-12-21
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0027"
down_revision: str | Sequence[str] | None = "0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Existing families keep today's quick-log tiles. Later kinds stay off until chosen.
# The stored JSON has no onboarding_complete key, which the API treats as finished.
_DEFAULT = (
    '{"quick_actions":["feed_left","feed_right","feed_bottle",'
    '"pee","poop","sleep","wakeup","tummytime"]}'
)


def upgrade() -> None:
    op.add_column(
        "families",
        sa.Column(
            "preferences_json",
            sa.Text(),
            nullable=False,
            server_default=_DEFAULT,
        ),
    )


def downgrade() -> None:
    op.drop_column("families", "preferences_json")
