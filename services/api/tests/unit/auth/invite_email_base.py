"""Shared arrange helpers for emailed invite and waitlist tests."""

from __future__ import annotations

from tests.unit.admin.base import AdminTestCase
from tummytime.db.models import OtpChallenge, User
from tummytime.schemas import BetaAccessApprovedOut, BetaAccessRequestOut, UserOut


class InviteEmailCase(AdminTestCase):
    def request_access(
        self, name: str, email: str, locale: str = "en", *, field: str = "family_name"
    ) -> int:
        self.anon_http().post(
            "/api/v1/auth/beta-requests",
            json={field: name, "email": email, "locale": locale},
        )
        rows = self.admin_http.get("/api/v1/admin/beta-requests").parse_list(BetaAccessRequestOut)
        return next(row.id for row in rows if row.email == email)

    def approve(self, request_id: int, **body: str) -> BetaAccessApprovedOut:
        return self.admin_http.post(
            f"/api/v1/admin/beta-requests/{request_id}/approve", json=body
        ).parse(BetaAccessApprovedOut)

    def accept(self, token: str, email: str) -> UserOut:
        return self.accept_invite(token=token, email=email, display_name="Robin Example")[1]

    def otp_count(self, email: str) -> int:
        with self.db_session() as db:
            user = db.query(User).filter(User.email == email).one()
            return db.query(OtpChallenge).filter(OtpChallenge.user_id == user.id).count()
