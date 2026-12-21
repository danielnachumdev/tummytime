"""Existing users stay completed; the column default for new rows is pending."""

from __future__ import annotations

import sqlalchemy as sa
from alembic.config import Config

from alembic import command


def test_upgrade_marks_existing_users_completed_and_defaults_new_rows_pending(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "registration-status.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings

    get_settings.cache_clear()
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0024")
    engine = sa.create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "INSERT INTO users (id, email, display_name, preferences_json) "
            "VALUES (1, 'parent@example.com', 'Demo Parent', '{}')"
        )

    command.upgrade(cfg, "0025")

    with engine.begin() as conn:
        existing = conn.exec_driver_sql(
            "SELECT registration_status FROM users WHERE id = 1"
        ).scalar()
        conn.exec_driver_sql(
            "INSERT INTO users (id, email, display_name, preferences_json) "
            "VALUES (2, 'partner@example.com', 'Demo Partner', '{}')"
        )
        created = conn.exec_driver_sql(
            "SELECT registration_status FROM users WHERE id = 2"
        ).scalar()

    assert existing == "completed"
    assert created == "pending"
