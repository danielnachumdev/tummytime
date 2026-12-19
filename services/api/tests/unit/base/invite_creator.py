"""App-admin family invite creation for tests."""

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.schemas import AdminInviteCreate, AdminInviteCreatedOut, UserOut


class InviteCreator:
    """POST /api/v1/admin/invites as the signed-in app admin."""

    def create(
        self,
        client: TestClient | HttpClient,
        *,
        email: str | None = None,
        role: str = "parent",
        family_id: int | None = None,
    ) -> AdminInviteCreatedOut:
        http = client if isinstance(client, HttpClient) else HttpClient(client)
        if family_id is None:
            family_id = http.get("/api/v1/auth/me").parse(UserOut).family_id
            if family_id is None:
                raise AssertionError("signed-in user has no family_id for invite create")
        return http.post(
            "/api/v1/admin/invites",
            json=AdminInviteCreate(family_id=family_id, role=role, email=email),
            expect_status=201,
        ).parse(AdminInviteCreatedOut)
