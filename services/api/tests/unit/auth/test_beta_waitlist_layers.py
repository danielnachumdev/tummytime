"""Beta rejection email and one-click waitlist — Db / Authn / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.auth.invite_email_base import InviteEmailCase
from tests.unit.base.recording_mailbox import RecordingMailbox
from tummytime.auth.security import api_token_hasher
from tummytime.db.models import BetaAccessRequest
from tummytime.schemas import BetaAccessRejectedOut, BetaWaitlistOut

_ORIGIN = "http://127.0.0.1:8088"


class WaitlistCase(InviteEmailCase):
    def reject(self, request_id: int) -> BetaAccessRejectedOut:
        return self.admin_http.post(f"/api/v1/admin/beta-requests/{request_id}/reject").parse(
            BetaAccessRejectedOut
        )

    @staticmethod
    def token_of(rejected: BetaAccessRejectedOut) -> str:
        return rejected.waitlist_path.removeprefix("/waitlist/")


class TestBetaWaitlistDb(WaitlistCase):
    def test_reject_emails_a_waitlist_link_and_stores_only_its_hash(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            request_id = self.request_access("נועה דוגמה", "noa@example.com", "he")
            rejected = self.reject(request_id)
            token = self.token_of(rejected)
            assert rejected.email_status == "sent"
            assert rejected.request.status == "rejected"
            message = mailbox.last_to("noa@example.com")
            assert message.subject == "תודה על ההתעניינות ב-Tummytime"
            assert "עדכנו אותי כשיתפנו מקומות" in message.html
            assert message.text.splitlines()[2] == "שלום,"
            assert f"{_ORIGIN}/waitlist/{token}" in message.html
            assert '<html lang="he" dir="rtl">' in message.html
            row = self.assert_row_exists(BetaAccessRequest, id=request_id)
            assert row.waitlist_token_hash == api_token_hasher.hash(token)
            assert row.waitlist_token_hash != token

    def test_waitlist_link_flips_status_once(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            request_id = self.request_access("Alex Parent", "alex@example.com")
            token = self.token_of(self.reject(request_id))
            first = self.anon_http().post(f"/api/v1/auth/waitlist/{token}").parse(BetaWaitlistOut)
            assert first.status == "waitlisted"
            row = self.assert_row_exists(BetaAccessRequest, id=request_id)
            self.assert_columns(row, status="waitlisted")
            assert row.waitlisted_at is not None
            again = self.anon_http().post(f"/api/v1/auth/waitlist/{token}").parse(BetaWaitlistOut)
            assert again.status == "waitlisted"
            same = self.assert_row_exists(BetaAccessRequest, id=request_id)
            assert same.waitlisted_at == row.waitlisted_at

    def test_approve_from_waitlist_emails_the_invite(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            request_id = self.request_access("Alex Parent", "alex@example.com")
            token = self.token_of(self.reject(request_id))
            self.anon_http().post(f"/api/v1/auth/waitlist/{token}")
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(request_id)
            assert approved.request.status == "approved"
            assert approved.invite.email_status == "sent"
            assert approved.invite.token in mailbox.last_to("alex@example.com").html
            row = self.assert_row_exists(BetaAccessRequest, id=request_id)
            assert row.waitlist_token_hash is None
            self.anon_http().post(f"/api/v1/auth/waitlist/{token}", expect_status=404)


class TestBetaWaitlistAuthn(WaitlistCase):
    def test_waitlist_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("POST", "/api/v1/auth/waitlist/unknown-token")


class TestBetaWaitlistApi(WaitlistCase):
    def test_reject_with_failed_or_missing_email_still_rejects(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            quiet = self.reject(self.request_access("Alex Parent", "alex@example.com"))
            assert quiet.email_status == "not_configured"
            assert quiet.waitlist_path.startswith("/waitlist/")
            mailbox = RecordingMailbox().install(monkeypatch)
            mailbox.failing = True
            failed = self.reject(self.request_access("Sam Parent", "sam@example.com"))
            assert failed.email_status == "failed"
            assert failed.request.status == "rejected"

    def test_invalid_expired_and_reviewed_links(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            self.anon_http().post("/api/v1/auth/waitlist/not-a-token", expect_status=404)
            request_id = self.request_access("Alex Parent", "alex@example.com")
            token = self.token_of(self.reject(request_id))
            self.admin_http.post(
                f"/api/v1/admin/beta-requests/{request_id}/reject", expect_status=409
            )
            with self.db_session() as db:
                row = db.get(BetaAccessRequest, request_id)
                row.reviewed_at = datetime.now(UTC) - timedelta(days=181)
                db.commit()
            self.anon_http().post(f"/api/v1/auth/waitlist/{token}", expect_status=410)
