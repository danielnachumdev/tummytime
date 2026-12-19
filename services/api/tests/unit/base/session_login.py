"""Session cookie login for API tests."""

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient


class SessionLogin:
    """POST /api/v1/auth/login and assert success."""

    def login(
        self,
        client: TestClient | HttpClient,
        *,
        email: str,
        password: str,
    ) -> None:
        http = client if isinstance(client, HttpClient) else HttpClient(client)
        http.post(
            "/api/v1/auth/login",
            json={
                "strategy": "password",
                "credentials": {"email": email, "password": password},
            },
        )
