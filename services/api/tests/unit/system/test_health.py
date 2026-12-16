from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.main import create_app


def test_health() -> None:
    http = HttpClient(TestClient(create_app()))
    body = http.get("/api/health").json()
    assert body["status"] == "ok"
    assert "version" in body
