from datetime import UTC, date, datetime

from fastapi.testclient import TestClient

from tummytime.main import create_app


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
    return client


def test_create_baby_with_birth_stats_seeds_measurement(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    birth = date(2026, 1, 15)
    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": birth.isoformat(),
            "sex": "female",
            "birth_weight_kg": 3.2,
            "birth_height_cm": 49.5,
        },
    )
    assert baby.status_code == 200, baby.text
    payload = baby.json()
    assert payload["birth_weight_kg"] == 3.2
    assert payload["birth_height_cm"] == 49.5
    baby_id = payload["id"]

    measurements = client.get(f"/api/babies/{baby_id}/measurements")
    assert measurements.status_code == 200
    rows = measurements.json()
    assert len(rows) == 1
    row = rows[0]
    assert row["weight_kg"] == 3.2
    assert row["height_cm"] == 49.5
    recorded = datetime.fromisoformat(row["recorded_at"])
    if recorded.tzinfo is None:
        recorded = recorded.replace(tzinfo=UTC)
    assert recorded.astimezone(UTC) == datetime(2026, 1, 15, 12, 0, 0, tzinfo=UTC)


def test_create_baby_without_birth_stats_skips_measurement(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    baby = client.post(
        "/api/babies",
        json={
            "name": "Demo Baby",
            "birth_date": date.today().isoformat(),
        },
    )
    assert baby.status_code == 200, baby.text
    baby_id = baby.json()["id"]
    assert baby.json()["birth_weight_kg"] is None
    measurements = client.get(f"/api/babies/{baby_id}/measurements")
    assert measurements.json() == []


def test_measurement_and_event_accept_explicit_recorded_at(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    baby = client.post(
        "/api/babies",
        json={"name": "Demo Baby", "birth_date": date.today().isoformat()},
    )
    baby_id = baby.json()["id"]
    stamped = "2026-02-01T08:30:00Z"

    event = client.post(
        f"/api/babies/{baby_id}/events",
        json={"kind": "pee", "recorded_at": stamped},
    )
    assert event.status_code == 200, event.text
    assert event.json()["recorded_at"].startswith("2026-02-01T08:30:00")

    measurement = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={"weight_kg": 4.1, "recorded_at": stamped},
    )
    assert measurement.status_code == 200, measurement.text
    assert measurement.json()["recorded_at"].startswith("2026-02-01T08:30:00")
