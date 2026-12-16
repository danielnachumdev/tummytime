"""Session cookie login for TestClient."""

from fastapi.testclient import TestClient


class SessionLogin:
    """POST /api/auth/login and assert success."""

    def login(self, client: TestClient, *, email: str, password: str) -> None:
        res = client.post(
            "/api/auth/login",
            json={"email": email, "password": password},
        )
        assert res.status_code == 200, res.text
