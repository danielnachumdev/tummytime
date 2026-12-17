"""Build id resolution + ``X-Tummytime-Build`` on API responses."""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tummytime.build_id import normalize_build_id, read_build_id_file, resolve_build_id
from tummytime.build_middleware import BuildIdMiddleware
from tummytime.config import get_settings
from tummytime.main import create_app
from tummytime.schemas import HealthOut


@pytest.fixture(autouse=True)
def _clear_settings_cache():
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_normalize_rejects_unsafe_or_empty() -> None:
    assert normalize_build_id(None) is None
    assert normalize_build_id("") is None
    assert normalize_build_id("  ") is None
    assert normalize_build_id("a\nb") is None
    assert normalize_build_id("ok-sha.1_2") == "ok-sha.1_2"


def test_resolve_prefers_env_over_file(tmp_path: Path) -> None:
    path = tmp_path / "TUMMYTIME_BUILD_ID"
    path.write_text("from-file", encoding="utf-8")
    assert resolve_build_id(env_value="from-env", file_path=path) == "from-env"
    assert resolve_build_id(env_value="", file_path=path) == "from-file"
    assert resolve_build_id(env_value="", file_path=tmp_path / "missing") is None


def test_read_build_id_file(tmp_path: Path) -> None:
    path = tmp_path / "id"
    path.write_text("abc123\n", encoding="utf-8")
    assert read_build_id_file(path) == "abc123"


class TestBuildIdHttpHeader:
    """HTTP header / health payload behavior for build id."""

    def _http(self, monkeypatch: pytest.MonkeyPatch, *, build_id: str | None) -> HttpClient:
        if build_id is None:
            monkeypatch.delenv("TUMMYTIME_BUILD_ID", raising=False)
        else:
            monkeypatch.setenv("TUMMYTIME_BUILD_ID", build_id)
        get_settings.cache_clear()
        return HttpClient(TestClient(create_app()))

    def test_health_carries_build_header(self, monkeypatch: pytest.MonkeyPatch) -> None:
        http = self._http(monkeypatch, build_id="deadbeefcafebabe")
        res = http.get("/api/health")
        assert res.headers["X-Tummytime-Build"] == "deadbeefcafebabe"
        assert res.parse(HealthOut).build_id == "deadbeefcafebabe"

    def test_no_header_without_build_id(self, monkeypatch: pytest.MonkeyPatch) -> None:
        http = self._http(monkeypatch, build_id=None)
        res = http.get("/api/health")
        assert "X-Tummytime-Build" not in res.headers
        assert res.parse(HealthOut).build_id is None


def test_non_http_scope_passthrough() -> None:
    calls: list[str] = []

    async def inner(scope, receive, send):
        calls.append(scope["type"])

    mw = BuildIdMiddleware(inner, build_id="abc")
    asyncio.run(mw({"type": "lifespan"}, None, None))  # type: ignore[arg-type]
    assert calls == ["lifespan"]
