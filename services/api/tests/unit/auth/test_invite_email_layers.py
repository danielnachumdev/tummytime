"""Emailed invites, OTP skip, and resend — Db / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.auth.invite_email_base import InviteEmailCase
from tests.unit.base.recording_mailbox import RecordingMailbox
from tummytime.db.models import Family, FamilyInvite
from tummytime.schemas import AdminInviteCreatedOut, FamilyInviteCreatedOut

_ORIGIN = "http://127.0.0.1:8088"


class TestInviteEmailDb(InviteEmailCase):
    def test_approve_names_the_family_from_the_request(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(self.request_access("  The Demo family ", "demo@example.com"))
            assert approved.invite.family_name == "The Demo family"
            family = self.assert_row_exists(Family, id=approved.invite.family_id)
            self.assert_columns(family, name="The Demo family")
            message = mailbox.last_to("demo@example.com")
            assert message.text.splitlines()[2] == "Hi there,"
            assert "The Demo family" in message.html

    def test_approve_greets_a_hebrew_family_request_neutrally(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(self.request_access("משפחת דוגמה", "noa@example.com", "he"))
            assert approved.invite.family_name == "משפחת דוגמה"
            message = mailbox.last_to("noa@example.com")
            assert "שלום," in message.text
            assert "משפחת דוגמה" in message.html

    def test_approve_emails_a_hebrew_invite_with_a_localized_family_name(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            request_id = self.request_access(
                "נועה דוגמה", "noa@example.com", "he", field="display_name"
            )
            approved = self.approve(request_id)
            assert approved.invite.email_status == "sent"
            assert approved.invite.emailed_at is not None
            family = approved.invite.family_name
            assert family == "המשפחה של נועה דוגמה"
            message = mailbox.last_to("noa@example.com")
            assert message.subject == "מרחב המשפחה שלכם ב-Tummytime מוכן"
            assert f"{_ORIGIN}/invite/{approved.invite.token}" in message.html
            assert f"{_ORIGIN}/invite/{approved.invite.token}" in message.text
            assert '<html lang="he" dir="rtl">' in message.html
            assert "היי נועה דוגמה," in message.text
            assert family in message.html
            invite = self.assert_row_exists(FamilyInvite, id=approved.invite.id)
            assert invite.emailed_at is not None

    def test_approve_defaults_an_english_family_name(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(
                self.request_access("Alex Parent", "alex@example.com", field="display_name")
            )
            assert approved.invite.family_name == "Alex Parent's family"
            message = mailbox.last_to("alex@example.com")
            assert message.subject == "Your Tummytime family space is ready"
            assert "Set up your account" in message.html

    def test_send_failure_still_approves_and_leaves_invite_unemailed(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            mailbox.failing = True
            approved = self.approve(self.request_access("Alex Parent", "alex@example.com"))
            assert approved.invite.email_status == "failed"
            assert approved.request.status == "approved"
            invite = self.assert_row_exists(FamilyInvite, id=approved.invite.id)
            assert invite.emailed_at is None

    def test_admin_and_parent_invites_send_email(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            created = self.create_invite(self.admin_http, email="sam@example.com")
            assert created.email_status == "sent"
            message = mailbox.last_to("sam@example.com")
            assert "Admin One" in message.text
            assert "Demo Family" in message.text
            new_family = self.admin_http.post(
                "/api/v1/admin/invites/new-family",
                json={"family_name": "Rivera Household", "email": "rivera@example.com"},
                expect_status=201,
            ).parse(AdminInviteCreatedOut)
            assert new_family.email_status == "sent"
            assert "Rivera Household" in mailbox.last_to("rivera@example.com").text
            parent = self.parent_http.post(
                "/api/v1/family/invites",
                json={"email": "coparent@example.com"},
                expect_status=201,
            ).parse(FamilyInviteCreatedOut)
            assert parent.email_status == "sent"
            assert parent.emailed_at is not None
            assert "Demo Parent" in mailbox.last_to("coparent@example.com").text
            self.assert_columns(
                self.assert_row_exists(FamilyInvite, id=parent.id),
                email="coparent@example.com",
            )


class TestInviteEmailApi(InviteEmailCase):
    def test_email_not_configured_keeps_the_copy_link_flow(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            approved = self.approve(self.request_access("Alex Parent", "alex@example.com"))
            assert approved.invite.email_status == "not_configured"
            assert approved.invite.accept_path == f"/invite/{approved.invite.token}"
            open_link = self.create_invite(self.admin_http)
            assert open_link.email_status == "no_email"

    def test_open_invite_sends_nothing(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            created = self.create_invite(self.admin_http)
            assert created.email_status == "no_email"
            assert mailbox.sent == []

    def test_accepting_an_emailed_bound_invite_skips_the_code(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(self.request_access("Alex Parent", "alex@example.com"))
            joined = self.accept(approved.invite.token, "alex@example.com")
            assert joined.registration_status == "completed"
            assert self.otp_count("alex@example.com") == 0
            assert len(mailbox.to("alex@example.com")) == 1

    def test_bound_but_unemailed_invite_still_needs_the_code(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            mailbox.failing = True
            approved = self.approve(self.request_access("Alex Parent", "alex@example.com"))
            mailbox.failing = False
            joined = self.accept(approved.invite.token, "alex@example.com")
            assert joined.registration_status == "pending"
            assert self.otp_count("alex@example.com") == 1
            assert mailbox.last_to("alex@example.com").subject == "אימות כתובת האימייל שלכם ב-Tummytime"

    def test_resend_rotates_the_link_and_emails_again(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            approved = self.approve(self.request_access("Alex Parent", "alex@example.com"))
            resent = self.admin_http.post(
                f"/api/v1/admin/invites/{approved.invite.id}/resend"
            ).parse(AdminInviteCreatedOut)
            assert resent.email_status == "sent"
            assert resent.token != approved.invite.token
            assert len(mailbox.to("alex@example.com")) == 2
            latest = mailbox.last_to("alex@example.com")
            assert latest.subject == "Your Tummytime family space is ready"
            assert resent.token in latest.html
            self.anon_http().get(f"/api/v1/auth/invites/{approved.invite.token}", expect_status=404)
            self.anon_http().get(f"/api/v1/auth/invites/{resent.token}")

    def test_failed_resend_clears_emailed_and_returns_the_new_link(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            created = self.create_invite(self.admin_http, email="sam@example.com")
            mailbox.failing = True
            resent = self.admin_http.post(f"/api/v1/admin/invites/{created.id}/resend").parse(
                AdminInviteCreatedOut
            )
            assert resent.email_status == "failed"
            assert resent.emailed_at is None
            assert self.assert_row_exists(FamilyInvite, id=created.id).emailed_at is None

    def test_resend_rejects_unusable_invites(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            open_link = self.create_invite(self.admin_http)
            bound = self.create_invite(self.admin_http, email="sam@example.com")
            self.admin_http.post(f"/api/v1/admin/invites/{bound.id}/resend", expect_status=409)
            RecordingMailbox().install(monkeypatch)
            self.admin_http.post(f"/api/v1/admin/invites/{open_link.id}/resend", expect_status=400)
            self.admin_http.post("/api/v1/admin/invites/9999/resend", expect_status=404)
            with self.db_session() as db:
                row = db.get(FamilyInvite, bound.id)
                row.expires_at = datetime.now(UTC) - timedelta(days=1)
                db.commit()
            self.admin_http.post(f"/api/v1/admin/invites/{bound.id}/resend", expect_status=410)
            accepted = self.create_invite(self.admin_http, email="kim@example.com")
            self.accept(accepted.token, "kim@example.com")
            self.admin_http.post(f"/api/v1/admin/invites/{accepted.id}/resend", expect_status=409)


class TestInviteResendAuthz(InviteEmailCase):
    def test_parent_resends_only_own_family_invites(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            mailbox = RecordingMailbox().install(monkeypatch)
            own = self.parent_http.post(
                "/api/v1/family/invites",
                json={"email": "coparent@example.com"},
                expect_status=201,
            ).parse(FamilyInviteCreatedOut)
            resent = self.parent_http.post(f"/api/v1/family/invites/{own.id}/resend").parse(
                FamilyInviteCreatedOut
            )
            assert resent.email_status == "sent"
            assert len(mailbox.to("coparent@example.com")) == 2
            other = self.create_admin_family("Other Household")
            foreign = self.admin_http.post(
                "/api/v1/admin/invites",
                json={"family_id": other.id, "role": "parent", "email": "other@example.com"},
                expect_status=201,
            ).parse(AdminInviteCreatedOut)
            self.assert_not_found(
                self.parent_http, "POST", f"/api/v1/family/invites/{foreign.id}/resend"
            )
            self.assert_forbidden(
                self.parent_http, "POST", f"/api/v1/admin/invites/{own.id}/resend"
            )

    def test_api_tokens_cannot_resend(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            created = self.create_invite(self.admin_http, email="sam@example.com")
            bearer = self.bearer_http(self.mint_named_token(name="admin-agent").token)
            self.assert_forbidden(bearer, "POST", f"/api/v1/admin/invites/{created.id}/resend")
            self.assert_forbidden(bearer, "POST", f"/api/v1/family/invites/{created.id}/resend")
