"""Birth head circumference migration keeps existing baby rows nullable."""

from __future__ import annotations

import sqlalchemy as sa
from alembic.config import Config

from alembic import command


def test_birth_head_migration_adds_nullable_column_and_downgrades(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "birth-head.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings

    get_settings.cache_clear()
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0032")
    engine = sa.create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.exec_driver_sql("INSERT INTO families (id, name) VALUES (1, 'Demo Family')")
        conn.exec_driver_sql(
            "INSERT INTO babies (id, family_id, name, birth_date, active) "
            "VALUES (1, 1, 'Demo Baby', '2026-01-15', 1)"
        )

    command.upgrade(cfg, "0033")
    with engine.begin() as conn:
        value = conn.exec_driver_sql("SELECT birth_head_cm FROM babies WHERE id = 1").one()
    assert value[0] is None

    command.downgrade(cfg, "0032")
    with engine.begin() as conn:
        columns = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(babies)")}
    assert "birth_head_cm" not in columns
    engine.dispose()
