"""System / public routes — Authn / Authz / Api layers."""

from __future__ import annotations

import asyncio
import logging
import re
from collections.abc import Iterator
from contextlib import contextmanager
from io import StringIO
from pathlib import Path

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.shared.http import HttpClient
from tests.unit.base import ApiTestCase
from tummytime.config import get_settings
from tummytime.gateways.version_check import GithubReleasesGateway
from tummytime.main import create_app
from tummytime.middleware.build_id import normalize_build_id, read_build_id_file, resolve_build_id
from tummytime.middleware.build_middleware import BuildIdMiddleware
from tummytime.middleware.logging_config import TraceIdFilter
from tummytime.middleware.trace import TraceContext
from tummytime.middleware.trace_middleware import TraceContextMiddleware
from tummytime.schemas import HealthOut, SiteInfoOut
from tummytime.services.version_check import service as version_check
from tummytime.services.version_check.service import VersionCheckService, VersionStatus
from tummytime.services.version_check.version_compare import is_newer, normalize_version
from tummytime.terms import TERMS_VERSION
from tummytime.utils.app_version import normalize_semver, read_version_file, resolve_app_version

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


class TestSystemAuthn(ApiTestCase):
    def test_health_version_catalogs_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/health")
        self.assert_public("GET", "/api/v1/version")
        self.assert_public("GET", "/api/v1/site-info")
        self.assert_public("GET", "/api/v1/milestone-catalog")
        self.assert_public("GET", "/api/v1/memory-catalog")
        self.assert_public("GET", "/api/v1/push/vapid-public-key")

    def test_me_optional_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/auth/me")
        self.assert_public("POST", "/api/v1/auth/logout")


class TestLupaAuthn(ApiTestCase):
    def test_status_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/lupa/status")

    def test_client_metadata_public(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_public("GET", "/api/v1/lupa/oauth/client-metadata")


class TestMusicReminderAuthn(ApiTestCase):
    def test_reminders_and_tracks_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/reminders")
        self.assert_requires_auth(
            "POST", "/api/v1/reminders", json={"kind": "feed_gap", "enabled": True}
        )
        self.assert_requires_auth(
            "POST",
            "/api/v1/tracks/external",
            json={"title": "Lullaby", "external_url": "https://example.com/t"},
        )


class TestMusicReminderAuthz(ApiTestCase):
    def test_agent_readonly_cannot_write_music_or_reminders(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/tracks/external",
                json={"title": "Lullaby", "external_url": "https://example.com/t"},
            )
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/reminders",
                json={"kind": "feed_gap", "enabled": True, "threshold_hours": 3},
            )
            self.assert_forbidden(bearer, "PATCH", "/api/v1/reminders/1", json={"enabled": False})

    def test_agent_worker_cannot_manage_reminders_or_tokens(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            bearer = self.as_bearer_role("agent_worker")
            self.assert_forbidden(bearer, "GET", "/api/v1/reminders")
            self.assert_forbidden(bearer, "GET", "/api/v1/tokens")


class TestMusicDb(ApiTestCase):
    def test_external_track_persists(self, tmp_path, monkeypatch) -> None:
        from tummytime.db.models import Track

        with self.family_session(tmp_path, monkeypatch) as fam:
            assert fam.user.family_id is not None
            body = self.http.post(
                "/api/v1/tracks/external",
                json={
                    "title": "Demo Lullaby",
                    "external_url": "https://example.com/track/demo",
                },
            ).json()
            row = self.assert_row_exists(Track, id=body["id"])
            self.assert_columns(row, title="Demo Lullaby", family_id=fam.user.family_id)


class TestReminderDb(ApiTestCase):
    def test_create_reminder_persists(self, tmp_path, monkeypatch) -> None:
        from tummytime.db.models import ReminderRule

        with self.family_session(tmp_path, monkeypatch) as fam:
            assert fam.user.family_id is not None
            body = self.http.post(
                "/api/v1/reminders",
                json={"kind": "feed_gap", "enabled": True, "threshold_hours": 3},
            ).json()
            row = self.assert_row_exists(ReminderRule, id=body["id"])
            self.assert_columns(row, kind="feed_gap", family_id=fam.user.family_id)


class TestSystemApi(ApiTestCase):
    def test_health_ok(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        body = self.http.get("/api/v1/health").parse(HealthOut)
        assert body.status == "ok"
        assert body.version
        alias = self.http.get("/api/health").parse(HealthOut)
        assert alias.status == "ok"
        alias_version = self.http.get("/api/version").json()
        current_version = self.http.get("/api/v1/version").json()
        assert alias_version == current_version


class TestSiteInfoApi(ApiTestCase):
    def test_site_info_shows_configured_operator(self, tmp_path, monkeypatch) -> None:
        self.boot_client(
            tmp_path,
            monkeypatch,
            extra_env={
                "PRIVACY_OPERATOR_NAME": "  Demo Family Hosting ",
                "PRIVACY_CONTACT_EMAIL": "privacy@example.com",
            },
        )
        body = self.http.get("/api/v1/site-info").parse(SiteInfoOut)
        assert body == SiteInfoOut(
            operator_name="Demo Family Hosting", contact_email="privacy@example.com"
        )

    def test_site_info_empty_when_unset(self, tmp_path, monkeypatch) -> None:
        self.boot_client(
            tmp_path,
            monkeypatch,
            extra_env={"PRIVACY_OPERATOR_NAME": " ", "PRIVACY_CONTACT_EMAIL": ""},
        )
        body = self.http.get("/api/v1/site-info").json()
        assert body == {"operator_name": None, "contact_email": None}


class _StubVersionService:
    def __init__(self, status: VersionStatus) -> None:
        self._fixed = status

    def status(self) -> VersionStatus:
        return self._fixed


@contextmanager
def _with_version_stub(status: VersionStatus) -> Iterator[HttpClient]:
    version_check._service = _StubVersionService(status)  # type: ignore[assignment]
    try:
        yield HttpClient(TestClient(create_app()))
    finally:
        version_check._service = None


class TestVersionApi:
    def test_version_endpoint_returns_status(self) -> None:
        status = VersionStatus(
            version="0.1.0",
            latest_version="0.2.0",
            update_available=True,
            release_url="https://github.com/demo/tummytime/releases/tag/v0.2.0",
        )
        with _with_version_stub(status) as http:
            assert http.get("/api/v1/version").json() == {
                "version": "0.1.0",
                "latest_version": "0.2.0",
                "update_available": True,
                "release_url": "https://github.com/demo/tummytime/releases/tag/v0.2.0",
                "terms_version": TERMS_VERSION,
            }

    def test_version_endpoint_fails_soft_when_latest_unknown(self) -> None:
        status = VersionStatus(
            version="0.1.0",
            latest_version=None,
            update_available=False,
            release_url=None,
        )
        with _with_version_stub(status) as http:
            body = http.get("/api/v1/version").json()
            assert body["version"] == "0.1.0"
            assert body["update_available"] is False
            assert body["latest_version"] is None


class TestBuildIdApi:
    @pytest.fixture(autouse=True)
    def _clear_settings_cache(self):
        get_settings.cache_clear()
        yield
        get_settings.cache_clear()

    def test_normalize_rejects_unsafe_or_empty(self) -> None:
        assert normalize_build_id(None) is None
        assert normalize_build_id("") is None
        assert normalize_build_id("  ") is None
        assert normalize_build_id("a\nb") is None
        assert normalize_build_id("ok-sha.1_2") == "ok-sha.1_2"

    def test_resolve_prefers_env_over_file(self, tmp_path: Path) -> None:
        path = tmp_path / "TUMMYTIME_BUILD_ID"
        path.write_text("from-file", encoding="utf-8")
        assert resolve_build_id(env_value="from-env", file_path=path) == "from-env"
        assert resolve_build_id(env_value="", file_path=path) == "from-file"
        assert resolve_build_id(env_value="", file_path=tmp_path / "missing") is None

    def test_read_build_id_file(self, tmp_path: Path) -> None:
        path = tmp_path / "id"
        path.write_text("abc123\n", encoding="utf-8")
        assert read_build_id_file(path) == "abc123"

    def test_health_carries_build_header(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("TUMMYTIME_BUILD_ID", "deadbeefcafebabe")
        get_settings.cache_clear()
        http = HttpClient(TestClient(create_app()))
        res = http.get("/api/v1/health")
        assert res.headers["X-Tummytime-Build"] == "deadbeefcafebabe"
        assert res.parse(HealthOut).build_id == "deadbeefcafebabe"

    def test_no_header_without_build_id(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.delenv("TUMMYTIME_BUILD_ID", raising=False)
        get_settings.cache_clear()
        http = HttpClient(TestClient(create_app()))
        res = http.get("/api/v1/health")
        assert "X-Tummytime-Build" not in res.headers
        assert res.parse(HealthOut).build_id is None

    def test_non_http_scope_passthrough(self) -> None:
        calls: list[str] = []

        async def inner(scope, receive, send):
            calls.append(scope["type"])

        mw = BuildIdMiddleware(inner, build_id="abc")
        asyncio.run(mw({"type": "lifespan"}, None, None))  # type: ignore[arg-type]
        assert calls == ["lifespan"]


class TestTraceApi:
    def test_health_response_includes_request_id(self) -> None:
        http = HttpClient(TestClient(create_app()))
        res = http.get("/api/v1/health")
        tid = res.headers.get("x-request-id")
        assert tid is not None
        assert _UUID_RE.match(tid)

    def test_reuses_incoming_request_id(self) -> None:
        http = HttpClient(TestClient(create_app()))
        incoming = "frontend-trace-1"
        res = http.get("/api/v1/health", headers={"X-Request-ID": incoming})
        assert res.headers.get("x-request-id") == incoming

    def test_blank_incoming_request_id_mints_a_new_one(self) -> None:
        http = HttpClient(TestClient(create_app()))
        res = http.get("/api/v1/health", headers={"X-Request-ID": "   "})
        tid = res.headers.get("x-request-id")
        assert tid is not None
        assert tid.strip() != ""
        assert _UUID_RE.match(tid)

    def test_request_logs_share_response_tid(self) -> None:
        app = FastAPI()
        app.add_middleware(TraceContextMiddleware)

        @app.get("/probe")
        def probe() -> dict[str, str]:
            logging.getLogger("tummytime.test.probe").info("probe-inside-request")
            return {"tid": TraceContext.current() or ""}

        stream = StringIO()
        handler = logging.StreamHandler(stream)
        handler.addFilter(TraceIdFilter())
        handler.setFormatter(logging.Formatter("%(tid)s %(message)s"))
        log = logging.getLogger("tummytime.test.probe")
        log.handlers.clear()
        log.propagate = False
        log.setLevel(logging.INFO)
        log.addHandler(handler)
        try:
            http = HttpClient(TestClient(app))
            res = http.get("/probe")
        finally:
            log.handlers.clear()

        tid = res.headers["x-request-id"]
        assert res.json()["tid"] == tid
        assert f"{tid} probe-inside-request" in stream.getvalue()

    def test_request_logs_reuse_incoming_tid(self) -> None:
        app = FastAPI()
        app.add_middleware(TraceContextMiddleware)

        @app.get("/probe")
        def probe() -> dict[str, str]:
            logging.getLogger("tummytime.test.probe").info("probe-reuse-tid")
            return {"tid": TraceContext.current() or ""}

        stream = StringIO()
        handler = logging.StreamHandler(stream)
        handler.addFilter(TraceIdFilter())
        handler.setFormatter(logging.Formatter("%(tid)s %(message)s"))
        log = logging.getLogger("tummytime.test.probe")
        log.handlers.clear()
        log.propagate = False
        log.setLevel(logging.INFO)
        log.addHandler(handler)
        incoming = "frontend-trace-2"
        try:
            http = HttpClient(TestClient(app))
            res = http.get("/probe", headers={"X-Request-ID": incoming})
        finally:
            log.handlers.clear()

        assert res.headers["x-request-id"] == incoming
        assert res.json()["tid"] == incoming
        assert f"{incoming} probe-reuse-tid" in stream.getvalue()


class TestTraceContextApi:
    def teardown_method(self) -> None:
        assert TraceContext.current() is None

    def test_root_scope_sets_current_and_clears_on_exit(self) -> None:
        assert TraceContext.current() is None
        with TraceContext() as tid:
            assert _UUID_RE.match(tid)
            assert TraceContext.current() == tid
        assert TraceContext.current() is None

    def test_reuses_explicit_tid(self) -> None:
        with TraceContext(tid="frontend-trace-3") as tid:
            assert tid == "frontend-trace-3"
            assert TraceContext.current() == "frontend-trace-3"
        assert TraceContext.current() is None

    def test_nested_child_changes_current_and_restores_parent(self) -> None:
        with TraceContext() as parent:
            assert TraceContext.current() == parent
            with TraceContext(parent) as child:
                assert _UUID_RE.match(child)
                assert child != parent
                assert TraceContext.current() == child
            assert TraceContext.current() == parent

    def test_tid_filter_injects_dash_outside_scope(self) -> None:
        record = logging.LogRecord(
            name="tummytime.test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="outside",
            args=(),
            exc_info=None,
        )
        assert TraceIdFilter().filter(record) is True
        assert record.tid == "-"  # type: ignore[attr-defined]


class TestAppVersionApi:
    @pytest.fixture(autouse=True)
    def _clear_settings_cache(self):
        get_settings.cache_clear()
        yield
        get_settings.cache_clear()

    def test_normalize_semver_accepts_release_tags(self) -> None:
        assert normalize_semver("0.1.29") == "0.1.29"
        assert normalize_semver("v0.1.29") == "0.1.29"
        assert normalize_semver("  V1.2.3 ") == "1.2.3"

    def test_normalize_semver_rejects_sha_and_junk(self) -> None:
        assert normalize_semver(None) is None
        assert normalize_semver("a08fbef") is None
        assert normalize_semver("0.1") is None

    def test_resolve_prefers_env_over_file_and_package(self, tmp_path: Path) -> None:
        path = tmp_path / "TUMMYTIME_VERSION"
        path.write_text("9.9.9", encoding="utf-8")
        assert (
            resolve_app_version(env_value="1.2.3", file_path=path, package_version="0.0.1")
            == "1.2.3"
        )
        assert resolve_app_version(env_value="", file_path=path, package_version="0.0.1") == "9.9.9"

    def test_read_version_file(self, tmp_path: Path) -> None:
        path = tmp_path / "ver"
        path.write_text("v0.2.0\n", encoding="utf-8")
        assert read_version_file(path) == "0.2.0"

    def test_health_version_is_semver_not_build_id(self, monkeypatch: pytest.MonkeyPatch) -> None:
        monkeypatch.setenv("TUMMYTIME_VERSION", "0.1.29")
        monkeypatch.setenv("TUMMYTIME_BUILD_ID", "a08fbef07353666380317a35f81b7212390cd0b1")
        get_settings.cache_clear()
        client = TestClient(create_app())
        body = client.get("/api/v1/health").json()
        assert body["version"] == "0.1.29"
        assert body["build_id"] == "a08fbef07353666380317a35f81b7212390cd0b1"

    def test_settings_running_version_uses_baked_semver(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setenv("TUMMYTIME_VERSION", "v0.1.29")
        get_settings.cache_clear()
        assert get_settings().running_version == "0.1.29"


class TestVersionCompareApi:
    def test_normalize_strips_v_prefix(self) -> None:
        assert normalize_version("v0.2.0") == "0.2.0"
        assert normalize_version("  V1.0.0 ") == "1.0.0"

    def test_is_newer_semver(self) -> None:
        assert is_newer("0.2.0", "0.1.0")
        assert not is_newer("0.1.0", "0.2.0")

    def test_is_newer_invalid_is_false(self) -> None:
        assert not is_newer("not-a-version", "0.1.0")


class _FakeGateway(GithubReleasesGateway):
    def __init__(self, payload: dict | Exception) -> None:
        super().__init__(owner="demo", repo="tummytime")
        self._payload = payload
        self.calls = 0

    def get_latest_release(self) -> dict:
        self.calls += 1
        if isinstance(self._payload, Exception):
            raise self._payload
        return self._payload


class TestVersionCheckServiceApi:
    def test_update_available_when_latest_newer(self) -> None:
        gateway = _FakeGateway(
            {
                "tag_name": "v0.2.0",
                "html_url": "https://github.com/demo/tummytime/releases/tag/v0.2.0",
            }
        )
        service = VersionCheckService(gateway, running_version="0.1.0", cache_ttl_seconds=60)
        status = service.status()
        assert status.update_available is True
        assert status.latest_version == "0.2.0"

    def test_github_failure_fails_soft(self) -> None:
        gateway = _FakeGateway(httpx.ConnectError("offline"))
        service = VersionCheckService(gateway, running_version="0.1.0")
        status = service.status()
        assert status.latest_version is None
        assert status.update_available is False

    def test_cache_avoids_repeat_fetch(self) -> None:
        clock = {"now": 100.0}
        gateway = _FakeGateway({"tag_name": "v0.3.0", "html_url": "https://example.com/r"})
        service = VersionCheckService(
            gateway,
            running_version="0.1.0",
            cache_ttl_seconds=30,
            clock=lambda: clock["now"],
        )
        service.status()
        clock["now"] = 120.0
        service.status()
        assert gateway.calls == 1


class TestRequestLoggingApi(ApiTestCase):
    def test_access_log_includes_method_path_status(self, tmp_path, monkeypatch) -> None:
        from unittest.mock import patch

        self.boot_client(tmp_path, monkeypatch)
        with patch("tummytime.middleware.request_logging_middleware.logger") as access_log:
            self.http.get("/api/v1/milestone-catalog", expect_status=200)
        assert access_log.log.called
        args = access_log.log.call_args[0]
        # logger.log(level, "%s %s → %s %.1fms", method, path, status, duration)
        assert args[1] == "%s %s → %s %.1fms"
        assert args[2] == "GET"
        assert args[3] == "/api/v1/milestone-catalog"
        assert args[4] == 200


class TestUnhandledExceptionApi:
    def test_unhandled_error_returns_generic_500_and_logs(self) -> None:
        from unittest.mock import patch

        from tummytime.api.exception_handlers import register_exception_handlers

        app = FastAPI()
        register_exception_handlers(app)

        @app.get("/boom")
        def boom() -> None:
            raise RuntimeError("explode")

        with patch("tummytime.api.exception_handlers.logger") as err_log:
            client = TestClient(app, raise_server_exceptions=False)
            resp = client.get("/boom")
        assert resp.status_code == 500
        assert resp.json() == {"detail": "Internal server error"}
        assert err_log.exception.called
        assert "Unhandled error" in err_log.exception.call_args[0][0]
