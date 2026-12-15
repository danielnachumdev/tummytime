from datetime import date

from fastapi.testclient import TestClient

from tummytime.main import create_app


def test_register_baby_and_log_events(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    database.rebind()

    # Ensure schema exists for this temp DB
    from alembic.config import Config

    from alembic import command

    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")

    client = TestClient(create_app())
    res = client.post(
        "/api/auth/register",
        json={
            "email": "parent@example.com",
            "password": "password123",
            "display_name": "Parent One",
            "family_name": "Example Family",
        },
    )
    assert res.status_code == 200, res.text
    assert res.json()["family_name"] == "Example Family"

    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert baby.status_code == 200, baby.text
    baby_id = baby.json()["id"]

    event = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_left"})
    assert event.status_code == 200, event.text

    bottle = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_bottle"})
    assert bottle.status_code == 200, bottle.text

    sleep = client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "sleep", "duration_seconds": 3600},
    )
    assert sleep.status_code == 200, sleep.text

    bad = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_formula"})
    assert bad.status_code == 422

    stats = client.get(f"/api/babies/{baby_id}/stats")
    assert stats.status_code == 200
    assert stats.json()["counts"]["feed_left"] >= 1
    assert stats.json()["counts"]["feed_bottle"] >= 1
    assert stats.json()["counts"]["sleep"] >= 1

    measurement = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={"weight_kg": 3.5, "height_cm": 50.0},
    )
    assert measurement.status_code == 200
    assert measurement.json()["weight_percentile"] is not None

    reminders = client.get("/api/reminders")
    assert reminders.status_code == 200
    kinds = {r["kind"] for r in reminders.json()}
    assert "feed_gap" in kinds
    assert "daily_tip" in kinds

    track = client.post(
        "/api/tracks/external",
        json={"title": "Lullaby", "external_url": "https://open.spotify.com/track/demo"},
    )
    assert track.status_code == 200

    vapid = client.get("/api/push/vapid-public-key")
    assert vapid.status_code == 200
    assert vapid.json()["public_key"]
