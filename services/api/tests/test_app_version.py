"""App semver resolution — distinct from build-id / git SHA."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tummytime import __version__
from tummytime.app_version import normalize_semver, read_version_file, resolve_app_version
from tummytime.config import get_settings
from tummytime.main import create_app


@pytest.fixture(autouse=True)
def _clear_settings_cache():
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_normalize_semver_accepts_release_tags() -> None:
    assert normalize_semver("0.1.29") == "0.1.29"
    assert normalize_semver("v0.1.29") == "0.1.29"
    assert normalize_semver("  V1.2.3 ") == "1.2.3"


def test_normalize_semver_rejects_sha_and_junk() -> None:
    assert normalize_semver(None) is None
    assert normalize_semver("") is None
    assert normalize_semver("a08fbef") is None
    assert normalize_semver("a08fbef07353666380317a35f81b7212390cd0b1") is None
    assert normalize_semver("0.1") is None
    assert normalize_semver("not-a-version") is None


def test_resolve_prefers_env_over_file_and_package(tmp_path: Path) -> None:
    path = tmp_path / "TUMMYTIME_VERSION"
    path.write_text("9.9.9", encoding="utf-8")
    assert (
        resolve_app_version(
            env_value="1.2.3",
            file_path=path,
            package_version="0.0.1",
        )
        == "1.2.3"
    )
    assert (
        resolve_app_version(
            env_value="",
            file_path=path,
            package_version="0.0.1",
        )
        == "9.9.9"
    )
    assert (
        resolve_app_version(
            env_value="",
            file_path=tmp_path / "missing",
            package_version="0.0.1",
        )
        == "0.0.1"
    )


def test_resolve_ignores_sha_env_and_falls_back(tmp_path: Path) -> None:
    path = tmp_path / "TUMMYTIME_VERSION"
    path.write_text("0.1.29", encoding="utf-8")
    assert (
        resolve_app_version(
            env_value="a08fbef",
            file_path=path,
            package_version="0.0.1",
        )
        == "0.1.29"
    )
    assert (
        resolve_app_version(
            env_value="deadbeef",
            file_path=tmp_path / "missing",
            package_version="0.1.15",
        )
        == "0.1.15"
    )


def test_read_version_file(tmp_path: Path) -> None:
    path = tmp_path / "ver"
    path.write_text("v0.2.0\n", encoding="utf-8")
    assert read_version_file(path) == "0.2.0"
    path.write_text("abc1234", encoding="utf-8")
    assert read_version_file(path) is None


def test_settings_running_version_rejects_sha_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TUMMYTIME_VERSION", "a08fbef")
    get_settings.cache_clear()
    assert get_settings().running_version == __version__


def test_settings_running_version_uses_baked_semver(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TUMMYTIME_VERSION", "v0.1.29")
    get_settings.cache_clear()
    assert get_settings().running_version == "0.1.29"


def test_health_version_is_semver_not_build_id(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TUMMYTIME_VERSION", "0.1.29")
    monkeypatch.setenv("TUMMYTIME_BUILD_ID", "a08fbef07353666380317a35f81b7212390cd0b1")
    get_settings.cache_clear()
    client = TestClient(create_app())
    body = client.get("/api/health").json()
    assert body["version"] == "0.1.29"
    assert body["build_id"] == "a08fbef07353666380317a35f81b7212390cd0b1"
