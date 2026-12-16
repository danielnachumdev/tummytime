"""App-admin family invite creation for tests."""

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient


class InviteCreator:
    """POST /api/admin/invites as the signed-in app admin."""

    def create(
        self,
        client: TestClient | HttpClient,
        *,
        email: str | None = None,
        role: str = "parent",
        family_id: int | None = None,
    ) -> dict:
        http = client if isinstance(client, HttpClient) else HttpClient(client)
        if family_id is None:
            family_id = http.get("/api/auth/me").json()["family_id"]
        return http.post(
            "/api/admin/invites",
            json={"family_id": family_id, "role": role, "email": email},
            expect_status=201,
        ).json()
