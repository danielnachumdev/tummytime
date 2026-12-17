from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.main import create_app
from tummytime.schemas import HealthOut


def test_health() -> None:
    http = HttpClient(TestClient(create_app()))
    body = http.get("/api/health").parse(HealthOut)
    assert body.status == "ok"
    assert body.version
