"""Public registration — Authn / Api layers."""

from __future__ import annotations

from tests.unit.auth.base import AuthTestCase
from tummytime.schemas import ErrorBody, RegistrationOpenOut, UserOut


class TestRegistrationAuthn(AuthTestCase):
    def test_registration_open_is_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/auth/registration-open")


class TestRegistrationApi(AuthTestCase):
    def test_registration_open_then_closed_and_invite_still_works(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        assert (
            self.http.get("/api/v1/auth/registration-open").parse(RegistrationOpenOut).open is True
        )
        first = self.register_parent(
            email="admin@example.com",
            display_name="Admin",
        )
        assert first.role == "parent"
        assert first.is_app_admin is True
        assert (
            self.http.get("/api/v1/auth/registration-open").parse(RegistrationOpenOut).open is False
        )
        blocked = self.http.post(
            "/api/v1/auth/register",
            json={
                "email": "intruder@example.com",
                "password": "password1234",
                "display_name": "Intruder",
                "family_name": "Another Family",
                "accept_terms": True,
            },
            expect_status=403,
        )
        assert "invite" in str(blocked.parse(ErrorBody).detail).lower()
        invite = self.create_invite()
        token = invite.token
        self.logout()
        accepted = self.http.post(
            "/api/v1/auth/accept-invite",
            json={
                "token": token,
                "email": "partner@example.com",
                "display_name": "Partner",
                "accept_terms": True,
                "password": "password1234",
            },
        ).parse(UserOut)
        assert accepted.role == "parent"
        assert accepted.family_name == "Example Family"
        assert (
            self.http.get("/api/v1/auth/registration-open").parse(RegistrationOpenOut).open is False
        )
        self.http.post(
            "/api/v1/auth/register",
            json={
                "email": "third@example.com",
                "password": "password1234",
                "display_name": "Third",
                "family_name": "Nope",
                "accept_terms": True,
            },
            expect_status=403,
        )
