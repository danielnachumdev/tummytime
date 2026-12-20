"""Album share rows minted before share_links keep their configuration."""

from __future__ import annotations

import sqlalchemy as sa
from alembic.config import Config

from alembic import command


def test_upgrade_copies_album_share_links_without_changing_them(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "share-links.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings

    get_settings.cache_clear()
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0022")
    engine = sa.create_engine(f"sqlite:///{db_path}")
    with engine.begin() as conn:
        conn.exec_driver_sql(
            "INSERT INTO users (id, email, display_name, preferences_json) "
            "VALUES (1, 'parent@example.com', 'Demo Parent', '{}')"
        )
        conn.exec_driver_sql("INSERT INTO families (id, name) VALUES (1, 'Demo Family')")
        conn.exec_driver_sql(
            "INSERT INTO babies (id, family_id, name, birth_date, active) "
            "VALUES (1, 1, 'Demo Baby', '2026-01-01', 1)"
        )
        conn.exec_driver_sql(
            """
            INSERT INTO album_share_links (
                id, baby_id, family_id, name, token_hash, token_prefix,
                expires_at, revoked_at, created_by_user_id, created_at
            ) VALUES
            (4, 1, 1, 'Grandma', 'hash-keep', 'abcd1234',
             '2099-01-01 00:00:00', NULL, 1, '2026-03-01 00:00:00'),
            (5, 1, 1, 'Revoked guests', 'hash-revoked', 'zzzz9999',
             NULL, '2026-04-01 00:00:00', 1, '2026-03-02 00:00:00')
            """
        )

    command.upgrade(cfg, "0023")

    with engine.connect() as conn:
        copied = conn.exec_driver_sql(
            "SELECT id, kind, resource_key, name, token_hash, token_prefix, "
            "expires_at, revoked_at, created_by_user_id "
            "FROM share_links ORDER BY id"
        ).fetchall()
        legacy = conn.exec_driver_sql(
            "SELECT id, name, token_hash, revoked_at FROM album_share_links ORDER BY id"
        ).fetchall()
        conn.exec_driver_sql(
            """
            INSERT INTO share_links (
                baby_id, family_id, kind, name, token_hash, token_prefix, created_by_user_id
            ) VALUES (1, 1, 'celebration', 'Later', 'hash-new', 'newpref1', 1)
            """
        )
        new_id = conn.exec_driver_sql(
            "SELECT id FROM share_links WHERE token_hash = 'hash-new'"
        ).scalar()

    assert [tuple(row) for row in legacy] == [
        (4, "Grandma", "hash-keep", None),
        (5, "Revoked guests", "hash-revoked", "2026-04-01 00:00:00"),
    ]
    assert copied[0][0] == 4
    assert copied[0][1] == "album"
    assert copied[0][2] is None
    assert copied[0][3] == "Grandma"
    assert copied[0][4] == "hash-keep"
    assert copied[0][5] == "abcd1234"
    assert str(copied[0][6]).startswith("2099-01-01")
    assert copied[0][7] is None
    assert copied[0][8] == 1
    assert copied[1][0] == 5
    assert copied[1][3] == "Revoked guests"
    assert copied[1][7] is not None
    assert new_id is not None and int(new_id) > 5
