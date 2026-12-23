"""Parent co-parent invites — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from tests.unit.admin.base import AdminTestCase
from tummytime.db.models import FamilyInvite
from tummytime.schemas import (
    AdminInviteCreatedOut,
    FamilyInviteCreatedOut,
    FamilyInviteOut,
    UserOut,
)


class TestFamilyInviteDb(AdminTestCase):
    def test_parent_invite_persists_on_own_family(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            created = self.parent_http.post(
                "/api/v1/family/invites",
                json={"email": "coparent@example.com"},
                expect_status=201,
            ).parse(FamilyInviteCreatedOut)
            row = self.assert_row_exists(FamilyInvite, id=created.id)
            self.assert_columns(
                row,
                family_id=self.parent_user.family_id,
                email="coparent@example.com",
                role="parent",
            )


class TestFamilyInviteAuthn(AdminTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/family/invites")


class TestFamilyInviteAuthz(AdminTestCase):
    def test_bearer_token_cannot_invite(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            minted = self.mint_named_token(name="parent-agent")
            bearer = self.bearer_http(minted.token)
            self.assert_forbidden(bearer, "GET", "/api/v1/family/invites")
            self.assert_forbidden(
                bearer, "POST", "/api/v1/family/invites", json={"email": "x@example.com"}
            )

    def test_parent_cannot_revoke_another_family_invite(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            other = self.create_admin_family("Other Household")
            invite = self.admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": other.id, "role": "parent"},
                expect_status=201,
            ).parse(AdminInviteCreatedOut)
            self.assert_not_found(
                self.parent_http, "DELETE", f"/api/v1/family/invites/{invite.id}"
            )


class TestFamilyInviteApi(AdminTestCase):
    def test_coparent_accepts_parent_invite(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            created = self.parent_http.post(
                "/api/v1/family/invites",
                json={"email": "coparent@example.com"},
                expect_status=201,
            ).parse(FamilyInviteCreatedOut)
            listed = self.parent_http.get("/api/v1/family/invites").parse_list(FamilyInviteOut)
            assert any(row.id == created.id and row.status == "pending" for row in listed)
            other = self.create_admin_family("Other Household")
            self.admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": other.id, "role": "parent", "email": "other@example.com"},
                expect_status=201,
            )
            listed_again = self.parent_http.get("/api/v1/family/invites").parse_list(FamilyInviteOut)
            assert all(row.email != "other@example.com" for row in listed_again)
            self.logout()
            joined = self.http.post(
                "/api/v1/auth/accept-invite",
                json={
                    "token": created.token,
                    "email": "coparent@example.com",
                    "display_name": "Co Parent",
                    "accept_terms": True,
                    "password": "password1234",
                },
            ).parse(UserOut)
            assert joined.family_id == self.parent_user.family_id
            assert joined.role == "parent"
