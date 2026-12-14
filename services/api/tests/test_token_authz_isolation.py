from datetime import date

from fastapi.testclient import TestClient

from tummytime.main import create_app


def _prepare(tmp_path, monkeypatch) -> TestClient:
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


def test_cross_family_bearer_isolation(tmp_path, monkeypatch) -> None:
    """Family A's token cannot read Family B's babies; token mgmt is per-user."""
    client = _prepare(tmp_path, monkeypatch)

    assert (
        client.post(
            "/api/auth/register",
            json={
                "email": "a@example.com",
                "password": "password1234",
                "display_name": "Parent A",
                "family_name": "Family A",
            },
        ).status_code
        == 200
    )
    baby_a = client.post(
        "/api/babies",
        json={"name": "Baby A", "birth_date": date.today().isoformat()},
    )
    assert baby_a.status_code == 200
    baby_a_id = baby_a.json()["id"]

    mint = client.post("/api/tokens", json={"name": "agent-a"})
    assert mint.status_code == 201
    raw_a = mint.json()["token"]
    token_a_id = mint.json()["id"]

    client.post("/api/auth/logout")
    client.cookies.clear()

    assert (
        client.post(
            "/api/auth/register",
            json={
                "email": "b@example.com",
                "password": "password1234",
                "display_name": "Parent B",
                "family_name": "Family B",
            },
        ).status_code
        == 200
    )
    baby_b = client.post(
        "/api/babies",
        json={"name": "Baby B", "birth_date": date.today().isoformat()},
    )
    assert baby_b.status_code == 200
    baby_b_id = baby_b.json()["id"]

    # Drop B's session so only Bearer A is tested for cross-family access.
    client.cookies.clear()

    denied = client.get(
        f"/api/babies/{baby_b_id}",
        headers={"Authorization": f"Bearer {raw_a}"},
    )
    assert denied.status_code == 404

    ok = client.get(
        f"/api/babies/{baby_a_id}",
        headers={"Authorization": f"Bearer {raw_a}"},
    )
    assert ok.status_code == 200

    # Re-login as B: cannot list or revoke A's tokens.
    login = client.post(
        "/api/auth/login",
        json={"email": "b@example.com", "password": "password1234"},
    )
    assert login.status_code == 200
    listed = client.get("/api/tokens")
    assert listed.status_code == 200
    assert listed.json() == []
    revoke = client.post(f"/api/tokens/{token_a_id}/revoke")
    assert revoke.status_code == 404


def test_agent_care_cannot_write_growth(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    assert (
        client.post(
            "/api/auth/register",
            json={
                "email": "parent@example.com",
                "password": "password1234",
                "display_name": "Parent",
                "family_name": "Example",
            },
        ).status_code
        == 200
    )
    roles = client.get("/api/tokens/roles").json()
    care_id = next(r["id"] for r in roles if r["name"] == "agent_care")
    minted = client.post(
        "/api/tokens",
        json={"name": "care-only", "role_id": care_id},
    )
    assert minted.status_code == 201
    raw = minted.json()["token"]

    baby = client.post(
        "/api/babies",
        json={"name": "Demo", "birth_date": date.today().isoformat()},
    )
    baby_id = baby.json()["id"]

    event = client.post(
        f"/api/babies/{baby_id}/events",
        headers={"Authorization": f"Bearer {raw}"},
        json={"kind": "poop"},
    )
    assert event.status_code == 200

    growth = client.post(
        f"/api/babies/{baby_id}/measurements",
        headers={"Authorization": f"Bearer {raw}"},
        json={"weight_kg": 4.0},
    )
    assert growth.status_code == 403
