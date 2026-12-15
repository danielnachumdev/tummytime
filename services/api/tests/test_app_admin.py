"""App-wide admin console API. Demo data only (*@example.com, fictional names)."""

from datetime import date
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from tests.helpers import create_invite
from tummytime.main import create_app
from tummytime.models import (
    ApiToken,
    Baby,
    CareEvent,
    Family,
    FamilyInvite,
    FamilyMembership,
    Measurement,
    Milestone,
    MilestoneMedia,
    ReminderRule,
    Track,
    User,
)

PASSWORD = "password1234"

_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f"
    b"\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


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

    command.upgrade(Config("alembic.ini"), "head")
    return TestClient(create_app())


def _register_admin(client: TestClient) -> dict:
    res = client.post(
        "/api/auth/register",
        json={
            "email": "admin@example.com",
            "password": PASSWORD,
            "display_name": "Admin One",
            "family_name": "Demo Family",
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


def _join(token: str, email: str, name: str = "Demo Parent") -> tuple[TestClient, dict]:
    client = TestClient(create_app())
    res = client.post(
        "/api/auth/accept-invite",
        json={"token": token, "email": email, "password": PASSWORD, "display_name": name},
    )
    assert res.status_code == 200, res.text
    return client, res.json()


def _admin_with_parent(tmp_path, monkeypatch):
    admin = _prepare(tmp_path, monkeypatch)
    admin_user = _register_admin(admin)
    parent, parent_user = _join(create_invite(admin)["token"], "parent@example.com")
    return admin, admin_user, parent, parent_user


def _create_family(admin: TestClient, name: str) -> dict:
    res = admin.post("/api/admin/families", json={"name": name})
    assert res.status_code == 201, res.text
    return res.json()


def _db():
    from tummytime.db import database

    return database.SessionLocal()


def _mint_token(client: TestClient, name: str = "agent", role_id: int | None = None) -> str:
    res = client.post("/api/tokens", json={"name": name, "role_id": role_id})
    assert res.status_code == 201, res.text
    return res.json()["token"]


ADMIN_ENDPOINTS = [
    ("GET", "/api/admin/users", None),
    ("PATCH", "/api/admin/users/1/role", {"role": "parent"}),
    ("POST", "/api/admin/users/1/move", {"family_id": 1}),
    ("PATCH", "/api/admin/users/1/app-admin", {"is_app_admin": False}),
    ("POST", "/api/admin/users/1/disable", None),
    ("POST", "/api/admin/users/1/enable", None),
    ("DELETE", "/api/admin/users/1/membership", None),
    ("GET", "/api/admin/families", None),
    ("POST", "/api/admin/families", {"name": "Other Family"}),
    ("PATCH", "/api/admin/families/1", {"name": "Renamed"}),
    ("DELETE", "/api/admin/families/1", {"confirm_name": "Demo Family"}),
    ("GET", "/api/admin/invites", None),
    ("POST", "/api/admin/invites", {"family_id": 1, "role": "parent"}),
    ("DELETE", "/api/admin/invites/1", None),
    ("GET", "/api/admin/permissions", None),
    ("GET", "/api/admin/roles", None),
    ("POST", "/api/admin/roles", {"name": "viewer", "permissions": []}),
    ("PATCH", "/api/admin/roles/1", {"description": "x"}),
    ("DELETE", "/api/admin/roles/1", None),
]


# ---------- bootstrap + visibility ----------


def test_first_registered_user_is_app_admin_and_invitee_is_not(
    tmp_path, monkeypatch
) -> None:
    admin, admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)

    assert admin_user["is_app_admin"] is True
    assert admin_user["role"] == "parent"
    assert "app:admin" in admin_user["permissions"]
    assert admin.get("/api/auth/me").json()["is_app_admin"] is True

    assert parent_user["is_app_admin"] is False
    assert parent.get("/api/auth/me").json()["is_app_admin"] is False
    perms = set(parent_user["permissions"])
    assert "app:admin" not in perms
    assert "family:invite" not in perms
    assert "users:admin" not in perms
    assert {"care:write", "tokens:manage"} <= perms


@pytest.mark.parametrize(("method", "path", "body"), ADMIN_ENDPOINTS)
def test_admin_endpoints_forbid_non_admin(
    tmp_path, monkeypatch, method, path, body
) -> None:
    _admin, _admin_user, parent, _parent_user = _admin_with_parent(tmp_path, monkeypatch)
    res = parent.request(method, path, json=body)
    assert res.status_code == 403, res.text
    assert res.json()["detail"] == "App admin only"


@pytest.mark.parametrize(("method", "path", "body"), ADMIN_ENDPOINTS)
def test_admin_endpoints_reject_app_admin_api_token(
    tmp_path, monkeypatch, method, path, body
) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    _register_admin(admin)
    token = _mint_token(admin)

    bearer = TestClient(create_app())
    res = bearer.request(
        method, path, json=body, headers={"Authorization": f"Bearer {token}"}
    )
    assert res.status_code == 403, res.text
    assert "API token" in res.json()["detail"]


def test_token_me_hides_app_admin_and_unauthenticated_is_401(
    tmp_path, monkeypatch
) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    _register_admin(admin)
    token = _mint_token(admin)

    bearer = TestClient(create_app())
    me = bearer.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.json()["is_app_admin"] is False

    assert TestClient(create_app()).get("/api/admin/users").status_code == 401


def test_parents_cannot_create_invites_anywhere(tmp_path, monkeypatch) -> None:
    _admin, _admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    legacy = parent.post("/api/family/invites", json={})
    assert legacy.status_code in {404, 405}
    denied = parent.post(
        "/api/admin/invites", json={"family_id": parent_user["family_id"]}
    )
    assert denied.status_code == 403


# ---------- users ----------


def test_list_users_and_change_role(tmp_path, monkeypatch) -> None:
    admin, _admin_user, _parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    rows = admin.get("/api/admin/users").json()
    assert [r["email"] for r in rows] == ["admin@example.com", "parent@example.com"]
    assert rows[0]["is_app_admin"] is True
    assert rows[1]["family_name"] == "Demo Family"

    admin.post(
        "/api/admin/roles",
        json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
    )
    changed = admin.patch(
        f"/api/admin/users/{parent_user['id']}/role", json={"role": "viewer"}
    )
    assert changed.status_code == 200, changed.text
    assert changed.json()["role"] == "viewer"

    token_role = admin.patch(
        f"/api/admin/users/{parent_user['id']}/role", json={"role": "agent_care"}
    )
    assert token_role.status_code == 400
    unknown = admin.patch(
        f"/api/admin/users/{parent_user['id']}/role", json={"role": "nope"}
    )
    assert unknown.status_code == 400


def test_last_app_admin_cannot_be_demoted_or_disabled(tmp_path, monkeypatch) -> None:
    admin, admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    me = admin_user["id"]

    assert admin.patch(
        f"/api/admin/users/{me}/app-admin", json={"is_app_admin": False}
    ).status_code == 409
    assert admin.post(f"/api/admin/users/{me}/disable").status_code == 409
    assert admin.delete(f"/api/admin/users/{me}/membership").status_code == 409

    promoted = admin.patch(
        f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
    )
    assert promoted.status_code == 200
    assert parent.get("/api/auth/me").json()["is_app_admin"] is True

    # Two admins: self-demotion is allowed, then the other is the last one.
    assert admin.patch(
        f"/api/admin/users/{me}/app-admin", json={"is_app_admin": False}
    ).status_code == 200
    assert admin.get("/api/admin/users").status_code == 403
    assert parent.patch(
        f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": False}
    ).status_code == 409


def test_disable_blocks_login_and_revokes_sessions_and_tokens(
    tmp_path, monkeypatch
) -> None:
    admin, _admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    token = _mint_token(parent)
    bearer_headers = {"Authorization": f"Bearer {token}"}
    assert parent.get("/api/babies", headers=bearer_headers).status_code == 200

    disabled = admin.post(f"/api/admin/users/{parent_user['id']}/disable")
    assert disabled.status_code == 200, disabled.text
    assert disabled.json()["disabled_at"] is not None

    # Existing cookie session and API token are both dead.
    assert parent.get("/api/babies").status_code == 401
    assert parent.get("/api/auth/me").json() is None
    fresh = TestClient(create_app())
    assert fresh.get("/api/babies", headers=bearer_headers).status_code == 401
    login = fresh.post(
        "/api/auth/login", json={"email": "parent@example.com", "password": PASSWORD}
    )
    assert login.status_code == 403
    assert login.json()["detail"] == "Account disabled"

    enabled = admin.post(f"/api/admin/users/{parent_user['id']}/enable")
    assert enabled.status_code == 200
    assert enabled.json()["disabled_at"] is None
    relogin = fresh.post(
        "/api/auth/login", json={"email": "parent@example.com", "password": PASSWORD}
    )
    assert relogin.status_code == 200
    # Old cookie stays invalid after re-enable; revoked token stays revoked.
    assert parent.get("/api/babies").status_code == 401
    assert fresh.get("/api/babies").status_code == 200
    assert (
        TestClient(create_app()).get("/api/babies", headers=bearer_headers).status_code
        == 401
    )


def test_remove_from_family_disables_until_moved(tmp_path, monkeypatch) -> None:
    admin, _admin_user, _parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    uid = parent_user["id"]

    removed = admin.delete(f"/api/admin/users/{uid}/membership")
    assert removed.status_code == 200, removed.text
    assert removed.json()["family_id"] is None
    assert removed.json()["disabled_at"] is not None

    assert admin.post(f"/api/admin/users/{uid}/enable").status_code == 409

    other = _create_family(admin, "Second Family")
    moved = admin.post(
        f"/api/admin/users/{uid}/move", json={"family_id": other["id"]}
    )
    assert moved.status_code == 200, moved.text
    assert moved.json()["family_name"] == "Second Family"
    assert moved.json()["role"] == "parent"
    assert admin.post(f"/api/admin/users/{uid}/enable").status_code == 200


def test_move_user_changes_family_and_revokes_tokens(tmp_path, monkeypatch) -> None:
    admin, _admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    token = _mint_token(parent)
    other = _create_family(admin, "Second Family")

    moved = admin.post(
        f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]}
    )
    assert moved.status_code == 200, moved.text

    me = parent.get("/api/auth/me").json()
    assert me["family_id"] == other["id"]
    bearer = TestClient(create_app())
    assert bearer.get(
        "/api/babies", headers={"Authorization": f"Bearer {token}"}
    ).status_code == 401
    assert admin.post(
        f"/api/admin/users/{parent_user['id']}/move", json={"family_id": 9999}
    ).status_code == 404


# ---------- invites ----------


def test_invite_with_custom_role_into_other_family(tmp_path, monkeypatch) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    _register_admin(admin)
    other = _create_family(admin, "Second Family")
    role = admin.post(
        "/api/admin/roles",
        json={
            "name": "grandparent",
            "description": "Read-only care view",
            "permissions": ["family:read", "babies:read", "care:read"],
        },
    )
    assert role.status_code == 201, role.text

    created = admin.post(
        "/api/admin/invites",
        json={"family_id": other["id"], "role": "grandparent", "email": None},
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["accept_path"] == f"/invite/{body['token']}"
    assert body["family_name"] == "Second Family"
    assert body["status"] == "pending"

    _client, joined = _join(body["token"], "grandparent@example.com", "Demo Grandparent")
    assert joined["family_id"] == other["id"]
    assert joined["role"] == "grandparent"
    assert set(joined["permissions"]) == {"family:read", "babies:read", "care:read"}

    listed = admin.get("/api/admin/invites").json()
    assert listed[0]["status"] == "accepted"
    assert listed[0]["role"] == "grandparent"
    assert admin.delete(f"/api/admin/invites/{body['id']}").status_code == 409


def test_invite_validation_and_revoke(tmp_path, monkeypatch) -> None:
    admin, admin_user, _parent, _parent_user = _admin_with_parent(tmp_path, monkeypatch)
    fid = admin_user["family_id"]

    existing = admin.post(
        "/api/admin/invites", json={"family_id": fid, "email": "Parent@Example.com"}
    )
    assert existing.status_code == 409
    assert "move" in existing.json()["detail"].lower()

    assert admin.post(
        "/api/admin/invites", json={"family_id": fid, "role": "agent_care"}
    ).status_code == 400
    assert admin.post(
        "/api/admin/invites", json={"family_id": 9999}
    ).status_code == 404

    pending = create_invite(admin, email="new@example.com")
    assert pending["role"] == "parent"
    assert admin.delete(f"/api/admin/invites/{pending['id']}").status_code == 204
    assert admin.get(f"/api/auth/invites/{pending['token']}").status_code == 404


# ---------- roles ----------


def test_roles_listing_marks_system_and_token_roles(tmp_path, monkeypatch) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    _register_admin(admin)
    roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}
    assert "admin" not in roles
    assert roles["parent"]["is_system"] is True
    assert roles["parent"]["scope"] == "membership"
    assert roles["parent"]["member_count"] == 1
    assert roles["app_admin"]["scope"] == "app"
    assert roles["app_admin"]["permissions"] == ["app:admin"]
    assert roles["app_admin"]["member_count"] == 1
    for name in ("agent_worker", "agent_readonly", "agent_care"):
        assert roles[name]["scope"] == "token"
    codes = {p["code"] for p in admin.get("/api/admin/permissions").json()}
    assert "app:admin" in codes
    assert "family:invite" not in codes
    assert "users:admin" not in codes
    assert set(roles["parent"]["permissions"]) == codes - {"app:admin"}

    # Token downscope roles still mint for the admin's own tokens.
    token_roles = {r["name"] for r in admin.get("/api/tokens/roles").json()}
    assert {"parent", "agent_worker", "agent_readonly", "agent_care"} <= token_roles


def test_custom_role_crud_and_system_immutability(tmp_path, monkeypatch) -> None:
    admin, _admin_user, parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}

    assert admin.patch(
        f"/api/admin/roles/{roles['parent']['id']}", json={"description": "x"}
    ).status_code == 409
    assert admin.delete(f"/api/admin/roles/{roles['agent_care']['id']}").status_code == 409

    assert admin.post(
        "/api/admin/roles", json={"name": "Bad Name!", "permissions": []}
    ).status_code == 400
    assert admin.post(
        "/api/admin/roles", json={"name": "admin", "permissions": []}
    ).status_code == 400
    assert admin.post(
        "/api/admin/roles", json={"name": "app_admin", "permissions": []}
    ).status_code == 400
    assert admin.post(
        "/api/admin/roles", json={"name": "parent", "permissions": []}
    ).status_code == 409
    assert admin.post(
        "/api/admin/roles", json={"name": "viewer", "permissions": ["nope:read"]}
    ).status_code == 400
    assert admin.post(
        "/api/admin/roles",
        json={"name": "sneaky", "permissions": ["app:admin"]},
    ).status_code == 400

    created = admin.post(
        "/api/admin/roles",
        json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
    )
    assert created.status_code == 201, created.text
    role = created.json()
    assert role["is_system"] is False
    assert role["scope"] == "membership"
    assert admin.post(
        "/api/admin/roles", json={"name": "viewer", "permissions": []}
    ).status_code == 409

    admin.patch(f"/api/admin/users/{parent_user['id']}/role", json={"role": "viewer"})
    renamed = admin.patch(
        f"/api/admin/roles/{role['id']}",
        json={
            "name": "care-viewer",
            "description": "Care read-only",
            "permissions": ["babies:read", "care:read", "growth:read"],
        },
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["member_count"] == 1
    me = parent.get("/api/auth/me").json()
    assert me["role"] == "care-viewer"
    assert set(me["permissions"]) == {"babies:read", "care:read", "growth:read"}

    blocked = admin.delete(f"/api/admin/roles/{role['id']}")
    assert blocked.status_code == 409
    admin.patch(f"/api/admin/users/{parent_user['id']}/role", json={"role": "parent"})
    pending = create_invite(admin, role="care-viewer")
    assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 409
    admin.delete(f"/api/admin/invites/{pending['id']}")
    assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 204
    assert "care-viewer" not in {r["name"] for r in admin.get("/api/admin/roles").json()}


def test_deleting_custom_role_revokes_downscoped_tokens(tmp_path, monkeypatch) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    _register_admin(admin)
    role = admin.post(
        "/api/admin/roles", json={"name": "reader", "permissions": ["babies:read"]}
    ).json()
    token = _mint_token(admin, role_id=role["id"])
    headers = {"Authorization": f"Bearer {token}"}
    bearer = TestClient(create_app())
    assert bearer.get("/api/babies", headers=headers).status_code == 200

    assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 204
    assert bearer.get("/api/babies", headers=headers).status_code == 401


# ---------- families ----------


def test_family_create_rename_and_list_counts(tmp_path, monkeypatch) -> None:
    admin, _admin_user, _parent, _parent_user = _admin_with_parent(tmp_path, monkeypatch)
    admin.post("/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()})

    created = _create_family(admin, "  Second Family ")
    assert created["name"] == "Second Family"
    assert created["member_count"] == 0
    with _db() as db:
        rules = db.scalar(
            select(func.count())
            .select_from(ReminderRule)
            .where(ReminderRule.family_id == created["id"])
        )
        assert rules and rules > 0

    renamed = admin.patch(
        f"/api/admin/families/{created['id']}", json={"name": "Renamed Family"}
    )
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Renamed Family"

    rows = {f["name"]: f for f in admin.get("/api/admin/families").json()}
    assert rows["Demo Family"]["member_count"] == 2
    assert rows["Demo Family"]["baby_count"] == 1
    assert rows["Renamed Family"]["baby_count"] == 0


def test_delete_family_guards(tmp_path, monkeypatch) -> None:
    admin, admin_user, _parent, parent_user = _admin_with_parent(tmp_path, monkeypatch)
    own = admin_user["family_id"]
    assert admin.request(
        "DELETE", f"/api/admin/families/{own}", json={"confirm_name": "Demo Family"}
    ).status_code == 409

    other = _create_family(admin, "Second Family")
    assert admin.request(
        "DELETE", f"/api/admin/families/{other['id']}", json={"confirm_name": "second"}
    ).status_code == 400

    admin.post(
        f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]}
    )
    admin.patch(
        f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
    )
    assert admin.request(
        "DELETE",
        f"/api/admin/families/{other['id']}",
        json={"confirm_name": "Second Family"},
    ).status_code == 409


def test_delete_family_purges_data_media_and_disables_members(
    tmp_path, monkeypatch
) -> None:
    admin = _prepare(tmp_path, monkeypatch)
    admin_user = _register_admin(admin)
    other = _create_family(admin, "Second Family")
    member, member_user = _join(
        create_invite(admin, family_id=other["id"])["token"], "member@example.com"
    )
    token = _mint_token(member)

    baby = member.post(
        "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
    ).json()
    bid = baby["id"]
    assert member.post(
        f"/api/babies/{bid}/avatar",
        files={"file": ("avatar.png", BytesIO(_PNG), "image/png")},
    ).status_code == 200
    assert member.post(f"/api/babies/{bid}/events", json={"kind": "pee"}).status_code == 200
    assert member.post(
        f"/api/babies/{bid}/measurements", json={"weight_kg": 4.2}
    ).status_code == 200
    milestone = member.post(
        f"/api/babies/{bid}/milestones", json={"title": "Demo milestone"}
    ).json()
    assert member.post(
        f"/api/babies/{bid}/milestones/{milestone['id']}/media",
        files={"file": ("demo.png", BytesIO(_PNG), "image/png")},
    ).status_code == 200
    assert member.post(
        "/api/tracks/upload",
        data={"title": "Demo lullaby"},
        files={"file": ("demo.mp3", BytesIO(b"ID3demo"), "audio/mpeg")},
    ).status_code == 200
    pending = create_invite(admin, family_id=other["id"])

    family_media = Path(tmp_path / "media" / str(other["id"]))
    assert any(p.is_file() for p in family_media.rglob("*"))
    own_baby = admin.post(
        "/api/babies", json={"name": "Kept Baby", "birth_date": date.today().isoformat()}
    ).json()

    deleted = admin.request(
        "DELETE",
        f"/api/admin/families/{other['id']}",
        json={"confirm_name": "Second Family"},
    )
    assert deleted.status_code == 204, deleted.text
    assert not family_media.exists()

    with _db() as db:
        assert db.get(Family, other["id"]) is None
        assert db.scalar(select(func.count()).select_from(Baby).where(Baby.id == bid)) == 0
        for model in (CareEvent, Measurement, Milestone):
            assert db.scalar(
                select(func.count()).select_from(model).where(model.baby_id == bid)
            ) == 0
        assert db.scalar(select(func.count()).select_from(MilestoneMedia)) == 0
        assert db.scalar(
            select(func.count()).select_from(Track).where(Track.family_id == other["id"])
        ) == 0
        assert db.scalar(
            select(func.count())
            .select_from(ReminderRule)
            .where(ReminderRule.family_id == other["id"])
        ) == 0
        assert db.get(FamilyInvite, pending["id"]) is None
        assert db.scalar(
            select(func.count())
            .select_from(FamilyMembership)
            .where(FamilyMembership.family_id == other["id"])
        ) == 0
        former = db.get(User, member_user["id"])
        assert former is not None and former.disabled_at is not None
        assert all(
            t.revoked_at is not None
            for t in db.scalars(select(ApiToken).where(ApiToken.user_id == former.id))
        )
        assert db.get(Baby, own_baby["id"]) is not None
        assert db.get(Family, admin_user["family_id"]) is not None

    assert member.get("/api/babies").status_code == 401
    assert TestClient(create_app()).get(
        "/api/babies", headers={"Authorization": f"Bearer {token}"}
    ).status_code == 401
    row = next(
        u for u in admin.get("/api/admin/users").json() if u["id"] == member_user["id"]
    )
    assert row["family_id"] is None
    assert row["disabled_at"] is not None
