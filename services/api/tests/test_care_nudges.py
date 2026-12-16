"""Care nudge prefs + in-app listing (fictional demo data)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from fastapi.testclient import TestClient

from tummytime.care_nudges import collect_active_nudges, nudge_prefs
from tummytime.main import create_app
from tummytime.models import User


def _boot(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()

    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    return TestClient(create_app())


def _register(client: TestClient) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "email": "parent@example.com",
            "password": "password1234",
            "display_name": "Parent One",
            "family_name": "Example Family",
        },
    )
    assert res.status_code == 200, res.text


def test_nudge_prefs_default_off() -> None:
    user = User(
        email="x@example.com",
        display_name="X",
        password_hash="x",
        preferences_json="{}",
    )
    prefs = nudge_prefs(user)
    assert prefs["nudges_enabled"] is False


def test_me_nudges_respects_prefs_and_gaps(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client)
    baby = client.post(
        "/api/babies",
        json={"name": "Demo Baby", "birth_date": date.today().isoformat()},
    )
    baby_id = baby.json()["id"]

    # Old feed so gap triggers when enabled
    old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
    client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "feed_left", "recorded_at": old},
    )

    empty = client.get("/api/me/nudges")
    assert empty.status_code == 200
    assert empty.json()["nudges"] == []

    patched = client.patch(
        "/api/me/preferences",
        json={
            "nudges_enabled": True,
            "nudges_in_app": True,
            "nudge_feed_gap": True,
            "nudge_diaper_gap": False,
            "nudge_measurement_gap": False,
        },
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["preferences"]["nudges_enabled"] is True

    listed = client.get("/api/me/nudges")
    assert listed.status_code == 200
    nudges = listed.json()["nudges"]
    assert len(nudges) == 1
    assert nudges[0]["kind"] == "feed_gap"
    assert "No feed logged" in nudges[0]["body"]


def test_collect_active_skips_when_master_off(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client)
    from tummytime.db import database

    db = database.session()
    try:
        prefs = {
            "nudges_enabled": False,
            "nudge_feed_gap": True,
            "nudge_diaper_gap": True,
            "nudge_measurement_gap": True,
        }
        assert collect_active_nudges(db, family_id=1, prefs=prefs) == []
    finally:
        db.close()
