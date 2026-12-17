"""Add milestone_media.taken_at and sort_index

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-17

- ``taken_at``: optional capture time from EXIF (timezone-aware).
- ``sort_index``: dense 0-based order within a milestone (not upload time).
- Existing rows: ``taken_at`` null; ``sort_index`` by ``(created_at, id)`` per milestone.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0015"
down_revision: Union[str, Sequence[str], None] = "0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "milestone_media",
        sa.Column("taken_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "milestone_media",
        sa.Column(
            "sort_index",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
    )

    conn = op.get_bind()
    rows = conn.execute(
        sa.text(
            "SELECT id, milestone_id FROM milestone_media "
            "ORDER BY milestone_id ASC, created_at ASC, id ASC"
        )
    ).fetchall()
    current_mid: int | None = None
    idx = 0
    for row in rows:
        mid = int(row[1])
        if mid != current_mid:
            current_mid = mid
            idx = 0
        conn.execute(
            sa.text("UPDATE milestone_media SET sort_index = :idx WHERE id = :id"),
            {"idx": idx, "id": int(row[0])},
        )
        idx += 1


def downgrade() -> None:
    op.drop_column("milestone_media", "sort_index")
    op.drop_column("milestone_media", "taken_at")
