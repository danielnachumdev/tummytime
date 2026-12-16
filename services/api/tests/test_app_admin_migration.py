"""0009+0010 upgrade on a pre-app-admin database (fictional demo rows only)."""

import sqlalchemy as sa
from alembic.config import Config

from alembic import command


def _engine(tmp_path, monkeypatch) -> sa.Engine:
    db_path = tmp_path / "legacy.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()
    return sa.create_engine(f"sqlite:///{db_path}")


def _seed_legacy(conn: sa.Connection) -> None:
    conn.exec_driver_sql(
        "INSERT INTO users (id, email, display_name, password_hash, preferences_json) VALUES "
        "(1, 'owner@example.com', 'Demo Owner', 'x', '{}'), "
        "(2, 'partner@example.com', 'Demo Partner', 'x', '{}'), "
        "(3, 'other@example.com', 'Other Owner', 'x', '{}')"
    )
    conn.exec_driver_sql(
        "INSERT INTO families (id, name) VALUES (1, 'Demo Family'), (2, 'Other Family')"
    )
    conn.exec_driver_sql(
        "INSERT INTO family_memberships (family_id, user_id, role) VALUES "
        "(1, 1, 'admin'), (1, 2, 'parent'), (2, 3, 'owner')"
    )
    conn.exec_driver_sql(
        "INSERT INTO permissions (id, code, description) VALUES "
        "(1, 'care:read', ''), (2, 'users:admin', ''), (3, 'family:invite', '')"
    )
    conn.exec_driver_sql(
        "INSERT INTO roles (id, name, description, is_system) VALUES "
        "(1, 'admin', '', 1), (2, 'parent', '', 1)"
    )
    conn.exec_driver_sql(
        "INSERT INTO role_permissions (role_id, permission_id) VALUES "
        "(1, 1), (1, 2), (1, 3), (2, 1), (2, 3)"
    )
    conn.exec_driver_sql(
        "INSERT INTO api_tokens (id, user_id, name, token_hash, role_id) VALUES "
        "(1, 1, 'agent', 'hash-a', 1), (2, 2, 'agent', 'hash-b', 2)"
    )
    conn.exec_driver_sql(
        "INSERT INTO family_invites (family_id, token_hash, created_by_user_id, expires_at) "
        "VALUES (1, 'invite-hash', 1, '2099-01-01 00:00:00')"
    )


def test_upgrade_promotes_earliest_user_and_drops_family_admin(tmp_path, monkeypatch) -> None:
    engine = _engine(tmp_path, monkeypatch)
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "0008")
    with engine.begin() as conn:
        _seed_legacy(conn)

    command.upgrade(cfg, "head")

    with engine.connect() as conn:
        cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()}
        assert "is_app_admin" not in cols
        admins = (
            conn.exec_driver_sql(
                "SELECT ur.user_id FROM user_roles ur "
                "JOIN roles r ON r.id = ur.role_id "
                "WHERE r.name = 'app_admin' ORDER BY ur.user_id"
            )
            .scalars()
            .all()
        )
        assert admins == [1]
        assert (
            conn.exec_driver_sql(
                "SELECT COUNT(*) FROM users WHERE disabled_at IS NOT NULL OR session_epoch != 0"
            ).scalar()
            == 0
        )
        roles = conn.exec_driver_sql("SELECT DISTINCT role FROM family_memberships").scalars().all()
        assert roles == ["parent"]
        assert conn.exec_driver_sql("SELECT name FROM roles ORDER BY name").scalars().all() == [
            "app_admin",
            "parent",
        ]
        assert set(conn.exec_driver_sql("SELECT code FROM permissions").scalars().all()) == {
            "app:admin",
            "care:read",
        }
        assert conn.exec_driver_sql("SELECT COUNT(*) FROM role_permissions").scalar() == 2
        tokens = dict(conn.exec_driver_sql("SELECT id, role_id FROM api_tokens").tuples().all())
        assert tokens == {1: None, 2: 2}
        assert conn.exec_driver_sql("SELECT role FROM family_invites").scalars().all() == ["parent"]

    command.downgrade(cfg, "0008")
    with engine.connect() as conn:
        assert (
            conn.exec_driver_sql("SELECT role FROM family_memberships WHERE user_id = 1").scalar()
            == "admin"
        )
