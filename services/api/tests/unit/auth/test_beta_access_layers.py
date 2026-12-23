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
                "family_name": "  The Demo family  ",
                "email": "requester@example.com",
                "locale": "en",
                "note": "Two parents, one baby",
            },
        ).parse(BetaAccessRequestReceivedOut)
        row = self.assert_row_exists(BetaAccessRequest, email="requester@example.com")
        self.assert_columns(
            row,
            status="pending",
            family_name="The Demo family",
            display_name=None,
            locale="en",
            note="Two parents, one baby",
        )

    def test_legacy_display_name_request_still_persists(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(email="admin@example.com", display_name="Admin")
        self.http.post(
            "/api/v1/auth/beta-requests",
            json={"display_name": "Alex Parent", "email": "alex@example.com"},
        ).parse(BetaAccessRequestReceivedOut)
        row = self.assert_row_exists(BetaAccessRequest, email="alex@example.com")
        self.assert_columns(row, family_name=None, display_name="Alex Parent")

    def test_approve_uses_the_requested_family_name(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"family_name": "The Demo family", "email": "requester@example.com"},
            )
            request_id = (
                self.admin_http.get("/api/v1/admin/beta-requests")
                .parse_list(BetaAccessRequestOut)[0]
                .id
            )
            approved = self.admin_http.post(
                f"/api/v1/admin/beta-requests/{request_id}/approve", json={}
            ).parse(BetaAccessApprovedOut)
            family = self.assert_row_exists(Family, id=approved.invite.family_id)
            self.assert_columns(family, name="The Demo family")

    def test_approve_legacy_request_defaults_the_family_name(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"display_name": "Alex Parent", "email": "alex@example.com"},
            )
            request_id = (
                self.admin_http.get("/api/v1/admin/beta-requests")
                .parse_list(BetaAccessRequestOut)[0]
                .id
            )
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
    def test_admin_list_shows_family_name_email_and_note(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={
                    "family_name": "The Demo family",
                    "email": "Requester@Example.com",
                    "locale": "he",
                    "note": "  Twins due in spring  ",
                },
            )
            [row] = self.admin_http.get("/api/v1/admin/beta-requests").parse_list(
                BetaAccessRequestOut
            )
            assert row.family_name == "The Demo family"
            assert row.display_name is None
            assert row.email == "requester@example.com"
            assert row.note == "Twins due in spring"
            assert row.locale == "he"

    def test_request_requires_a_family_name(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            for body in (
                {"email": "requester@example.com"},
                {"family_name": "   ", "email": "requester@example.com"},
                {"family_name": "x" * 201, "email": "requester@example.com"},
            ):
                self.anon_http().post("/api/v1/auth/beta-requests", json=body, expect_status=422)
            self.assert_row_count(BetaAccessRequest, 0)

    def test_duplicate_pending_is_idempotent_and_existing_email_conflicts(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            payload = {"family_name": "The Parent family", "email": "alex@example.com"}
            self.anon_http().post("/api/v1/auth/beta-requests", json=payload).parse(
                BetaAccessRequestReceivedOut
            )
            self.anon_http().post("/api/v1/auth/beta-requests", json=payload).parse(
                BetaAccessRequestReceivedOut
            )
            conflict = self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"family_name": "The Admin family", "email": self.admin_email},
                expect_status=409,
            )
            assert "already has an account" in str(conflict.parse(ErrorBody).detail).lower()

    def test_approved_invite_joins_the_new_family(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post(
                "/api/v1/auth/beta-requests",
                json={"display_name": "Alex Parent", "email": "alex@example.com"},
            )
            request_id = (
                self.admin_http.get("/api/v1/admin/beta-requests")
                .parse_list(BetaAccessRequestOut)[0]
                .id
            )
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
                    "accept_terms": True,
                    "password": "password1234",
                },
            ).parse(UserOut)
            assert joined.family_name == "Alex Household"
            assert joined.is_app_admin is False
            assert "family:invite" in joined.permissions
