"""Closed-beta access requests — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from tests.unit.admin.base import AdminTestCase
from tests.unit.auth.base import AuthTestCase
from tummytime.db.models import BetaAccessRequest, Family, FamilyInvite
from tummytime.schemas import (
    BetaAccessApprovedOut,
    BetaAccessRequestOut,
    BetaAccessRequestReceivedOut,
    ErrorBody,
    UserOut,
)


class TestBetaAccessDb(AdminTestCase):
    def test_submit_persists_pending_request(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(email="admin@example.com", display_name="Admin")
        self.http.post(
            "/api/v1/auth/beta-requests",
            json={
                "display_name": "Alex Parent",
                "email": "alex@example.com",
                "locale": "en",
                "note": "Two parents, one baby",
            },
        ).parse(BetaAccessRequestReceivedOut)
        row = self.assert_row_exists(BetaAccessRequest, email="alex@example.com")
        self.assert_columns(row, status="pending", display_name="Alex Parent", locale="en")

    def test_approve_creates_family_and_bound_invite(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"display_name": "Alex Parent", "email": "alex@example.com"},
            )
            request_id = self.admin_http.get("/api/v1/admin/beta-requests").parse_list(
                BetaAccessRequestOut
            )[0].id
            approved = self.admin_http.post(
                f"/api/v1/admin/beta-requests/{request_id}/approve",
                json={},
            ).parse(BetaAccessApprovedOut)
            family = self.assert_row_exists(Family, id=approved.invite.family_id)
            self.assert_columns(family, name="Alex Parent's family")
            invite = self.assert_row_exists(FamilyInvite, id=approved.invite.id)
            self.assert_columns(invite, email="alex@example.com", role="parent")
            row = self.assert_row_exists(BetaAccessRequest, id=request_id)
            self.assert_columns(row, status="approved", family_id=family.id, invite_id=invite.id)


class TestBetaAccessAuthn(AuthTestCase):
    def test_submit_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public(
            "POST",
            "/api/v1/auth/beta-requests",
            json={"display_name": "Alex Parent", "email": "alex@example.com"},
        )


class TestBetaAccessAuthz(AdminTestCase):
    def test_parent_cannot_list_or_review_requests(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.assert_forbidden(self.parent_http, "GET", "/api/v1/admin/beta-requests")
            self.assert_forbidden(
                self.parent_http, "POST", "/api/v1/admin/beta-requests/1/approve", json={}
            )


class TestBetaAccessApi(AdminTestCase):
    def test_duplicate_pending_is_idempotent_and_existing_email_conflicts(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            payload = {"display_name": "Alex Parent", "email": "alex@example.com"}
            self.anon_http().post("/api/v1/auth/beta-requests", json=payload).parse(
                BetaAccessRequestReceivedOut
            )
            self.anon_http().post("/api/v1/auth/beta-requests", json=payload).parse(
                BetaAccessRequestReceivedOut
            )
            conflict = self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"display_name": "Admin", "email": self.admin_email},
                expect_status=409,
            )
            assert "already has an account" in str(conflict.parse(ErrorBody).detail).lower()

    def test_approved_invite_joins_the_new_family(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"display_name": "Alex Parent", "email": "alex@example.com"},
            )
            request_id = self.admin_http.get("/api/v1/admin/beta-requests").parse_list(
                BetaAccessRequestOut
            )[0].id
            approved = self.admin_http.post(
                f"/api/v1/admin/beta-requests/{request_id}/approve",
                json={"family_name": "Alex Household"},
            ).parse(BetaAccessApprovedOut)
            self.logout()
            joined = self.http.post(
                "/api/v1/auth/accept-invite",
                json={
                    "token": approved.invite.token,
                    "email": "alex@example.com",
                    "display_name": "Alex Parent",
                    "password": "password1234",
                },
            ).parse(UserOut)
            assert joined.family_name == "Alex Household"
            assert joined.is_app_admin is False
            assert "family:invite" in joined.permissions
