"""Public registration is open only on an empty install; then invite-only."""

from tests.helpers import ApiTestCase, InviteCreator


class TestRegistrationInviteOnly(ApiTestCase):
    def test_registration_open_then_closed_and_invite_still_works(
        self, tmp_path, monkeypatch
    ) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        status = client.get("/api/auth/registration-open")
        assert status.status_code == 200
        assert status.json() == {"open": True}
        first = client.post(
            "/api/auth/register",
            json={
                "email": "admin@example.com",
                "password": "password1234",
                "display_name": "Admin",
                "family_name": "Example Family",
            },
        )
        assert first.status_code == 200, first.text
        assert first.json()["role"] == "parent"
        assert first.json()["is_app_admin"] is True
        status_after = client.get("/api/auth/registration-open")
        assert status_after.status_code == 200
        assert status_after.json() == {"open": False}
        blocked = client.post(
            "/api/auth/register",
            json={
                "email": "intruder@example.com",
                "password": "password1234",
                "display_name": "Intruder",
                "family_name": "Another Family",
            },
        )
        assert blocked.status_code == 403
        assert "invite" in blocked.json()["detail"].lower()
        invite = InviteCreator().create(client)
        token = invite["token"]
        client.post("/api/auth/logout")
        client.cookies.clear()
        accepted = client.post(
            "/api/auth/accept-invite",
            json={
                "token": token,
                "email": "partner@example.com",
                "display_name": "Partner",
                "password": "password1234",
            },
        )
        assert accepted.status_code == 200, accepted.text
        assert accepted.json()["role"] == "parent"
        assert accepted.json()["family_name"] == "Example Family"
        still_closed = client.get("/api/auth/registration-open")
        assert still_closed.json() == {"open": False}
        still_blocked = client.post(
            "/api/auth/register",
            json={
                "email": "third@example.com",
                "password": "password1234",
                "display_name": "Third",
                "family_name": "Nope",
            },
        )
        assert still_blocked.status_code == 403
