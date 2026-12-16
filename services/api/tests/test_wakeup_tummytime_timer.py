"""Wakeup/tummytime care kinds and shared family tummytime timer."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from fastapi.testclient import TestClient

from tests.helpers import create_invite
from tummytime.main import create_app


def _client(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "wakeup-tt.db"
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


def _register_baby(client: TestClient) -> int:
    res = client.post(
        "/api/auth/register",
        json={
            "email": "owner@example.com",
            "password": "password123",
            "display_name": "Owner Parent",
            "family_name": "Timer Demo Family",
        },
    )
    assert res.status_code == 200, res.text
    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert baby.status_code == 200, baby.text
    return baby.json()["id"]


def test_wakeup_and_tummytime_crud(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    baby_id = _register_baby(client)

    wakeup = client.post(f"/api/babies/{baby_id}/events", json={"kind": "wakeup"})
    assert wakeup.status_code == 200, wakeup.text
    wakeup_id = wakeup.json()["id"]
    assert wakeup.json()["kind"] == "wakeup"

    tummy = client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "tummytime", "duration_seconds": 120, "notes": "mat"},
    )
    assert tummy.status_code == 200, tummy.text
    tummy_id = tummy.json()["id"]
    assert tummy.json()["duration_seconds"] == 120

    patched = client.patch(
        f"/api/babies/{baby_id}/events/{tummy_id}",
        json={"duration_seconds": 180, "notes": "mat longer"},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["duration_seconds"] == 180
    assert patched.json()["notes"] == "mat longer"

    stats = client.get(f"/api/babies/{baby_id}/stats")
    assert stats.status_code == 200
    body = stats.json()
    assert body["counts"]["wakeup"] >= 1
    assert body["counts"]["tummytime"] >= 1
    assert body["last_by_kind"]["wakeup"] is not None
    assert body["last_by_kind"]["tummytime"] is not None

    assert client.delete(f"/api/babies/{baby_id}/events/{wakeup_id}").status_code == 200
    assert client.delete(f"/api/babies/{baby_id}/events/{tummy_id}").status_code == 200


def test_tummytime_timer_start_stop_and_shared(tmp_path, monkeypatch) -> None:
    owner = _client(tmp_path, monkeypatch)
    baby_id = _register_baby(owner)

    empty = owner.get(f"/api/babies/{baby_id}/tummytime-timer")
    assert empty.status_code == 200
    assert empty.json()["timer"] is None

    started = owner.post(f"/api/babies/{baby_id}/tummytime-timer/start", json={})
    assert started.status_code == 200, started.text
    assert started.json()["baby_id"] == baby_id
    assert started.json()["started_by_display_name"] == "Owner Parent"

    conflict = owner.post(f"/api/babies/{baby_id}/tummytime-timer/start", json={})
    assert conflict.status_code == 409

    # Invite a co-parent into the same family and confirm they see the running timer.
    invite = create_invite(owner, email="coparent@example.com")
    coparent = TestClient(create_app())
    joined = coparent.post(
        "/api/auth/accept-invite",
        json={
            "token": invite["token"],
            "email": "coparent@example.com",
            "password": "password123",
            "display_name": "Co Parent",
        },
    )
    assert joined.status_code == 200, joined.text

    seen = coparent.get(f"/api/babies/{baby_id}/tummytime-timer")
    assert seen.status_code == 200, seen.text
    timer = seen.json()["timer"]
    assert timer is not None
    assert timer["started_by_user_id"] == started.json()["started_by_user_id"]

    # Backdate started_at so stop produces a measurable duration.
    from tummytime.db import database
    from tummytime.models import TummytimeTimer

    db = database.SessionLocal()
    try:
        row = db.query(TummytimeTimer).filter(TummytimeTimer.baby_id == baby_id).one()
        row.started_at = datetime.now(UTC) - timedelta(seconds=95)
        db.commit()
    finally:
        db.close()

    stopped = coparent.post(f"/api/babies/{baby_id}/tummytime-timer/stop")
    assert stopped.status_code == 200, stopped.text
    event = stopped.json()
    assert event["kind"] == "tummytime"
    assert event["duration_seconds"] >= 90
    assert event["reporter_display_name"] == "Co Parent"

    cleared = owner.get(f"/api/babies/{baby_id}/tummytime-timer")
    assert cleared.json()["timer"] is None

    missing = owner.post(f"/api/babies/{baby_id}/tummytime-timer/stop")
    assert missing.status_code == 404

    # Owner can still edit/delete the logged tummytime event.
    event_id = event["id"]
    updated = owner.patch(
        f"/api/babies/{baby_id}/events/{event_id}",
        json={"duration_seconds": 100, "notes": "edited"},
    )
    assert updated.status_code == 200
    assert updated.json()["duration_seconds"] == 100
    assert owner.delete(f"/api/babies/{baby_id}/events/{event_id}").status_code == 200


def test_wakeup_csv_import(tmp_path, monkeypatch) -> None:
    client = _client(tmp_path, monkeypatch)
    baby_id = _register_baby(client)
    csv_body = (
        "recorded_at,kind,duration_seconds,notes\n"
        "2026-03-01T08:00:00Z,wakeup,,morning\n"
        "2026-03-01T08:15:00Z,tummytime,300,mat\n"
    )
    res = client.post(
        f"/api/babies/{baby_id}/events/import",
        files={"file": ("events.csv", csv_body.encode("utf-8"), "text/csv")},
    )
    assert res.status_code == 200, res.text
    assert res.json()["created"] == 2
    assert res.json()["errors"] == []

    listed = client.get(f"/api/babies/{baby_id}/events")
    kinds = {e["kind"] for e in listed.json()}
    assert "wakeup" in kinds
    assert "tummytime" in kinds
