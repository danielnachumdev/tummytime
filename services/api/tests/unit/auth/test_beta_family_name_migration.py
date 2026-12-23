"""Beta requests gain family_name; legacy rows keep their requester display_name."""

from __future__ import annotations

import sqlalchemy as sa
from alembic.config import Config

from alembic import command


def test_upgrade_keeps_legacy_names_and_downgrade_restores_display_name(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "beta-family-name.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings

    get_settings.cache_clear()
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0030")
    engine = sa.create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "INSERT INTO beta_access_requests (id, display_name, email, locale, status) "
            "VALUES (1, 'Alex Parent', 'alex@example.com', 'en', 'pending')"
        )

    command.upgrade(cfg, "0031")
    with engine.begin() as conn:
        legacy = conn.exec_driver_sql(
            "SELECT display_name, family_name FROM beta_access_requests WHERE id = 1"
        ).one()
        conn.exec_driver_sql(
            "INSERT INTO beta_access_requests (id, family_name, email, locale, status) "
            "VALUES (2, 'The Demo family', 'requester@example.com', 'en', 'pending')"
        )
    assert tuple(legacy) == ("Alex Parent", None)

    command.downgrade(cfg, "0030")
    with engine.begin() as conn:
        names = (
            conn.exec_driver_sql("SELECT display_name FROM beta_access_requests ORDER BY id")
            .scalars()
            .all()
        )
        columns = {
            row[1] for row in conn.exec_driver_sql("PRAGMA table_info(beta_access_requests)")
        }
    assert names == ["Alex Parent", "The Demo family"]
    assert "family_name" not in columns
    engine.dispose()
