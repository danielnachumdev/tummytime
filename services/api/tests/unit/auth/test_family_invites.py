from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from tests.unit.auth.base import AuthTestCase
from tummytime.models import FamilyInvite
from tummytime.schemas import ErrorBody, InvitePreviewOut, UserOut
from tummytime.security import api_token_hasher

INVITEE_PASSWORD = "password1234"


class TestFamilyInvites(AuthTestCase):
    def test_create_invite_with_and_without_email(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            open_body = self.create_invite()
            assert open_body.token
            assert open_body.email is None
            assert open_body.accept_path.startswith("/invite/")
            bound_body = self.create_invite(email="partner@example.com")
            assert bound_body.email == "partner@example.com"
            assert bound_body.token != open_body.token
            db = self.open_db()
            try:
                rows = list(db.scalars(select(FamilyInvite)))
                assert len(rows) == 2
                hashes = {row.token_hash for row in rows}
                assert api_token_hasher.hash(open_body.token) in hashes
                assert api_token_hasher.hash(bound_body.token) in hashes
                assert all(row.token_hash != open_body.token for row in rows)
            finally:
                db.close()

    def test_preview_prefills_and_accept_enforces_bound_email(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            invite = self.create_invite(email="partner@example.com")
            token = invite.token
            body = self.http.get(f"/api/auth/invites/{token}").parse(InvitePreviewOut)
            assert body.valid is True
            assert body.email_bound is True
            assert body.email == "partner@example.com"
            assert body.family_name == "Example Family"
            self.logout()
            mismatch = self.http.post(
                "/api/auth/accept-invite",
                json={
                    "token": token,
                    "email": "wrong@example.com",
                    "display_name": "Wrong",
                    "password": INVITEE_PASSWORD,
                },
                expect_status=400,
            )
            assert "match" in str(mismatch.parse(ErrorBody).detail).lower()
            accepted = self.http.post(
                "/api/auth/accept-invite",
                json={
                    "token": token,
                    "email": "partner@example.com",
                    "display_name": "Partner",
                    "password": INVITEE_PASSWORD,
                },
            ).parse(UserOut)
            assert accepted.email == "partner@example.com"
            assert accepted.family_name == "Example Family"
            assert accepted.role == "parent"
            self.http.post(
                "/api/auth/accept-invite",
                json={
                    "token": token,
                    "email": "partner@example.com",
                    "display_name": "Again",
                    "password": INVITEE_PASSWORD,
                },
                expect_status=410,
            )

    def test_open_invite_allows_any_email(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            invite = self.create_invite()
            token = invite.token
            preview = self.http.get(f"/api/auth/invites/{token}").parse(InvitePreviewOut)
            assert preview.email_bound is False
            assert preview.email is None
            self.logout()
            self.http.post(
                "/api/auth/accept-invite",
                json={
                    "token": token,
                    "email": "anyone@example.com",
                    "display_name": "Anyone",
                    "password": INVITEE_PASSWORD,
                },
            )

    def test_invalid_and_expired_invite(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            self.http.get("/api/auth/invites/not-a-real-token-value", expect_status=404)
            created = self.create_invite()
            token = created.token
            db = self.open_db()
            try:
                row = db.scalar(
                    select(FamilyInvite).where(
                        FamilyInvite.token_hash == api_token_hasher.hash(token)
                    )
                )
                assert row is not None
                row.expires_at = datetime.now(UTC) - timedelta(hours=1)
                db.commit()
            finally:
                db.close()
            self.http.get(f"/api/auth/invites/{token}", expect_status=410)
            self.logout()
            self.http.post(
                "/api/auth/accept-invite",
                json={
                    "token": token,
                    "email": "late@example.com",
                    "display_name": "Late",
                    "password": INVITEE_PASSWORD,
                },
                expect_status=410,
            )
