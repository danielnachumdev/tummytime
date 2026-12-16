"""Daily routine / סדר יום checklist API tests (fictional demo data only)."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient

from tummytime.main import create_app


def _boot(tmp_path, monkeypatch) -> TestClient:
    db_path = tmp_path / "test.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    monkeypatch.setenv("TOKEN_PEPPER", "test-pepper")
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


def test_routine_today_filters_by_age(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client)

    newborn = client.post(
        "/api/babies",
        json={
            "name": "Demo Newborn",
            "birth_date": date.today().isoformat(),
            "sex": "female",
        },
    )
    assert newborn.status_code == 200, newborn.text
    newborn_id = newborn.json()["id"]

    toddler = client.post(
        "/api/babies",
        json={
            "name": "Demo Toddler",
            "birth_date": (date.today() - timedelta(days=600)).isoformat(),
            "sex": "male",
        },
    )
    assert toddler.status_code == 200, toddler.text
    toddler_id = toddler.json()["id"]

    nb = client.get(f"/api/babies/{newborn_id}/routine/today?locale=en")
    assert nb.status_code == 200, nb.text
    nb_data = nb.json()
    assert nb_data["baby_id"] == newborn_id
    assert nb_data["age_days"] == 0
    assert nb_data["age_band"] == "0_3"
    assert nb_data["local_date"] == date.today().isoformat()
    assert 5 <= nb_data["total_count"] <= 12
    nb_keys = {item["key"] for item in nb_data["items"]}
    assert "tummy_time_supervised" in nb_keys
    assert "share_books" in nb_keys
    assert "ball_kick_roll" not in nb_keys
    assert all(item["checked"] is False for item in nb_data["items"])
    assert any(item["media"] for item in nb_data["items"])

    td = client.get(f"/api/babies/{toddler_id}/routine/today?locale=he")
    assert td.status_code == 200, td.text
    td_data = td.json()
    assert td_data["age_band"] == "18_24"
    assert 5 <= td_data["total_count"] <= 12
    td_keys = {item["key"] for item in td_data["items"]}
    assert "active_play_outdoors" in td_keys
    assert "special_playtime" in td_keys
    # Hebrew titles should differ from English for overlapping keys
    he_title = next(i["title"] for i in td_data["items"] if i["key"] == "share_books")
    en = client.get(f"/api/babies/{toddler_id}/routine/today?locale=en").json()
    en_title = next(i["title"] for i in en["items"] if i["key"] == "share_books")
    assert he_title != en_title


def test_routine_check_persists_for_family_day(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client)
    baby = client.post(
        "/api/babies",
        json={"name": "Demo Baby", "birth_date": date.today().isoformat()},
    )
    baby_id = baby.json()["id"]

    today = client.get(f"/api/babies/{baby_id}/routine/today")
    assert today.status_code == 200, today.text
    key = today.json()["items"][0]["key"]

    checked = client.post(
        f"/api/babies/{baby_id}/routine/today/{key}/check",
        json={"checked": True},
    )
    assert checked.status_code == 200, checked.text
    assert checked.json()["key"] == key
    assert checked.json()["checked"] is True

    again = client.get(f"/api/babies/{baby_id}/routine/today")
    assert again.status_code == 200, again.text
    item = next(i for i in again.json()["items"] if i["key"] == key)
    assert item["checked"] is True
    assert again.json()["checked_count"] >= 1

    unchecked = client.post(
        f"/api/babies/{baby_id}/routine/today/{key}/check",
        json={"checked": False},
    )
    assert unchecked.status_code == 200, unchecked.text
    assert unchecked.json()["checked"] is False

    final = client.get(f"/api/babies/{baby_id}/routine/today")
    item = next(i for i in final.json()["items"] if i["key"] == key)
    assert item["checked"] is False


def test_routine_check_rejects_out_of_band_item(tmp_path, monkeypatch) -> None:
    client = _boot(tmp_path, monkeypatch)
    _register(client)
    baby = client.post(
        "/api/babies",
        json={"name": "Demo Baby", "birth_date": date.today().isoformat()},
    )
    baby_id = baby.json()["id"]

    res = client.post(
        f"/api/babies/{baby_id}/routine/today/ball_kick_roll/check",
        json={"checked": True},
    )
    assert res.status_code == 404
