"""App-wide admin console API. Demo data only (*@example.com, fictional names)."""

from datetime import date
from io import BytesIO
from pathlib import Path

from sqlalchemy import func, select

from tests.helpers import AppAdminFixture, InviteCreator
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

    def test_first_registered_user_is_app_admin_and_invitee_is_not(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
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

    def test_admin_endpoints_forbid_non_admin(self, tmp_path, monkeypatch) -> None:
        _admin, _admin_user, parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        for method, path, body in ADMIN_ENDPOINTS:
            res = parent.request(method, path, json=body)
            assert res.status_code == 403, f"{method} {path}: {res.text}"
            assert res.json()["detail"] == "App admin only"

    def test_admin_endpoints_reject_app_admin_api_token(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        token = self.fx.mint_token(admin)
        bearer = self.fx.fresh_client()
        headers = {"Authorization": f"Bearer {token}"}
        for method, path, body in ADMIN_ENDPOINTS:
            res = bearer.request(method, path, json=body, headers=headers)
            assert res.status_code == 403, f"{method} {path}: {res.text}"
            assert "API token" in res.json()["detail"]

    def test_token_me_hides_app_admin_and_unauthenticated_is_401(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        token = self.fx.mint_token(admin)
        bearer = self.fx.fresh_client()
        me = bearer.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.json()["is_app_admin"] is False
        assert self.fx.fresh_client().get("/api/admin/users").status_code == 401

    def test_parents_cannot_create_invites_anywhere(self, tmp_path, monkeypatch) -> None:
        _admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        legacy = parent.post("/api/family/invites", json={})
        assert legacy.status_code in {404, 405}
        denied = parent.post("/api/admin/invites", json={"family_id": parent_user["family_id"]})
        assert denied.status_code == 403

    def test_list_users_and_change_role(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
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
        assert (
            admin.patch(
                f"/api/admin/users/{parent_user['id']}/role", json={"role": "agent_care"}
            ).status_code
            == 400
        )
        assert (
            admin.patch(
                f"/api/admin/users/{parent_user['id']}/role", json={"role": "nope"}
            ).status_code
            == 400
        )

    def test_last_app_admin_cannot_be_demoted_or_disabled(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, parent, parent_user = self.fx.prepare_with_parent(tmp_path, monkeypatch)
        me = admin_user["id"]
        assert (
            admin.patch(
                f"/api/admin/users/{me}/app-admin", json={"is_app_admin": False}
            ).status_code
            == 409
        )
        assert admin.post(f"/api/admin/users/{me}/disable").status_code == 409
        assert admin.delete(f"/api/admin/users/{me}/membership").status_code == 409
        promoted = admin.patch(
            f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
        )
        assert promoted.status_code == 200
        assert parent.get("/api/auth/me").json()["is_app_admin"] is True
        assert (
            admin.patch(
                f"/api/admin/users/{me}/app-admin", json={"is_app_admin": False}
            ).status_code
            == 200
        )
        assert admin.get("/api/admin/users").status_code == 403
        assert (
            parent.patch(
                f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": False}
            ).status_code
            == 409
        )

    def test_disable_blocks_login_and_revokes_sessions_and_tokens(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        token = self.fx.mint_token(parent)
        bearer_headers = {"Authorization": f"Bearer {token}"}
        assert parent.get("/api/babies", headers=bearer_headers).status_code == 200
        disabled = admin.post(f"/api/admin/users/{parent_user['id']}/disable")
        assert disabled.status_code == 200, disabled.text
        assert disabled.json()["disabled_at"] is not None
        self._assert_disabled_session_and_token(parent, bearer_headers)
        self._assert_reenable_keeps_old_cookie_dead(admin, parent, parent_user, bearer_headers)

    def test_remove_from_family_disables_until_moved(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        uid = parent_user["id"]
        removed = admin.delete(f"/api/admin/users/{uid}/membership")
        assert removed.status_code == 200, removed.text
        assert removed.json()["family_id"] is None
        assert removed.json()["disabled_at"] is not None
        assert admin.post(f"/api/admin/users/{uid}/enable").status_code == 409
        other = self.fx.create_family(admin, "Second Family")
        moved = admin.post(f"/api/admin/users/{uid}/move", json={"family_id": other["id"]})
        assert moved.status_code == 200, moved.text
        assert moved.json()["family_name"] == "Second Family"
        assert moved.json()["role"] == "parent"
        assert admin.post(f"/api/admin/users/{uid}/enable").status_code == 200

    def test_move_user_changes_family_and_revokes_tokens(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        token = self.fx.mint_token(parent)
        other = self.fx.create_family(admin, "Second Family")
        moved = admin.post(
            f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]}
        )
        assert moved.status_code == 200, moved.text
        assert parent.get("/api/auth/me").json()["family_id"] == other["id"]
        bearer = self.fx.fresh_client()
        assert (
            bearer.get("/api/babies", headers={"Authorization": f"Bearer {token}"}).status_code
            == 401
        )
        assert (
            admin.post(
                f"/api/admin/users/{parent_user['id']}/move", json={"family_id": 9999}
            ).status_code
            == 404
        )

    def test_invite_with_custom_role_into_other_family(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        other = self.fx.create_family(admin, "Second Family")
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
        _client, joined = self.fx.join_invite(
            body["token"], email="grandparent@example.com", display_name="Demo Grandparent"
        )
        assert joined["family_id"] == other["id"]
        assert joined["role"] == "grandparent"
        assert set(joined["permissions"]) == {"family:read", "babies:read", "care:read"}
        listed = admin.get("/api/admin/invites").json()
        assert listed[0]["status"] == "accepted"
        assert listed[0]["role"] == "grandparent"
        assert admin.delete(f"/api/admin/invites/{body['id']}").status_code == 409

    def test_invite_validation_and_revoke(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, _parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        fid = admin_user["family_id"]
        existing = admin.post(
            "/api/admin/invites", json={"family_id": fid, "email": "Parent@Example.com"}
        )
        assert existing.status_code == 409
        assert "move" in existing.json()["detail"].lower()
        assert (
            admin.post(
                "/api/admin/invites", json={"family_id": fid, "role": "agent_care"}
            ).status_code
            == 400
        )
        assert admin.post("/api/admin/invites", json={"family_id": 9999}).status_code == 404
        pending = InviteCreator().create(admin, email="new@example.com")
        assert pending["role"] == "parent"
        assert admin.delete(f"/api/admin/invites/{pending['id']}").status_code == 204
        assert admin.get(f"/api/auth/invites/{pending['token']}").status_code == 404

    def test_roles_listing_marks_system_and_token_roles(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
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
        token_roles = {r["name"] for r in admin.get("/api/tokens/roles").json()}
        assert {"parent", "agent_worker", "agent_readonly", "agent_care"} <= token_roles

    def test_custom_role_crud_and_system_immutability(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}
        self._assert_system_roles_immutable(admin, roles)
        self._assert_custom_role_validation(admin)
        role = self._create_viewer_role(admin)
        self._assert_rename_propagates(admin, parent, parent_user, role)
        self._assert_delete_blocked_until_unused(admin, parent_user, role)

    def test_deleting_custom_role_revokes_downscoped_tokens(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        role = admin.post(
            "/api/admin/roles", json={"name": "reader", "permissions": ["babies:read"]}
        ).json()
        token = self.fx.mint_token(admin, role_id=role["id"])
        headers = {"Authorization": f"Bearer {token}"}
        bearer = self.fx.fresh_client()
        assert bearer.get("/api/babies", headers=headers).status_code == 200
        assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 204
        assert bearer.get("/api/babies", headers=headers).status_code == 401

    def test_family_create_rename_and_list_counts(self, tmp_path, monkeypatch) -> None:
        admin, _admin_user, _parent, _parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        admin.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        )
        created = self.fx.create_family(admin, "  Second Family ")
        assert created["name"] == "Second Family"
        assert created["member_count"] == 0
        with self.fx.open_db() as db:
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

    def test_delete_family_guards(self, tmp_path, monkeypatch) -> None:
        admin, admin_user, _parent, parent_user = self.fx.prepare_with_parent(
            tmp_path, monkeypatch
        )
        own = admin_user["family_id"]
        assert (
            admin.request(
                "DELETE", f"/api/admin/families/{own}", json={"confirm_name": "Demo Family"}
            ).status_code
            == 409
        )
        other = self.fx.create_family(admin, "Second Family")
        assert (
            admin.request(
                "DELETE",
                f"/api/admin/families/{other['id']}",
                json={"confirm_name": "second"},
            ).status_code
            == 400
        )
        admin.post(f"/api/admin/users/{parent_user['id']}/move", json={"family_id": other["id"]})
        admin.patch(
            f"/api/admin/users/{parent_user['id']}/app-admin", json={"is_app_admin": True}
        )
        assert (
            admin.request(
                "DELETE",
                f"/api/admin/families/{other['id']}",
                json={"confirm_name": "Second Family"},
            ).status_code
            == 409
        )

    def test_delete_family_purges_data_media_and_disables_members(
        self, tmp_path, monkeypatch
    ) -> None:
        admin, admin_user = self.fx.boot_admin(tmp_path, monkeypatch)
        other = self.fx.create_family(admin, "Second Family")
        member, member_user = self.fx.join_invite(
            InviteCreator().create(admin, family_id=other["id"])["token"],
            email="member@example.com",
        )
        token = self.fx.mint_token(member)
        bid = self._seed_family_content(member)
        pending = InviteCreator().create(admin, family_id=other["id"])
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
        self._assert_family_purged(
            other["id"],
            bid,
            pending["id"],
            member_user["id"],
            own_baby,
            admin_user["family_id"],
        )
        assert member.get("/api/babies").status_code == 401
        assert (
            self.fx.fresh_client()
            .get("/api/babies", headers={"Authorization": f"Bearer {token}"})
            .status_code
            == 401
        )
        row = next(
            u for u in admin.get("/api/admin/users").json() if u["id"] == member_user["id"]
        )
        assert row["family_id"] is None
        assert row["disabled_at"] is not None

    def _assert_disabled_session_and_token(self, parent, bearer_headers) -> None:
        assert parent.get("/api/babies").status_code == 401
        assert parent.get("/api/auth/me").json() is None
        fresh = self.fx.fresh_client()
        assert fresh.get("/api/babies", headers=bearer_headers).status_code == 401
        login = fresh.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.fx.default_password},
        )
        assert login.status_code == 403
        assert login.json()["detail"] == "Account disabled"

    def _assert_reenable_keeps_old_cookie_dead(
        self, admin, parent, parent_user, bearer_headers
    ) -> None:
        enabled = admin.post(f"/api/admin/users/{parent_user['id']}/enable")
        assert enabled.status_code == 200
        assert enabled.json()["disabled_at"] is None
        fresh = self.fx.fresh_client()
        relogin = fresh.post(
            "/api/auth/login",
            json={"email": "parent@example.com", "password": self.fx.default_password},
        )
        assert relogin.status_code == 200
        assert parent.get("/api/babies").status_code == 401
        assert fresh.get("/api/babies").status_code == 200
        assert self.fx.fresh_client().get("/api/babies", headers=bearer_headers).status_code == 401

    def _assert_system_roles_immutable(self, admin, roles) -> None:
        assert (
            admin.patch(
                f"/api/admin/roles/{roles['parent']['id']}", json={"description": "x"}
            ).status_code
            == 409
        )
        assert admin.delete(f"/api/admin/roles/{roles['agent_care']['id']}").status_code == 409

    def _assert_custom_role_validation(self, admin) -> None:
        bad = [
            {"name": "Bad Name!", "permissions": []},
            {"name": "admin", "permissions": []},
            {"name": "app_admin", "permissions": []},
            {"name": "viewer", "permissions": ["nope:read"]},
            {"name": "sneaky", "permissions": ["app:admin"]},
        ]
        for body in bad:
            assert admin.post("/api/admin/roles", json=body).status_code == 400
        assert (
            admin.post("/api/admin/roles", json={"name": "parent", "permissions": []}).status_code
            == 409
        )

    def _create_viewer_role(self, admin) -> dict:
        created = admin.post(
            "/api/admin/roles",
            json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
        )
        assert created.status_code == 201, created.text
        role = created.json()
        assert role["is_system"] is False
        assert role["scope"] == "membership"
        assert (
            admin.post("/api/admin/roles", json={"name": "viewer", "permissions": []}).status_code
            == 409
        )
        return role

    def _assert_rename_propagates(self, admin, parent, parent_user, role) -> None:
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

    def _assert_delete_blocked_until_unused(self, admin, parent_user, role) -> None:
        assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 409
        admin.patch(f"/api/admin/users/{parent_user['id']}/role", json={"role": "parent"})
        pending = InviteCreator().create(admin, role="care-viewer")
        assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 409
        admin.delete(f"/api/admin/invites/{pending['id']}")
        assert admin.delete(f"/api/admin/roles/{role['id']}").status_code == 204
        assert "care-viewer" not in {r["name"] for r in admin.get("/api/admin/roles").json()}

    def _seed_family_content(self, member) -> int:
        baby = member.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()
        bid = baby["id"]
        assert (
            member.post(
                f"/api/babies/{bid}/avatar",
                files={"file": ("avatar.png", BytesIO(_PNG), "image/png")},
            ).status_code
            == 200
        )
        assert member.post(f"/api/babies/{bid}/events", json={"kind": "pee"}).status_code == 200
        assert (
            member.post(f"/api/babies/{bid}/measurements", json={"weight_kg": 4.2}).status_code
            == 200
        )
        milestone = member.post(
            f"/api/babies/{bid}/milestones", json={"title": "Demo milestone"}
        ).json()
        assert (
            member.post(
                f"/api/babies/{bid}/milestones/{milestone['id']}/media",
                files={"file": ("demo.png", BytesIO(_PNG), "image/png")},
            ).status_code
            == 200
        )
        assert (
            member.post(
                "/api/tracks/upload",
                data={"title": "Demo lullaby"},
                files={"file": ("demo.mp3", BytesIO(b"ID3demo"), "audio/mpeg")},
            ).status_code
            == 200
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
