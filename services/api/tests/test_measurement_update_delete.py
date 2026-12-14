from datetime import date

from fastapi.testclient import TestClient

from tests.helpers import login_as, seed_additional_family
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
    return TestClient(create_app())


def _register(
    client: TestClient,
    *,
    email: str,
    family_name: str,
    display_name: str = "Parent",
) -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "password1234",
            "display_name": display_name,
            "family_name": family_name,
        },
    )
    assert res.status_code == 200, res.text


def _create_baby(client: TestClient, name: str = "Demo Baby") -> int:
    baby = client.post(
        "/api/babies",
        json={"name": name, "birth_date": date.today().isoformat(), "sex": "female"},
    )
    assert baby.status_code == 200, baby.text
    return baby.json()["id"]


def test_update_and_delete_measurement(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={
            "weight_kg": 4.0,
            "height_cm": 52.0,
            "recorded_at": "2026-03-01T10:00:00Z",
            "notes": "checkup",
        },
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    updated = client.patch(
        f"/api/babies/{baby_id}/measurements/{mid}",
        json={
            "weight_kg": 4.2,
            "height_cm": 53.0,
            "recorded_at": "2026-03-02T11:15:00Z",
            "notes": "follow-up",
        },
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["weight_kg"] == 4.2
    assert body["height_cm"] == 53.0
    assert body["notes"] == "follow-up"
    assert body["recorded_at"].startswith("2026-03-02T11:15:00")
    assert body["weight_percentile"] is not None

    listed = client.get(f"/api/babies/{baby_id}/measurements")
    assert listed.status_code == 200
    rows = listed.json()
    assert len(rows) == 1
    assert rows[0]["weight_kg"] == 4.2

    deleted = client.delete(f"/api/babies/{baby_id}/measurements/{mid}")
    assert deleted.status_code == 200
    assert deleted.json() == {"status": "ok"}

    after = client.get(f"/api/babies/{baby_id}/measurements")
    assert after.json() == []

    missing = client.delete(f"/api/babies/{baby_id}/measurements/{mid}")
    assert missing.status_code == 404


def test_create_measurement_date_only_stores_noon_utc(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={"weight_kg": 4.0, "recorded_at": "2026-03-15"},
    )
    assert created.status_code == 200, created.text
    assert created.json()["recorded_at"].startswith("2026-03-15T12:00:00")


def test_update_measurement_date_only_and_explicit_time(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={"weight_kg": 4.0, "recorded_at": "2026-03-01T10:00:00Z"},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    date_only = client.patch(
        f"/api/babies/{baby_id}/measurements/{mid}",
        json={"recorded_at": "2026-04-02"},
    )
    assert date_only.status_code == 200, date_only.text
    assert date_only.json()["recorded_at"].startswith("2026-04-02T12:00:00")

    with_time = client.patch(
        f"/api/babies/{baby_id}/measurements/{mid}",
        json={"recorded_at": "2026-04-02T18:45:00Z"},
    )
    assert with_time.status_code == 200, with_time.text
    assert with_time.json()["recorded_at"].startswith("2026-04-02T18:45:00")


def test_update_measurement_rejects_empty_weight_and_height(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="parent@example.com", family_name="Example Family")
    baby_id = _create_baby(client)

    created = client.post(
        f"/api/babies/{baby_id}/measurements",
        json={"weight_kg": 3.8},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    bad = client.patch(
        f"/api/babies/{baby_id}/measurements/{mid}",
        json={"weight_kg": None, "height_cm": None},
    )
    assert bad.status_code == 400
    assert "weight_kg" in bad.json()["detail"]


def test_measurement_update_delete_cross_family_isolation(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client, email="a@example.com", family_name="Family A", display_name="Parent A")
    baby_a = _create_baby(client, "Baby A")
    created = client.post(
        f"/api/babies/{baby_a}/measurements",
        json={"weight_kg": 3.5, "height_cm": 50.0},
    )
    assert created.status_code == 200, created.text
    mid = created.json()["id"]

    client.post("/api/auth/logout")
    client.cookies.clear()

    seed_additional_family(
        email="b@example.com",
        password="password1234",
        display_name="Parent B",
        family_name="Family B",
    )
    login_as(client, email="b@example.com", password="password1234")
    baby_b = _create_baby(client, "Baby B")

    patch_wrong_baby = client.patch(
        f"/api/babies/{baby_b}/measurements/{mid}",
        json={"weight_kg": 9.9},
    )
    assert patch_wrong_baby.status_code == 404

    patch_foreign = client.patch(
        f"/api/babies/{baby_a}/measurements/{mid}",
        json={"weight_kg": 9.9},
    )
    assert patch_foreign.status_code == 404

    delete_foreign = client.delete(f"/api/babies/{baby_a}/measurements/{mid}")
    assert delete_foreign.status_code == 404

    # Still present for family A.
    client.post("/api/auth/logout")
    client.cookies.clear()
    login = client.post(
        "/api/auth/login",
        json={"email": "a@example.com", "password": "password1234"},
    )
    assert login.status_code == 200
    listed = client.get(f"/api/babies/{baby_a}/measurements")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["weight_kg"] == 3.5
