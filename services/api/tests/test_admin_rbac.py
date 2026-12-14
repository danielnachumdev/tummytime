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


def _register(
    client: TestClient,
    *,
    email: str = "admin@example.com",
    family_name: str = "Example Family",
    display_name: str = "Admin One",
) -> dict:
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
    return res.json()


def test_register_assigns_admin_role_and_permissions(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    body = _register(client)

    assert body["role"] == "admin"
    assert "users:admin" in body["permissions"]
    assert "tokens:manage" in body["permissions"]
    assert "family:invite" in body["permissions"]

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["role"] == "admin"
    assert "users:admin" in me.json()["permissions"]


def test_invited_parent_lacks_users_admin(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    _register(client, email="admin@example.com")

    invite = client.post("/api/family/invites", json={})
    assert invite.status_code == 200, invite.text
    token = invite.json()["token"]

    client.post("/api/auth/logout")
    client.cookies.clear()

    accepted = client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "parent@example.com",
            "password": "password1234",
            "display_name": "Parent Two",
        },
    )
    assert accepted.status_code == 200, accepted.text
    body = accepted.json()
    assert body["role"] == "parent"
    assert "users:admin" not in body["permissions"]
    assert "care:write" in body["permissions"]

    denied = client.get("/api/admin/members")
    assert denied.status_code == 403
    assert "users:admin" in denied.json()["detail"]


def test_admin_can_list_and_promote_members(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    _register(client, email="admin@example.com")

    invite = client.post("/api/family/invites", json={})
    token = invite.json()["token"]
    client.post("/api/auth/logout")
    client.cookies.clear()

    client.post(
        "/api/auth/accept-invite",
        json={
            "token": token,
            "email": "parent@example.com",
            "password": "password1234",
            "display_name": "Parent Two",
        },
    )
    client.post("/api/auth/logout")
    client.cookies.clear()

    login = client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "password1234"},
    )
    assert login.status_code == 200

    members = client.get("/api/admin/members")
    assert members.status_code == 200
    rows = members.json()
    assert len(rows) == 2
    parent = next(r for r in rows if r["email"] == "parent@example.com")
    assert parent["role"] == "parent"

    promoted = client.patch(
        f"/api/admin/members/{parent['membership_id']}",
        json={"role": "admin"},
    )
    assert promoted.status_code == 200, promoted.text
    assert promoted.json()["role"] == "admin"

    roles = client.get("/api/admin/roles")
    assert roles.status_code == 200
    assert {r["name"] for r in roles.json()} == {"admin", "parent"}


def test_cannot_demote_last_admin(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    body = _register(client)
    members = client.get("/api/admin/members").json()
    admin_row = next(r for r in members if r["user_id"] == body["id"])

    demote = client.patch(
        f"/api/admin/members/{admin_row['membership_id']}",
        json={"role": "parent"},
    )
    assert demote.status_code == 409


def test_admin_can_revoke_pending_invite(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    _register(client)
    created = client.post("/api/family/invites", json={})
    assert created.status_code == 200

    invites = client.get("/api/admin/invites")
    assert invites.status_code == 200
    assert len(invites.json()) == 1
    invite_id = invites.json()[0]["id"]

    revoked = client.delete(f"/api/admin/invites/{invite_id}")
    assert revoked.status_code == 204
    assert client.get("/api/admin/invites").json() == []


def test_admin_can_revoke_member(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    _register(client, email="admin@example.com")
    invite = client.post("/api/family/invites", json={}).json()["token"]
    client.post("/api/auth/logout")
    client.cookies.clear()

    client.post(
        "/api/auth/accept-invite",
        json={
            "token": invite,
            "email": "parent@example.com",
            "password": "password1234",
            "display_name": "Parent Two",
        },
    )
    client.post("/api/auth/logout")
    client.cookies.clear()
    client.post(
        "/api/auth/login",
        json={"email": "admin@example.com", "password": "password1234"},
    )

    parent = next(
        r
        for r in client.get("/api/admin/members").json()
        if r["email"] == "parent@example.com"
    )
    removed = client.delete(f"/api/admin/members/{parent['membership_id']}")
    assert removed.status_code == 204
    emails = {r["email"] for r in client.get("/api/admin/members").json()}
    assert emails == {"admin@example.com"}


def test_unauthenticated_admin_denied(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    assert client.get("/api/admin/members").status_code == 401


def test_admin_still_can_create_baby(tmp_path, monkeypatch) -> None:
    client = _prepare(tmp_path, monkeypatch)
    _register(client)
    baby = client.post(
        "/api/babies",
        json={"name": "Baby", "birth_date": date.today().isoformat()},
    )
    assert baby.status_code == 200
