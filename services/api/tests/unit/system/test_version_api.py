from collections.abc import Iterator
from contextlib import contextmanager

from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.api.version_routes import set_version_service_for_tests
from tummytime.main import create_app
from tummytime.version_check import VersionStatus


class _StubService:
    def __init__(self, status: VersionStatus) -> None:
        self._fixed = status

    def status(self) -> VersionStatus:
        return self._fixed


@contextmanager
def _with_stub(status: VersionStatus) -> Iterator[HttpClient]:
    set_version_service_for_tests(_StubService(status))  # type: ignore[arg-type]
    try:
        yield HttpClient(TestClient(create_app()))
    finally:
        set_version_service_for_tests(None)


def test_version_endpoint_returns_status() -> None:
    status = VersionStatus(
        version="0.1.0",
        latest_version="0.2.0",
        update_available=True,
        release_url="https://github.com/demo/tummytime/releases/tag/v0.2.0",
    )
    with _with_stub(status) as http:
        assert http.get("/api/version").json() == {
            "version": "0.1.0",
            "latest_version": "0.2.0",
            "update_available": True,
            "release_url": "https://github.com/demo/tummytime/releases/tag/v0.2.0",
        }


def test_version_endpoint_fails_soft_when_latest_unknown() -> None:
    status = VersionStatus(
        version="0.1.0",
        latest_version=None,
        update_available=False,
        release_url=None,
    )
    with _with_stub(status) as http:
        body = http.get("/api/version").json()
        assert body["version"] == "0.1.0"
        assert body["update_available"] is False
        assert body["latest_version"] is None
