"""App admin console — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import date
from io import BytesIO
from pathlib import Path

import sqlalchemy as sa
from alembic.config import Config
from sqlalchemy import func, select

from alembic import command
from tests.shared.http import HttpClient
from tests.unit.admin.base import AdminTestCase
from tests.unit.base import InviteCreator
from tummytime.db.models import (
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
from tummytime.schemas import (
    AdminFamilyOut,
    AdminInviteCreatedOut,
    AdminInviteOut,
    AdminRoleOut,
    AdminUserOut,
    BabyOut,
    ErrorBody,
    MilestoneOut,
    PermissionOut,
    RoleOut,
    UserOut,
)


class TestAdminDb(AdminTestCase):
    def test_create_family_persists(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            created = self.create_admin_family("Layer Family")
            row = self.assert_row_exists(Family, id=created.id)
            self.assert_columns(row, name="Layer Family")


class TestAdminAuthn(AdminTestCase):
    def test_list_users_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/admin/users")

    def test_create_family_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/admin/families", json={"name": "X"})


class TestAdminAuthz(AdminTestCase):
    def test_non_admin_parent_forbidden(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.assert_forbidden(self.parent_http, "GET", "/api/v1/admin/users")
            self.assert_forbidden(
                self.parent_http, "POST", "/api/v1/admin/families", json={"name": "Nope"}
            )

    def test_bearer_never_gets_app_admin(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            token = self.mint_admin_token(name="admin-agent")
            bearer = self.bearer_http(token)
            self.assert_forbidden(bearer, "GET", "/api/v1/admin/users")
            self.assert_forbidden(bearer, "POST", "/api/v1/admin/families", json={"name": "Nope"})


ADMIN_ENDPOINTS = [
    ("GET", "/api/v1/admin/usage", None),
    ("GET", "/api/v1/admin/users", None),
    ("PATCH", "/api/v1/admin/users/1/role", {"role": "parent"}),
    ("POST", "/api/v1/admin/users/1/move", {"family_id": 1}),
    ("PATCH", "/api/v1/admin/users/1/app-admin", {"is_app_admin": False}),
    ("POST", "/api/v1/admin/users/1/disable", None),
    ("POST", "/api/v1/admin/users/1/enable", None),
    ("DELETE", "/api/v1/admin/users/1/membership", None),
    ("GET", "/api/v1/admin/families", None),
    ("POST", "/api/v1/admin/families", {"name": "Other Family"}),
    ("PATCH", "/api/v1/admin/families/1", {"name": "Renamed"}),
    ("DELETE", "/api/v1/admin/families/1", {"confirm_name": "Demo Family"}),
    ("GET", "/api/v1/admin/invites", None),
    ("POST", "/api/v1/admin/invites", {"family_id": 1, "role": "parent"}),
    ("POST", "/api/v1/admin/invites/new-family", {"family_name": "New Family"}),
    ("GET", "/api/v1/admin/beta-requests", None),
    ("POST", "/api/v1/admin/beta-requests/1/approve", {}),
    ("POST", "/api/v1/admin/beta-requests/1/reject", None),
    ("DELETE", "/api/v1/admin/invites/1", None),
    ("GET", "/api/v1/admin/permissions", None),
    ("GET", "/api/v1/admin/roles", None),
    ("POST", "/api/v1/admin/roles", {"name": "viewer", "permissions": []}),
    ("PATCH", "/api/v1/admin/roles/1", {"description": "x"}),
    ("DELETE", "/api/v1/admin/roles/1", None),
    ("GET", "/api/v1/admin/backup/export", None),
    ("POST", "/api/v1/admin/backup/import", None),
]


class TestAdminApi(AdminTestCase):
    def test_first_registered_user_is_app_admin_and_invitee_is_not(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            assert self.admin_user.is_app_admin is True
            assert self.admin_user.role == "parent"
            assert "app:admin" in self.admin_user.permissions
            assert self.admin_http.get("/api/v1/auth/me").parse(UserOut).is_app_admin is True
            assert self.parent_user.is_app_admin is False
            assert self.parent_http.get("/api/v1/auth/me").parse(UserOut).is_app_admin is False
            perms = set(self.parent_user.permissions)
            assert "app:admin" not in perms
            assert "family:invite" in perms
            assert "users:admin" not in perms
            assert {"care:write", "tokens:manage"} <= perms

    def test_admin_endpoints_forbid_non_admin(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            parent_http = self.parent_http
            for method, path, body in ADMIN_ENDPOINTS:
                res = parent_http.request(method, path, json=body, expect_status=403)
                assert res.parse(ErrorBody).detail == "App admin only"

    def test_admin_endpoints_reject_app_admin_api_token(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            token = self.mint_admin_token()
            bearer = self.http_for(self.fresh_client())
            headers = {"Authorization": f"Bearer {token}"}
            for method, path, body in ADMIN_ENDPOINTS:
                res = bearer.request(method, path, json=body, headers=headers, expect_status=403)
                assert "API token" in str(res.parse(ErrorBody).detail)

    def test_token_me_hides_app_admin_and_unauthenticated_is_401(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            token = self.mint_admin_token()
            bearer = self.http_for(self.fresh_client())
            me = bearer.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
            assert me.parse(UserOut).is_app_admin is False
            self.http_for(self.fresh_client()).get("/api/v1/admin/users", expect_status=401)

    def test_parents_can_invite_into_their_family_but_not_admin_invites(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            parent_http = self.parent_http
            created = parent_http.post("/api/v1/family/invites", json={}, expect_status=201)
            assert created.json()["accept_path"].startswith("/invite/")
            parent_http.post(
                "/api/v1/admin/invites",
                json={"family_id": self.parent_user.family_id},
                expect_status=403,
            )

    def test_list_users_and_change_role(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            rows = admin_http.get("/api/v1/admin/users").parse_list(AdminUserOut)
            assert [r.email for r in rows] == ["admin@example.com", "parent@example.com"]
            assert rows[0].is_app_admin is True
            assert rows[1].family_name == "Demo Family"
            admin_http.post(
                "/api/v1/admin/roles",
                json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
                expect_status=201,
            )
            uid = self.parent_user.id
            changed = admin_http.patch(f"/api/v1/admin/users/{uid}/role", json={"role": "viewer"})
            assert changed.parse(AdminUserOut).role == "viewer"
            admin_http.patch(
                f"/api/v1/admin/users/{uid}/role", json={"role": "agent_care"}, expect_status=400
            )
            admin_http.patch(
                f"/api/v1/admin/users/{uid}/role", json={"role": "nope"}, expect_status=400
            )

    def test_last_app_admin_cannot_be_demoted_or_disabled(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            parent_http = self.parent_http
            me = self.admin_user.id
            parent_id = self.parent_user.id
            admin_http.patch(
                f"/api/v1/admin/users/{me}/app-admin",
                json={"is_app_admin": False},
                expect_status=409,
            )
            admin_http.post(f"/api/v1/admin/users/{me}/disable", expect_status=409)
            admin_http.delete(f"/api/v1/admin/users/{me}/membership", expect_status=409)
            admin_http.patch(
                f"/api/v1/admin/users/{parent_id}/app-admin", json={"is_app_admin": True}
            )
            assert parent_http.get("/api/v1/auth/me").parse(UserOut).is_app_admin is True
            admin_http.patch(f"/api/v1/admin/users/{me}/app-admin", json={"is_app_admin": False})
            admin_http.get("/api/v1/admin/users", expect_status=403)
            parent_http.patch(
                f"/api/v1/admin/users/{parent_id}/app-admin",
                json={"is_app_admin": False},
                expect_status=409,
            )

    def test_disable_blocks_login_and_revokes_sessions_and_tokens(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            token = self.fx.mint_token(self.parent)
            bearer_headers = {"Authorization": f"Bearer {token}"}
            self.parent_http.get("/api/v1/babies", headers=bearer_headers)
            disabled = self.admin_http.post(
                f"/api/v1/admin/users/{self.parent_user.id}/disable"
            ).parse(AdminUserOut)
            assert disabled.disabled_at is not None
            self._assert_disabled_session_and_token(self.parent, bearer_headers)
            self._assert_reenable_keeps_old_cookie_dead(
                self.admin, self.parent, self.parent_user, bearer_headers
            )

    def test_remove_from_family_disables_until_moved(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            uid = self.parent_user.id
            removed = admin_http.delete(f"/api/v1/admin/users/{uid}/membership").parse(AdminUserOut)
            assert removed.family_id is None
            assert removed.disabled_at is not None
            admin_http.post(f"/api/v1/admin/users/{uid}/enable", expect_status=409)
            other = self.fx.create_family(admin_http, "Second Family")
            moved = admin_http.post(
                f"/api/v1/admin/users/{uid}/move", json={"family_id": other.id}
            ).parse(AdminUserOut)
            assert moved.family_name == "Second Family"
            assert moved.role == "parent"
            admin_http.post(f"/api/v1/admin/users/{uid}/enable")

    def test_move_user_changes_family_and_revokes_tokens(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            parent_http = self.parent_http
            token = self.fx.mint_token(self.parent)
            other = self.fx.create_family(admin_http, "Second Family")
            uid = self.parent_user.id
            admin_http.post(f"/api/v1/admin/users/{uid}/move", json={"family_id": other.id})
            assert parent_http.get("/api/v1/auth/me").parse(UserOut).family_id == other.id
            self.http_for(self.fresh_client()).get(
                "/api/v1/babies", headers={"Authorization": f"Bearer {token}"}, expect_status=401
            )
            admin_http.post(
                f"/api/v1/admin/users/{uid}/move", json={"family_id": 9999}, expect_status=404
            )

    def test_invite_with_custom_role_into_other_family(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            admin_http = self.admin_http
            other = self.fx.create_family(admin_http, "Second Family")
            admin_http.post(
                "/api/v1/admin/roles",
                json={
                    "name": "grandparent",
                    "description": "Read-only care view",
                    "permissions": ["family:read", "babies:read", "care:read"],
                },
                expect_status=201,
            )
            body = admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": other.id, "role": "grandparent", "email": None},
                expect_status=201,
            ).parse(AdminInviteCreatedOut)
            assert body.accept_path == f"/invite/{body.token}"
            assert body.family_name == "Second Family"
            assert body.status == "pending"
            (_client, joined) = self.fx.join_invite(
                body.token, email="grandparent@example.com", display_name="Demo Grandparent"
            )
            assert joined.family_id == other.id
            assert joined.role == "grandparent"
            assert set(joined.permissions) == {"family:read", "babies:read", "care:read"}
            listed = admin_http.get("/api/v1/admin/invites").parse_list(AdminInviteOut)
            assert listed[0].status == "accepted"
            assert listed[0].role == "grandparent"
            admin_http.delete(f"/api/v1/admin/invites/{body.id}", expect_status=409)

    def test_invite_validation_and_revoke(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            fid = self.admin_user.family_id
            assert fid is not None
            existing = admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": fid, "email": "Parent@Example.com"},
                expect_status=409,
            )
            assert "move" in str(existing.parse(ErrorBody).detail).lower()
            admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": fid, "role": "agent_care"},
                expect_status=400,
            )
            admin_http.post("/api/v1/admin/invites", json={"family_id": 9999}, expect_status=404)
            pending = InviteCreator().create(admin_http, email="new@example.com")
            assert pending.role == "parent"
            admin_http.delete(f"/api/v1/admin/invites/{pending.id}", expect_status=204)
            admin_http.get(f"/api/v1/auth/invites/{pending.token}", expect_status=404)

    def test_roles_listing_marks_system_and_token_roles(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            admin_http = self.admin_http
            roles = {
                r.name: r for r in admin_http.get("/api/v1/admin/roles").parse_list(AdminRoleOut)
            }
            assert "admin" not in roles
            assert roles["parent"].is_system is True
            assert roles["parent"].scope == "membership"
            assert roles["parent"].member_count == 1
            assert roles["app_admin"].scope == "app"
            assert roles["app_admin"].permissions == ["app:admin"]
            assert roles["app_admin"].member_count == 1
            for name in ("agent_worker", "agent_readonly", "agent_care"):
                assert roles[name].scope == "token"
            codes = {
                p.code
                for p in admin_http.get("/api/v1/admin/permissions").parse_list(PermissionOut)
            }
            assert "app:admin" in codes
            assert "family:invite" in codes
            assert "users:admin" not in codes
            assert set(roles["parent"].permissions) == codes - {"app:admin"}
            token_roles = {
                r.name for r in admin_http.get("/api/v1/tokens/roles").parse_list(RoleOut)
            }
            assert {"parent", "agent_worker", "agent_readonly", "agent_care"} <= token_roles

    def test_custom_role_crud_and_system_immutability(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            roles = {
                r.name: r for r in admin_http.get("/api/v1/admin/roles").parse_list(AdminRoleOut)
            }
            self._assert_system_roles_immutable(admin_http, roles)
            self._assert_custom_role_validation(admin_http)
            role = self._create_viewer_role(admin_http)
            self._assert_rename_propagates(admin_http, self.parent, self.parent_user, role)
            self._assert_delete_blocked_until_unused(admin_http, self.parent_user, role)

    def test_deleting_custom_role_revokes_downscoped_tokens(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            admin_http = self.admin_http
            role = admin_http.post(
                "/api/v1/admin/roles",
                json={"name": "reader", "permissions": ["babies:read"]},
                expect_status=201,
            ).parse(AdminRoleOut)
            token = self.fx.mint_token(self.admin, role_id=role.id)
            headers = {"Authorization": f"Bearer {token}"}
            bearer = self.http_for(self.fresh_client())
            bearer.get("/api/v1/babies", headers=headers)
            admin_http.delete(f"/api/v1/admin/roles/{role.id}", expect_status=204)
            bearer.get("/api/v1/babies", headers=headers, expect_status=401)

    def test_family_create_rename_and_list_counts(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            admin_http.post(
                "/api/v1/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
            )
            created = self.fx.create_family(admin_http, "  Second Family ")
            assert created.name == "Second Family"
            assert created.member_count == 0
            with self.fx.open_db() as db:
                rules = db.scalar(
                    select(func.count())
                    .select_from(ReminderRule)
                    .where(ReminderRule.family_id == created.id)
                )
                assert rules and rules > 0
            renamed = admin_http.patch(
                f"/api/v1/admin/families/{created.id}", json={"name": "Renamed Family"}
            ).parse(AdminFamilyOut)
            assert renamed.name == "Renamed Family"
            rows = {
                f.name: f
                for f in admin_http.get("/api/v1/admin/families").parse_list(AdminFamilyOut)
            }
            assert rows["Demo Family"].member_count == 2
            assert rows["Demo Family"].baby_count == 1
            assert rows["Renamed Family"].baby_count == 0

    def test_delete_family_guards(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            admin_http = self.admin_http
            own = self.admin_user.family_id
            assert own is not None
            parent_id = self.parent_user.id
            admin_http.request(
                "DELETE",
                f"/api/v1/admin/families/{own}",
                json={"confirm_name": "Demo Family"},
                expect_status=409,
            )
            other = self.fx.create_family(admin_http, "Second Family")
            admin_http.request(
                "DELETE",
                f"/api/v1/admin/families/{other.id}",
                json={"confirm_name": "second"},
                expect_status=400,
            )
            admin_http.post(f"/api/v1/admin/users/{parent_id}/move", json={"family_id": other.id})
            admin_http.patch(
                f"/api/v1/admin/users/{parent_id}/app-admin", json={"is_app_admin": True}
            )
            admin_http.request(
                "DELETE",
                f"/api/v1/admin/families/{other.id}",
                json={"confirm_name": "Second Family"},
                expect_status=409,
            )

    def test_delete_family_purges_data_media_and_disables_members(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            admin_http = self.admin_http
            other = self.fx.create_family(admin_http, "Second Family")
            (member, member_user) = self.fx.join_invite(
                InviteCreator().create(admin_http, family_id=other.id).token,
                email="member@example.com",
            )
            token = self.fx.mint_token(member)
            bid = self._seed_family_content(member)
            pending = InviteCreator().create(admin_http, family_id=other.id)
            family_media = Path(tmp_path / "media" / str(other.id))
            assert any(p.is_file() for p in family_media.rglob("*"))
            own_baby = admin_http.post(
                "/api/v1/babies", json={"name": "Kept Baby", "birth_date": date.today().isoformat()}
            ).parse(BabyOut)
            admin_http.request(
                "DELETE",
                f"/api/v1/admin/families/{other.id}",
                json={"confirm_name": "Second Family"},
                expect_status=204,
            )
            assert not family_media.exists()
            assert self.admin_user.family_id is not None
            self._assert_family_purged(
                other.id,
                bid,
                pending.id,
                member_user.id,
                own_baby,
                self.admin_user.family_id,
            )
            self.http_for(member).get("/api/v1/babies", expect_status=401)
            self.http_for(self.fresh_client()).get(
                "/api/v1/babies", headers={"Authorization": f"Bearer {token}"}, expect_status=401
            )
            row = next(
                u
                for u in admin_http.get("/api/v1/admin/users").parse_list(AdminUserOut)
                if u.id == member_user.id
            )
            assert row.family_id is None
            assert row.disabled_at is not None

    def _assert_disabled_session_and_token(self, parent, bearer_headers) -> None:
        parent_http = self.http_for(parent)
        parent_http.get("/api/v1/babies", expect_status=401)
        assert parent_http.get("/api/v1/auth/me").json() is None
        fresh = self.http_for(self.fresh_client())
        fresh.get("/api/v1/babies", headers=bearer_headers, expect_status=401)
        login = fresh.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {
                    "email": "parent@example.com",
                    "password": self.fx.default_password,
                },
            },
            expect_status=403,
        )
        assert login.parse(ErrorBody).detail == "Account disabled"

    def _assert_reenable_keeps_old_cookie_dead(
        self, admin, parent, parent_user, bearer_headers
    ) -> None:
        admin_http = self.http_for(admin)
        enabled = admin_http.post(f"/api/v1/admin/users/{parent_user.id}/enable").parse(
            AdminUserOut
        )
        assert enabled.disabled_at is None
        fresh = self.http_for(self.fresh_client())
        fresh.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {
                    "email": "parent@example.com",
                    "password": self.fx.default_password,
                },
            },
        )
        self.http_for(parent).get("/api/v1/babies", expect_status=401)
        fresh.get("/api/v1/babies")
        self.http_for(self.fresh_client()).get(
            "/api/v1/babies", headers=bearer_headers, expect_status=401
        )

    def _assert_system_roles_immutable(
        self, admin_http: HttpClient, roles: dict[str, AdminRoleOut]
    ) -> None:
        admin_http.patch(
            f"/api/v1/admin/roles/{roles['parent'].id}",
            json={"description": "x"},
            expect_status=409,
        )
        admin_http.delete(f"/api/v1/admin/roles/{roles['agent_care'].id}", expect_status=409)

    def _assert_custom_role_validation(self, admin_http: HttpClient) -> None:
        bad = [
            {"name": "Bad Name!", "permissions": []},
            {"name": "admin", "permissions": []},
            {"name": "app_admin", "permissions": []},
            {"name": "viewer", "permissions": ["nope:read"]},
            {"name": "sneaky", "permissions": ["app:admin"]},
        ]
        for body in bad:
            admin_http.post("/api/v1/admin/roles", json=body, expect_status=400)
        admin_http.post(
            "/api/v1/admin/roles", json={"name": "parent", "permissions": []}, expect_status=409
        )

    def _create_viewer_role(self, admin_http: HttpClient) -> AdminRoleOut:
        role = admin_http.post(
            "/api/v1/admin/roles",
            json={"name": "viewer", "permissions": ["babies:read", "care:read"]},
            expect_status=201,
        ).parse(AdminRoleOut)
        assert role.is_system is False
        assert role.scope == "membership"
        admin_http.post(
            "/api/v1/admin/roles", json={"name": "viewer", "permissions": []}, expect_status=409
        )
        return role

    def _assert_rename_propagates(
        self, admin_http: HttpClient, parent, parent_user: UserOut, role: AdminRoleOut
    ) -> None:
        parent_http = self.http_for(parent)
        admin_http.patch(f"/api/v1/admin/users/{parent_user.id}/role", json={"role": "viewer"})
        renamed = admin_http.patch(
            f"/api/v1/admin/roles/{role.id}",
            json={
                "name": "care-viewer",
                "description": "Care read-only",
                "permissions": ["babies:read", "care:read", "growth:read"],
            },
        ).parse(AdminRoleOut)
        assert renamed.member_count == 1
        me = parent_http.get("/api/v1/auth/me").parse(UserOut)
        assert me.role == "care-viewer"
        assert set(me.permissions) == {"babies:read", "care:read", "growth:read"}

    def _assert_delete_blocked_until_unused(
        self, admin_http: HttpClient, parent_user: UserOut, role: AdminRoleOut
    ) -> None:
        admin_http.delete(f"/api/v1/admin/roles/{role.id}", expect_status=409)
        admin_http.patch(f"/api/v1/admin/users/{parent_user.id}/role", json={"role": "parent"})
        pending = InviteCreator().create(admin_http, role="care-viewer")
        admin_http.delete(f"/api/v1/admin/roles/{role.id}", expect_status=409)
        admin_http.delete(f"/api/v1/admin/invites/{pending.id}", expect_status=204)
        admin_http.delete(f"/api/v1/admin/roles/{role.id}", expect_status=204)
        assert "care-viewer" not in {
            r.name for r in admin_http.get("/api/v1/admin/roles").parse_list(AdminRoleOut)
        }

    def _seed_family_content(self, member) -> int:
        member_http = self.http_for(member)
        baby = member_http.post(
            "/api/v1/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).parse(BabyOut)
        bid = baby.id
        self.upload_baby_avatar(bid, client=member, method="POST")
        member_http.post(f"/api/v1/babies/{bid}/events", json={"kind": "pee"})
        member_http.post(f"/api/v1/babies/{bid}/measurements", json={"weight_kg": 4.2})
        milestone = member_http.post(
            f"/api/v1/babies/{bid}/milestones", json={"title": "Demo milestone"}
        ).parse(MilestoneOut)
        self.upload_milestone_media(bid, milestone.id, filename="demo.png", client=member)
        member_http.post(
            "/api/v1/tracks/upload",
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
        own_baby: BabyOut,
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
            assert db.get(Baby, own_baby.id) is not None
            assert db.get(Family, kept_family_id) is not None


def _engine(tmp_path, monkeypatch) -> sa.Engine:
    db_path = tmp_path / "legacy.db"
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{db_path}")
    monkeypatch.setenv("MEDIA_LOCAL_ROOT", str(tmp_path / "media"))
    from tummytime.config import get_settings
    from tummytime.db.session import database

    get_settings.cache_clear()
    database.rebind()
    return sa.create_engine(f"sqlite:///{db_path}")


def _seed_legacy(conn: sa.Connection) -> None:
    conn.exec_driver_sql(
        "INSERT INTO users (id, email, display_name, password_hash, preferences_json) VALUES "
        "(1, 'owner@example.com', 'Demo Owner', 'x', '{}'), "
        "(2, 'partner@example.com', 'Demo Partner', 'x', '{}'), "
        "(3, 'other@example.com', 'Other Owner', 'x', '{}')"
    )
    conn.exec_driver_sql(
        "INSERT INTO families (id, name) VALUES (1, 'Demo Family'), (2, 'Other Family')"
    )
    conn.exec_driver_sql(
        "INSERT INTO family_memberships (family_id, user_id, role) VALUES "
        "(1, 1, 'admin'), (1, 2, 'parent'), (2, 3, 'owner')"
    )
    conn.exec_driver_sql(
        "INSERT INTO permissions (id, code, description) VALUES "
        "(1, 'care:read', ''), (2, 'users:admin', ''), (3, 'family:invite', '')"
    )
    conn.exec_driver_sql(
        "INSERT INTO roles (id, name, description, is_system) VALUES "
        "(1, 'admin', '', 1), (2, 'parent', '', 1)"
    )
    conn.exec_driver_sql(
        "INSERT INTO role_permissions (role_id, permission_id) VALUES "
        "(1, 1), (1, 2), (1, 3), (2, 1), (2, 3)"
    )
    conn.exec_driver_sql(
        "INSERT INTO api_tokens (id, user_id, name, token_hash, role_id) VALUES "
        "(1, 1, 'agent', 'hash-a', 1), (2, 2, 'agent', 'hash-b', 2)"
    )
    conn.exec_driver_sql(
        "INSERT INTO family_invites (family_id, token_hash, created_by_user_id, expires_at) "
        "VALUES (1, 'invite-hash', 1, '2099-01-01 00:00:00')"
    )


class TestAdminMigrationApi:
    def test_upgrade_promotes_earliest_user_and_drops_family_admin(
        self, tmp_path, monkeypatch
    ) -> None:
        engine = _engine(tmp_path, monkeypatch)
        cfg = Config("alembic.ini")
        command.upgrade(cfg, "0008")
        with engine.begin() as conn:
            _seed_legacy(conn)

        command.upgrade(cfg, "head")

        with engine.connect() as conn:
            cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(users)").fetchall()}
            assert "is_app_admin" not in cols
            admins = (
                conn.exec_driver_sql(
                    "SELECT ur.user_id FROM user_roles ur "
                    "JOIN roles r ON r.id = ur.role_id "
                    "WHERE r.name = 'app_admin' ORDER BY ur.user_id"
                )
                .scalars()
                .all()
            )
            assert admins == [1]
            assert (
                conn.exec_driver_sql(
                    "SELECT COUNT(*) FROM users WHERE disabled_at IS NOT NULL OR session_epoch != 0"
                ).scalar()
                == 0
            )
            roles = (
                conn.exec_driver_sql("SELECT DISTINCT role FROM family_memberships").scalars().all()
            )
            assert roles == ["parent"]
            assert conn.exec_driver_sql("SELECT name FROM roles ORDER BY name").scalars().all() == [
                "app_admin",
                "parent",
            ]
            assert set(conn.exec_driver_sql("SELECT code FROM permissions").scalars().all()) == {
                "app:admin",
                "care:read",
            }
            assert conn.exec_driver_sql("SELECT COUNT(*) FROM role_permissions").scalar() == 2
            tokens = dict(conn.exec_driver_sql("SELECT id, role_id FROM api_tokens").all())
            assert tokens == {1: None, 2: 2}
            assert conn.exec_driver_sql("SELECT role FROM family_invites").scalars().all() == [
                "parent"
            ]

        command.downgrade(cfg, "0008")
        with engine.connect() as conn:
            assert (
                conn.exec_driver_sql(
                    "SELECT role FROM family_memberships WHERE user_id = 1"
                ).scalar()
                == "admin"
            )
