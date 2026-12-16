"""App-wide admin console API. Demo data only (*@example.com, fictional names)."""

from datetime import date
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from tests.shared.http import HttpClient
from tests.unit.base import AppAdminFixture, InviteCreator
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

_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f"
    b"\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)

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


class TestAppAdmin:
    """Admin console HTTP contract tests."""

    def setup_method(self) -> None:
        self.fx = AppAdminFixture()

    def _http(self, client: TestClient) -> HttpClient:
        return self.fx.http_for(client)

    def test_first_registered_user_is_app_admin_and_invitee_is_not(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        assert admin_user["is_app_admin"] is True
        assert admin_user["role"] == "parent"
        assert "app:admin" in admin_user["permissions"]
        assert self._http(admin).get("/api/auth/me").json()["is_app_admin"] is True
        assert parent_user["is_app_admin"] is False
        assert self._http(parent).get("/api/auth/me").json()["is_app_admin"] is False
        perms = set(parent_user["permissions"])
        assert "app:admin" not in perms
        assert "family:invite" not in perms
        assert "users:admin" not in perms
        assert {"care:write", "tokens:manage"} <= perms

    def test_admin_endpoints_forbid_non_admin(self, tmp_path, monkeypatch) -> None:
        _admin, _admin_user, parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        parent_http = self._http(parent)
        for method, path, body in ADMIN_ENDPOINTS:
            res = parent_http.request(method, path, json=body, expect_status=403)
            assert res.json()["detail"] == "App admin only"

    def test_admin_endpoints_reject_app_admin_api_token(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        token = self.fx.mint_token(admin)
        bearer = self._http(self.fx.fresh_client())
        headers = {"Authorization": f"Bearer {token}"}
        for method, path, body in ADMIN_ENDPOINTS:
            res = bearer.request(method, path, json=body, headers=headers, expect_status=403)
            assert "API token" in res.json()["detail"]

    def test_token_me_hides_app_admin_and_unauthenticated_is_401(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        token = self.fx.mint_token(admin)
        bearer = self._http(self.fx.fresh_client())
        me = bearer.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.json()["is_app_admin"] is False
        self._http(self.fx.fresh_client()).get("/api/admin/users", expect_status=401)

    def test_parents_cannot_create_invites_anywhere(self, tmp_path, monkeypatch) -> None:
        _admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        parent_http = self._http(parent)
        legacy = parent_http.post("/api/family/invites", json={}, expect_status=None)
        assert legacy.status in {404, 405}
        parent_http.post(
            "/api/admin/invites",
            json={"family_id": parent_user["family_id"]},
            expect_status=403,
        )

    def test_list_users_and_change_role(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        admin_http = self._http(admin)
        rows = admin_http.get("/api/admin/users").json()
        assert [r["email"] for r in rows] == ["admin@example.com", "parent@example.com"]
        assert rows[0]["is_app_admin"] is True
        assert rows[1]["family_name"] == "Demo Family"
        admin_http.post(
            "/api/admin/roles",
            json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
            expect_status=201,
        )
        changed = admin_http.patch(
            f"/api/admin/users/{parent_user['id']}/role", json={"role": "viewer"}
        )
        assert changed.json()["role"] == "viewer"
        admin_http.patch(
            f"/api/admin/users/{parent_user['id']}/role",
            json={"role": "agent_care"},
            expect_status=400,
        )
        admin_http.patch(
            f"/api/admin/users/{parent_user['id']}/role",
            json={"role": "nope"},
            expect_status=400,
        )

    def test_last_app_admin_cannot_be_demoted_or_disabled(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        parent_http = self._http(parent)
        me = admin_user["id"]
        admin_http.patch(
            f"/api/admin/users/{me}/app-admin",
            json={"is_app_admin": False},
            expect_status=409,
        )
        admin_http.post(f"/api/admin/users/{me}/disable", expect_status=409)
        admin_http.delete(f"/api/admin/users/{me}/membership", expect_status=409)
        admin_http.patch(
            f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
        )
        assert parent_http.get("/api/auth/me").json()["is_app_admin"] is True
        admin_http.patch(
            f"/api/admin/users/{me}/app-admin",
            json={"is_app_admin": False},
        )
        admin_http.get("/api/admin/users", expect_status=403)
        parent_http.patch(
            f"/api/admin/users/{parent_user['id']}/app-admin",
            json={"is_app_admin": False},
            expect_status=409,
        )

    def test_disable_blocks_login_and_revokes_sessions_and_tokens(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        token = self.fx.mint_token(parent)
        bearer_headers = {"Authorization": f"Bearer {token}"}
        self._http(parent).get("/api/babies", headers=bearer_headers)
        admin_http = self._http(admin)
        disabled = admin_http.post(f"/api/admin/users/{parent_user['id']}/disable")
        assert disabled.json()["disabled_at"] is not None
        self._assert_disabled_session_and_token(parent, bearer_headers)
        self._assert_reenable_keeps_old_cookie_dead(admin, parent, parent_user, bearer_headers)

    def test_remove_from_family_disables_until_moved(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        admin_http = self._http(admin)
        uid = parent_user["id"]
        removed = admin_http.delete(f"/api/admin/users/{uid}/membership")
        assert removed.json()["family_id"] is None
        assert removed.json()["disabled_at"] is not None
        admin_http.post(f"/api/admin/users/{uid}/enable", expect_status=409)
        other = self.fx.create_family(admin_http, "Second Family")
        moved = admin_http.post(f"/api/admin/users/{uid}/move", json={"family_id": other["id"]})
        assert moved.json()["family_name"] == "Second Family"
        assert moved.json()["role"] == "parent"
        admin_http.post(f"/api/admin/users/{uid}/enable")

    def test_move_user_changes_family_and_revokes_tokens(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        parent_http = self._http(parent)
        token = self.fx.mint_token(parent)
        other = self.fx.create_family(admin_http, "Second Family")
        admin_http.post(
            f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]}
        )
        assert parent_http.get("/api/auth/me").json()["family_id"] == other["id"]
        self._http(self.fx.fresh_client()).get(
            "/api/babies", headers={"Authorization": f"Bearer {token}"}, expect_status=401
        )
        admin_http.post(
            f"/api/admin/users/{parent_user['id']}/move",
            json={"family_id": 9999},
            expect_status=404,
        )

    def test_invite_with_custom_role_into_other_family(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        other = self.fx.create_family(admin_http, "Second Family")
        admin_http.post(
            "/api/admin/roles",
            json={
                "name": "grandparent",
                "description": "Read-only care view",
                "permissions": ["family:read", "babies:read", "care:read"],
            },
            expect_status=201,
        )
        created = admin_http.post(
            "/api/admin/invites",
            json={"family_id": other["id"], "role": "grandparent", "email": None},
            expect_status=201,
        )
        body = created.json()
        assert body["accept_path"] == f"/invite/{body['token']}"
        assert body["family_name"] == "Second Family"
        assert body["status"] == "pending"
        _client, joined = self.fx.join_invite(
            body["token"], email="grandparent@example.com", display_name="Demo Grandparent"
        )
        assert joined["family_id"] == other["id"]
        assert joined["role"] == "grandparent"
        assert set(joined["permissions"]) == {"family:read", "babies:read", "care:read"}
        listed = admin_http.get("/api/admin/invites").json()
        assert listed[0]["status"] == "accepted"
        assert listed[0]["role"] == "grandparent"
        admin_http.delete(f"/api/admin/invites/{body['id']}", expect_status=409)

    def test_invite_validation_and_revoke(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, _parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        admin_http = self._http(admin)
        fid = admin_user["family_id"]
        existing = admin_http.post(
            "/api/admin/invites",
            json={"family_id": fid, "email": "Parent@Example.com"},
            expect_status=409,
        )
        assert "move" in existing.json()["detail"].lower()
        admin_http.post(
            "/api/admin/invites",
            json={"family_id": fid, "role": "agent_care"},
            expect_status=400,
        )
        admin_http.post("/api/admin/invites", json={"family_id": 9999}, expect_status=404)
        pending = InviteCreator().create(admin_http, email="new@example.com")
        assert pending["role"] == "parent"
        admin_http.delete(f"/api/admin/invites/{pending['id']}", expect_status=204)
        admin_http.get(f"/api/auth/invites/{pending['token']}", expect_status=404)

    def test_roles_listing_marks_system_and_token_roles(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        roles = {r["name"]: r for r in admin_http.get("/api/admin/roles").json()}
        assert "admin" not in roles
        assert roles["parent"]["is_system"] is True
        assert roles["parent"]["scope"] == "membership"
        assert roles["parent"]["member_count"] == 1
        assert roles["app_admin"]["scope"] == "app"
        assert roles["app_admin"]["permissions"] == ["app:admin"]
        assert roles["app_admin"]["member_count"] == 1
        for name in ("agent_worker", "agent_readonly", "agent_care"):
            assert roles[name]["scope"] == "token"
        codes = {p["code"] for p in admin_http.get("/api/admin/permissions").json()}
        assert "app:admin" in codes
        assert "family:invite" not in codes
        assert "users:admin" not in codes
        assert set(roles["parent"]["permissions"]) == codes - {"app:admin"}
        token_roles = {r["name"] for r in admin_http.get("/api/tokens/roles").json()}
        assert {"parent", "agent_worker", "agent_readonly", "agent_care"} <= token_roles

    def test_custom_role_crud_and_system_immutability(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        roles = {r["name"]: r for r in admin_http.get("/api/admin/roles").json()}
        self._assert_system_roles_immutable(admin_http, roles)
        self._assert_custom_role_validation(admin_http)
        role = self._create_viewer_role(admin_http)
        self._assert_rename_propagates(admin_http, parent, parent_user, role)
        self._assert_delete_blocked_until_unused(admin_http, parent_user, role)

    def test_deleting_custom_role_revokes_downscoped_tokens(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        role = admin_http.post(
            "/api/admin/roles",
            json={"name": "reader", "permissions": ["babies:read"]},
            expect_status=201,
        ).json()
        token = self.fx.mint_token(admin, role_id=role["id"])
        headers = {"Authorization": f"Bearer {token}"}
        bearer = self._http(self.fx.fresh_client())
        bearer.get("/api/babies", headers=headers)
        admin_http.delete(f"/api/admin/roles/{role['id']}", expect_status=204)
        bearer.get("/api/babies", headers=headers, expect_status=401)

    def test_family_create_rename_and_list_counts(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        admin_http = self._http(admin)
        admin_http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        )
        created = self.fx.create_family(admin_http, "  Second Family ")
        assert created["name"] == "Second Family"
        assert created["member_count"] == 0
        with self.fx.open_db() as db:
            rules = db.scalar(
                select(func.count())
                .select_from(ReminderRule)
                .where(ReminderRule.family_id == created["id"])
            )
            assert rules and rules > 0
        renamed = admin_http.patch(
            f"/api/admin/families/{created['id']}", json={"name": "Renamed Family"}
        )
        assert renamed.json()["name"] == "Renamed Family"
        rows = {f["name"]: f for f in admin_http.get("/api/admin/families").json()}
        assert rows["Demo Family"]["member_count"] == 2
        assert rows["Demo Family"]["baby_count"] == 1
        assert rows["Renamed Family"]["baby_count"] == 0

    def test_delete_family_guards(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, _parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        own = admin_user["family_id"]
        admin_http.request(
            "DELETE",
            f"/api/admin/families/{own}",
            json={"confirm_name": "Demo Family"},
            expect_status=409,
        )
        other = self.fx.create_family(admin_http, "Second Family")
        admin_http.request(
            "DELETE",
            f"/api/admin/families/{other['id']}",
            json={"confirm_name": "second"},
            expect_status=400,
        )
        admin_http.post(
            f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]}
        )
        admin_http.patch(
            f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
        )
        admin_http.request(
            "DELETE",
            f"/api/admin/families/{other['id']}",
            json={"confirm_name": "Second Family"},
            expect_status=409,
        )

    def test_delete_family_purges_data_media_and_disables_members(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        admin_http = self._http(admin)
        other = self.fx.create_family(admin_http, "Second Family")
        member, member_user = self.fx.join_invite(
            InviteCreator().create(admin_http, family_id=other["id"])["token"],
            email="member@example.com",
        )
        token = self.fx.mint_token(member)
        bid = self._seed_family_content(member)
        pending = InviteCreator().create(admin_http, family_id=other["id"])
        family_media = Path(tmp_path / "media" / str(other["id"]))
        assert any(p.is_file() for p in family_media.rglob("*"))
        own_baby = admin_http.post(
            "/api/babies", json={"name": "Kept Baby", "birth_date": date.today().isoformat()}
        ).json()
        admin_http.request(
            "DELETE",
            f"/api/admin/families/{other['id']}",
            json={"confirm_name": "Second Family"},
            expect_status=204,
        )
        assert not family_media.exists()
        self._assert_family_purged(
            other["id"],
            bid,
            pending["id"],
            member_user["id"],
            own_baby,
            admin_user["family_id"],
        )
        self._http(member).get("/api/babies", expect_status=401)
        self._http(self.fx.fresh_client()).get(
            "/api/babies", headers={"Authorization": f"Bearer {token}"}, expect_status=401
        )
        row = next(
            u for u in admin_http.get("/api/admin/users").json() if u["id"] == member_user["id"]
        )
        assert row["family_id"] is None
        assert row["disabled_at"] is not None

    def _assert_disabled_session_and_token(self, parent, bearer_headers) -> None:
        parent_http = self._http(parent)
        parent_http.get("/api/babies", expect_status=401)
        assert parent_http.get("/api/auth/me").json() is None
        fresh = self._http(self.fx.fresh_client())
        fresh.get("/api/babies", headers=bearer_headers, expect_status=401)
        login = fresh.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.fx.default_password},
            expect_status=403,
        )
        assert login.json()["detail"] == "Account disabled"

    def _assert_reenable_keeps_old_cookie_dead(
        self, admin, parent, parent_user, bearer_headers
    ) -> None:
        admin_http = self._http(admin)
        enabled = admin_http.post(f"/api/admin/users/{parent_user['id']}/enable")
        assert enabled.json()["disabled_at"] is None
        fresh = self._http(self.fx.fresh_client())
        fresh.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.fx.default_password},
        )
        self._http(parent).get("/api/babies", expect_status=401)
        fresh.get("/api/babies")
        self._http(self.fx.fresh_client()).get(
            "/api/babies", headers=bearer_headers, expect_status=401
        )

    def _assert_system_roles_immutable(self, admin_http: HttpClient, roles) -> None:
        admin_http.patch(
            f"/api/admin/roles/{roles['parent']['id']}",
            json={"description": "x"},
            expect_status=409,
        )
        admin_http.delete(f"/api/admin/roles/{roles['agent_care']['id']}", expect_status=409)

    def _assert_custom_role_validation(self, admin_http: HttpClient) -> None:
        bad = [
            {"name": "Bad Name!", "permissions": []},
            {"name": "admin", "permissions": []},
            {"name": "app_admin", "permissions": []},
            {"name": "viewer", "permissions": ["nope:read"]},
            {"name": "sneaky", "permissions": ["app:admin"]},
        ]
        for body in bad:
            admin_http.post("/api/admin/roles", json=body, expect_status=400)
        admin_http.post(
            "/api/admin/roles", json={"name": "parent", "permissions": []}, expect_status=409
        )

    def _create_viewer_role(self, admin_http: HttpClient) -> dict:
        created = admin_http.post(
            "/api/admin/roles",
            json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
            expect_status=201,
        )
        role = created.json()
        assert role["is_system"] is False
        assert role["scope"] == "membership"
        admin_http.post(
            "/api/admin/roles", json={"name": "viewer", "permissions": []}, expect_status=409
        )
        return role

    def _assert_rename_propagates(self, admin_http: HttpClient, parent, parent_user, role) -> None:
        parent_http = self._http(parent)
        admin_http.patch(f"/api/admin/users/{parent_user['id']}/role", json={"role": "viewer"})
        renamed = admin_http.patch(
            f"/api/admin/roles/{role['id']}",
            json={
                "name": "care-viewer",
                "description": "Care read-only",
                "permissions": ["babies:read", "care:read", "growth:read"],
            },
        )
        assert renamed.json()["member_count"] == 1
        me = parent_http.get("/api/auth/me").json()
        assert me["role"] == "care-viewer"
        assert set(me["permissions"]) == {"babies:read", "care:read", "growth:read"}

    def _assert_delete_blocked_until_unused(
        self, admin_http: HttpClient, parent_user, role
    ) -> None:
        admin_http.delete(f"/api/admin/roles/{role['id']}", expect_status=409)
        admin_http.patch(f"/api/admin/users/{parent_user['id']}/role", json={"role": "parent"})
        pending = InviteCreator().create(admin_http, role="care-viewer")
        admin_http.delete(f"/api/admin/roles/{role['id']}", expect_status=409)
        admin_http.delete(f"/api/admin/invites/{pending['id']}", expect_status=204)
        admin_http.delete(f"/api/admin/roles/{role['id']}", expect_status=204)
        assert "care-viewer" not in {r["name"] for r in admin_http.get("/api/admin/roles").json()}

    def _seed_family_content(self, member) -> int:
        member_http = self._http(member)
        baby = member_http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()
        bid = baby["id"]
        member_http.post(
            f"/api/babies/{bid}/avatar",
            files={"file": ("avatar.png", BytesIO(_PNG), "image/png")},
        )
        member_http.post(f"/api/babies/{bid}/events", json={"kind": "pee"})
        member_http.post(f"/api/babies/{bid}/measurements", json={"weight_kg": 4.2})
        milestone = member_http.post(
            f"/api/babies/{bid}/milestones", json={"title": "Demo milestone"}
        ).json()
        member_http.post(
            f"/api/babies/{bid}/milestones/{milestone['id']}/media",
            files={"file": ("demo.png", BytesIO(_PNG), "image/png")},
        )
        member_http.post(
            "/api/tracks/upload",
            data={"title": "Demo lullaby"},
            files={"file": ("demo.mp3", BytesIO(b"ID3demo"), "audio/mpeg")},
        )
        return bid

    def _assert_family_purged(
        self,
        family_id: int,
        baby_id: int,
        invite_id: int,
        member_id: int,
        own_baby: dict,
        kept_family_id: int,
    ) -> None:
        with self.fx.open_db() as db:
            assert db.get(Family, family_id) is None
            assert db.scalar(select(func.count()).select_from(Baby).where(Baby.id == baby_id)) == 0
            for model in (CareEvent, Measurement, Milestone):
                assert (
                    db.scalar(
                        select(func.count()).select_from(model).where(model.baby_id == baby_id)
                    )
                    == 0
                )
            assert db.scalar(select(func.count()).select_from(MilestoneMedia)) == 0
            assert (
                db.scalar(
                    select(func.count()).select_from(Track).where(Track.family_id == family_id)
                )
                == 0
            )
            assert (
                db.scalar(
                    select(func.count())
                    .select_from(ReminderRule)
                    .where(ReminderRule.family_id == family_id)
                )
                == 0
            )
            assert db.get(FamilyInvite, invite_id) is None
            assert (
                db.scalar(
                    select(func.count())
                    .select_from(FamilyMembership)
                    .where(FamilyMembership.family_id == family_id)
                )
                == 0
            )
            former = db.get(User, member_id)
            assert former is not None and former.disabled_at is not None
            assert all(
                t.revoked_at is not None
                for t in db.scalars(select(ApiToken).where(ApiToken.user_id == former.id))
            )
            assert db.get(Baby, own_baby["id"]) is not None
            assert db.get(Family, kept_family_id) is not None
