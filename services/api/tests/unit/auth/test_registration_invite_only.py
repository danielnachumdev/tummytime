"""Public registration is open only on an empty install; then invite-only."""

from tests.unit.base import ApiTestCase, InviteCreator


class TestRegistrationInviteOnly(ApiTestCase):
    def test_registration_open_then_closed_and_invite_still_works(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_client(tmp_path, monkeypatch)
        assert self.http.get("/api/auth/registration-open").json() == {"open": True}
        first = self.http.post(
            "/api/auth/register",
            json={
                "email": "admin@example.com",
                "password": "password1234",
                "display_name": "Admin",
                "family_name": "Example Family",
            },
        )
        assert first.json()["role"] == "parent"
        assert first.json()["is_app_admin"] is True
        assert self.http.get("/api/auth/registration-open").json() == {"open": False}
        blocked = self.http.post(
            "/api/auth/register",
            json={
                "email": "intruder@example.com",
                "password": "password1234",
                "display_name": "Intruder",
                "family_name": "Another Family",
            },
            expect_status=403,
        )
        assert "invite" in blocked.json()["detail"].lower()
        invite = InviteCreator().create(self.http)
        token = invite["token"]
        self.client.post("/api/auth/logout")
        self.client.cookies.clear()
        accepted = self.http.post(
            "/api/auth/accept-invite",
            json={
                "token": token,
                "email": "partner@example.com",
                "display_name": "Partner",
                "password": "password1234",
            },
        )
        assert accepted.json()["role"] == "parent"
        assert accepted.json()["family_name"] == "Example Family"
        assert self.http.get("/api/auth/registration-open").json() == {"open": False}
        self.http.post(
            "/api/auth/register",
            json={
                "email": "third@example.com",
                "password": "password1234",
                "display_name": "Third",
                "family_name": "Nope",
            },
            expect_status=403,
        )
