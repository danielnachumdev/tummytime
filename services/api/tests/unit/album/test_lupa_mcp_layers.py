"""Lupa MCP OAuth + status routes — Db / Authn / Api layers (mocked remote HTTP)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any, ClassVar
from unittest.mock import patch

import httpx

from tests.shared.http import HttpClient as _HttpClient
from tests.unit.album.base import AlbumTestCase
from tummytime.config import get_settings
from tummytime.db.models import LupaOAuthConnection, LupaOAuthPending, User
from tummytime.integrations.lupa.mcp.oauth_client import LupaOAuthClient
from tummytime.integrations.lupa.mcp.photo_upload import LocalImage, UploadStats
from tummytime.integrations.lupa.mcp.service import LupaMcpService
from tummytime.integrations.lupa.mcp.token_bundle import TokenBundle
from tummytime.integrations.lupa.mcp.token_cipher import LupaTokenCipher
from tummytime.integrations.lupa.mcp.tool_payload import LupaToolPayload
from tummytime.schemas import (
    ErrorBody,
    LupaAuthorizeOut,
    LupaStatusOut,
    MilestoneCreate,
    MilestoneOut,
)


class TestLupaMcpDb(AlbumTestCase):
    _lupa_env: ClassVar[dict[str, Any]] = {
        "password": "password123",
        "token_pepper": "test-pepper-lupa-mcp",
        "extra_env": {"CORS_ORIGINS": "http://127.0.0.1:8088"},
    }

    def test_service_begin_oauth_persists_pending(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch, **self._lupa_env)
        db = self.open_db()
        try:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            with patch(
                "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
                return_value="cid",
            ):
                out = LupaMcpService(db).begin_oauth(user.id)
            assert "authorize_url" in out
            assert out["redirect_uri"].endswith("/api/v1/lupa/oauth/callback")
            assert db.query(LupaOAuthPending).count() == 1
        finally:
            db.close()

    def test_oauth_callback_persists_connection(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch, **self._lupa_env)
        with (
            patch(
                "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
                return_value="client-demo",
            ),
            patch(
                "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.exchange_code"
            ) as exchange,
        ):
            exchange.return_value = TokenBundle(
                access_token="access-1",
                refresh_token="refresh-1",
                expires_at=datetime.now(UTC) + timedelta(hours=1),
            )
            self.http.post("/api/v1/lupa/oauth/start").parse(LupaAuthorizeOut)
            db = self.open_db()
            try:
                state = db.query(LupaOAuthPending).one().state
            finally:
                db.close()
            self.http.raw.get(
                "/api/v1/lupa/oauth/callback",
                params={"code": "auth-code", "state": state},
                follow_redirects=False,
            )
        db = self.open_db()
        try:
            assert db.query(LupaOAuthConnection).count() == 1
            assert db.query(LupaOAuthPending).count() == 0
        finally:
            db.close()


class TestLupaMcpAuthn(AlbumTestCase):
    def test_album_export_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/lupa/status")
        self.assert_requires_auth("POST", "/api/v1/lupa/oauth/start")
        self.assert_requires_auth("POST", "/api/v1/lupa/babies/1/album/export")
        self.assert_public("GET", "/api/v1/lupa/oauth/client-metadata")


class TestLupaMcpAuthz(AlbumTestCase):
    def test_other_family_photo_summary_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="lupa-a@example.com",
            family_name="Lupa A",
            display_name="Lupa Parent A",
            baby_name="Lupa Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="lupa-b@example.com"):
                self.assert_not_found(
                    self.http, "GET", f"/api/v1/lupa/babies/{baby_a}/album/photo-summary"
                )

    def test_agent_care_cannot_read_album_summary(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_care")
            self.assert_forbidden(
                bearer, "GET", f"/api/v1/lupa/babies/{baby_id}/album/photo-summary"
            )


class TestLupaMcpApi(AlbumTestCase):
    _lupa_env: ClassVar[dict[str, Any]] = {
        "password": "password123",
        "token_pepper": "test-pepper-lupa-mcp",
        "extra_env": {"CORS_ORIGINS": "http://127.0.0.1:8088"},
    }

    def _setup_registered(self, tmp_path, monkeypatch):
        return self.boot_registered(tmp_path, monkeypatch, **self._lupa_env)[0]

    def _setup_registered_with_baby(self, tmp_path, monkeypatch, *, birth_date=date(2026, 1, 1)):
        _client, _user, baby_id = self.boot_registered_with_baby(
            tmp_path, monkeypatch, birth_date=birth_date, **self._lupa_env
        )
        return baby_id

    def _connect_lupa(self) -> None:
        get_settings.cache_clear()
        db = self.open_db()
        try:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            row = LupaOAuthConnection(
                user_id=user.id,
                client_id="client-demo",
                access_token_enc=LupaTokenCipher().seal("access-token"),
                refresh_token_enc=LupaTokenCipher().seal("refresh-token"),
                expires_at=datetime.now(UTC) + timedelta(hours=2),
            )
            db.add(row)
            db.commit()
        finally:
            db.close()

    def test_crypto_round_trip(self, tmp_path, monkeypatch) -> None:
        monkeypatch.setenv("TOKEN_PEPPER", "pepper-a")
        get_settings.cache_clear()
        cipher = LupaTokenCipher()
        sealed = cipher.seal("access-token-plain")
        assert sealed != "access-token-plain"
        assert cipher.open(sealed) == "access-token-plain"
        assert cipher.open("not-a-token") is None

    def test_unwrap_and_dig_helpers(self) -> None:
        payload = LupaToolPayload()
        assert payload.unwrap({"content": [{"type": "text", "text": '{"album_id":"a1"}'}]}) == {
            "album_id": "a1"
        }
        nested = {"data": {"album": {"id": "x9", "upload_link": "https://example.com/u"}}}
        assert payload.dig_str(nested, ("album_id", "id")) == "x9"
        assert (
            payload.dig_str(nested, ("upload_url", "upload_link", "url")) == "https://example.com/u"
        )
        live = {
            "album": "f9823ed98d0044899e9e463a6be2a072",
            "upload_url": "https://online-v3.lupa.co.il/photo-stack/f9823ed98d0044899e9e463a6be2a072",
        }
        assert payload.dig_str(live, ("album_id", "album", "id", "albumId")) == live["album"]
        assert payload.dig_str(live, ("upload_url", "upload_link")) == live["upload_url"]

    def test_lupa_status_disconnected(self, tmp_path, monkeypatch) -> None:
        self._setup_registered(tmp_path, monkeypatch)
        body = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert body.connected is False
        assert body.oauth_available is True
        assert body.availability == "available"

    def test_lupa_mcp_disabled_for_public_public_base_url(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(
            tmp_path,
            monkeypatch,
            password="password123",
            token_pepper="test-pepper-lupa-mcp",
            extra_env={
                "PUBLIC_BASE_URL": "https://tummytime.example.com",
                "CORS_ORIGINS": "https://tummytime.example.com",
                "LUPA_OAUTH_ENABLED": "true",
            },
        )
        status = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert status.oauth_available is False
        assert status.availability == "localhost_only"
        assert status.public_base_url == "https://tummytime.example.com"
        assert status.connected is False
        denied = self.http.post("/api/v1/lupa/oauth/start", expect_status=403)
        detail = str(denied.parse(ErrorBody).detail).lower()
        assert "localhost" in detail
        assert "lupa mcp" in detail
        self.http.post("/api/v1/lupa/oauth/disconnect", expect_status=403)
        self.http.get("/api/v1/lupa/tools", expect_status=403)
        callback = self.http.raw.get(
            "/api/v1/lupa/oauth/callback",
            params={"code": "auth-code", "state": "unused"},
            follow_redirects=False,
        )
        assert callback.status_code == 302
        assert "lupa=error" in callback.headers["location"]
        assert "localhost" in callback.headers["location"]

    def test_oauth_start_and_callback(self, tmp_path, monkeypatch) -> None:
        self._setup_registered(tmp_path, monkeypatch)
        with (
            patch(
                "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
                return_value="client-demo",
            ),
            patch(
                "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.exchange_code"
            ) as exchange,
        ):
            exchange.return_value = TokenBundle(
                access_token="access-1",
                refresh_token="refresh-1",
                expires_at=datetime.now(UTC) + timedelta(hours=1),
            )
            body = self.http.post("/api/v1/lupa/oauth/start").parse(LupaAuthorizeOut)
            assert "client_id=client-demo" in body.authorize_url
            assert "resource=https%3A%2F%2Fmcp.lupa.co.il%2Fmcp" in body.authorize_url
            assert body.redirect_uri.endswith("/api/v1/lupa/oauth/callback")
            db = self.open_db()
            try:
                state = db.query(LupaOAuthPending).one().state
            finally:
                db.close()
            cb_raw = self.http.raw.get(
                "/api/v1/lupa/oauth/callback",
                params={"code": "auth-code", "state": state},
                follow_redirects=False,
            )
            cb = _HttpClient._response("GET", "/api/v1/lupa/oauth/callback", cb_raw)
            _HttpClient._assert_status(cb, 302)
            assert "/settings?lupa=connected" in cb.headers["location"]
        assert self.http.get("/api/v1/lupa/status").parse(LupaStatusOut).connected is True
        self.http.post("/api/v1/lupa/oauth/disconnect")
        assert self.http.get("/api/v1/lupa/status").parse(LupaStatusOut).connected is False

    def test_oauth_start_refused_on_public_https_even_when_flag_forced(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_registered(
            tmp_path,
            monkeypatch,
            password="password123",
            token_pepper="test-pepper-lupa-mcp",
            extra_env={
                "PUBLIC_BASE_URL": "https://app.example.com",
                "CORS_ORIGINS": "https://app.example.com",
                "LUPA_OAUTH_ENABLED": "true",
            },
        )
        denied = self.http.post("/api/v1/lupa/oauth/start", expect_status=403)
        assert "localhost" in str(denied.parse(ErrorBody).detail).lower()
        meta = self.http.get("/api/v1/lupa/oauth/client-metadata").json()
        assert meta["redirect_uris"] == ["https://app.example.com/api/v1/lupa/oauth/callback"]

    def test_lupa_status_available_on_localhost_and_ipv6_loopback(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_registered(
            tmp_path,
            monkeypatch,
            password="password123",
            token_pepper="test-pepper-lupa-mcp",
            extra_env={
                "PUBLIC_BASE_URL": "http://localhost:5173",
                "CORS_ORIGINS": "http://localhost:5173",
            },
        )
        status = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert status.oauth_available is True
        assert status.availability == "available"

        monkeypatch.setenv("PUBLIC_BASE_URL", "http://[::1]:8088")
        get_settings.cache_clear()
        ipv6 = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert ipv6.oauth_available is True
        assert ipv6.availability == "available"

    def test_lupa_mcp_disabled_for_lan_public_base_url(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        monkeypatch.setenv("PUBLIC_BASE_URL", "http://192.168.1.20:8088")
        monkeypatch.setenv("LUPA_OAUTH_ENABLED", "true")
        get_settings.cache_clear()
        status = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert status.oauth_available is False
        assert status.availability == "localhost_only"
        self._connect_lupa()
        self.http.post("/api/v1/lupa/oauth/start", expect_status=403)
        self.http.post("/api/v1/lupa/oauth/disconnect", expect_status=403)
        self.http.get("/api/v1/lupa/tools", expect_status=403)
        denied = self.http.post(
            f"/api/v1/lupa/babies/{baby_id}/album/export", expect_status=403
        )
        assert "localhost" in str(denied.parse(ErrorBody).detail).lower()
        assert self.http.get("/api/v1/lupa/status").parse(LupaStatusOut).connected is True

        def _fake_build(self: Any, album: Any, out_path: Any) -> Any:
            path = Path(out_path)
            path.write_bytes(b"EPB-FAKE-PACK")
            return path

        self.http.post(
            f"/api/v1/babies/{baby_id}/milestones",
            json=MilestoneCreate(
                catalog_key="social_smile",
                title="Social smile",
                achieved_at=date(2026, 2, 1),
            ),
        )
        with patch(
            "tummytime.integrations.lupa.epb.epb_builder.LupaEpbBuilder.build",
            autospec=True,
            side_effect=_fake_build,
        ):
            exported = self.http.get(f"/api/v1/babies/{baby_id}/album/export.epb")
        assert exported.raw.content == b"EPB-FAKE-PACK"

    def test_album_export_requires_connection(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        res = self.http.post(f"/api/v1/lupa/babies/{baby_id}/album/export", expect_status=400)
        assert "not connected" in str(res.parse(ErrorBody).detail).lower()

    def test_album_export_rejects_below_photos_min(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        mid = (
            self.http.post(
                f"/api/v1/babies/{baby_id}/milestones",
                json=MilestoneCreate(
                    catalog_key="social_smile",
                    title="Social smile",
                    achieved_at=date(2026, 2, 1),
                ),
            )
            .parse(MilestoneOut)
            .id
        )
        jpeg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
        self.upload_milestone_media(
            baby_id, mid, filename="demo.jpg", content=jpeg, content_type="image/jpeg"
        )
        self._connect_lupa()
        with (
            patch("tummytime.gateways.lupa_mcp.LupaMcpGateway.initialize", return_value={}),
            patch(
                "tummytime.gateways.lupa_mcp.LupaMcpGateway.call_tool",
                side_effect=AssertionError("must not call MCP when under photos_min"),
            ),
            patch(
                "tummytime.integrations.lupa.mcp.photo_upload.LupaPhotoUploader.upload",
                side_effect=AssertionError("must not upload when under photos_min"),
            ),
        ):
            res = self.http.post(f"/api/v1/lupa/babies/{baby_id}/album/export", expect_status=400)
        detail = str(res.parse(ErrorBody).detail).lower()
        assert "at least 24" in detail
        assert "images" in detail

    def test_album_export_uploads_and_finishes(self, tmp_path, monkeypatch) -> None:
        baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        self._connect_lupa()
        fake_images = [
            LocalImage(
                path=Path(f"/tmp/demo-{i}.jpg"), content_type="image/jpeg", filename=f"demo-{i}.jpg"
            )
            for i in range(24)
        ]

        def fake_call_tool(self: Any, name: str, arguments: dict | None = None) -> Any:
            args = arguments or {}
            if name == "start_album":
                return {
                    "content": [
                        {
                            "type": "text",
                            "text": '{"album":"alb-1","upload_ticket":"tick-1","book_rules":{"photos_min":24,"photos_max":864}}',
                        }
                    ]
                }
            if name == "wait_for_upload":
                assert args.get("album") == "alb-1"
                return {"content": [{"type": "text", "text": '{"ok":true}'}]}
            if name == "list_formats":
                return {
                    "content": [
                        {
                            "type": "text",
                            "text": '[{"cover_id":"c1","direction":"RTL","density":"d1","name":"Classic Plus"}]',
                        }
                    ]
                }
            if name == "list_themes":
                assert args.get("cover_id") == "c1"
                return {"content": [{"type": "text", "text": '[{"id":"theme-1"}]'}]}
            if name == "finish_album":
                assert args.get("album") == "alb-1"
                assert args.get("name") == "Demo Baby"
                return {"content": [{"type": "text", "text": '{"status":"generating"}'}]}
            if name == "get_album_status":
                return {"content": [{"type": "text", "text": '{"status":"CLOSED"}'}]}
            if name == "get_album":
                return {
                    "content": [
                        {
                            "type": "text",
                            "text": '{"album":"alb-1","status":"CLOSED","link":"https://online-v3.lupa.co.il/photo-stack/alb-1"}',
                        }
                    ]
                }
            raise AssertionError(f"unexpected tool {name}")

        def fake_upload(self: Any, **kwargs: Any) -> tuple[str, UploadStats]:
            assert kwargs["album"] == "alb-1"
            assert kwargs["upload_ticket"] == "tick-1"
            assert "photos_min" not in kwargs
            assert len(kwargs["images"]) == 24
            return ("tick-1", UploadStats(uploaded=24))

        with (
            patch("tummytime.gateways.lupa_mcp.LupaMcpGateway.initialize", return_value={}),
            patch(
                "tummytime.gateways.lupa_mcp.LupaMcpGateway.call_tool",
                autospec=True,
                side_effect=fake_call_tool,
            ),
            patch(
                "tummytime.integrations.lupa.mcp.album_export.LupaAlbumExporter.milestone_images",
                return_value=fake_images,
            ),
            patch(
                "tummytime.integrations.lupa.mcp.photo_upload.LupaPhotoUploader.upload",
                autospec=True,
                side_effect=fake_upload,
            ),
        ):
            data = self.http.post(f"/api/v1/lupa/babies/{baby_id}/album/export").json()
            assert data["ok"] is True
            assert data["album_id"] == "alb-1"
            assert data["uploaded"] == 24
            assert data["unique_photos"] == 24
            assert "padded" not in data
            assert data["open_url"] == "https://online-v3.lupa.co.il/photo-stack/alb-1"
            assert data["closed"] is True

    def test_resolve_client_id_loopback_uses_dcr(self) -> None:
        with patch(
            "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
            return_value="mcp-loopback",
        ) as reg:
            cid = LupaOAuthClient().resolve_client_id(
                "http://127.0.0.1:8088/api/v1/lupa/oauth/callback"
            )
        assert cid == "mcp-loopback"
        reg.assert_called_once()

    def test_resolve_client_id_public_https_falls_back_to_cimd(self) -> None:
        dcr_response = httpx.Response(
            400,
            text='{"error":"invalid_redirect_uri","error_description":"A redirect URI is not allowed."}',
            request=httpx.Request("POST", "https://api.lupa.co.il/oauth/register"),
        )
        with patch(
            "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
            side_effect=httpx.HTTPStatusError(
                "Lupa DCR failed (400)", request=dcr_response.request, response=dcr_response
            ),
        ):
            cid = LupaOAuthClient().resolve_client_id(
                "https://app.example.com/api/v1/lupa/oauth/callback"
            )
        assert cid == "https://app.example.com/api/v1/lupa/oauth/client-metadata"

    def test_resolve_client_id_public_https_uses_dcr_when_allowlisted(self) -> None:
        with patch(
            "tummytime.integrations.lupa.mcp.oauth_client.LupaOAuthClient.register_public_client",
            return_value="mcp-allowlisted",
        ) as reg:
            cid = LupaOAuthClient().resolve_client_id(
                "https://app.example.com/api/v1/lupa/oauth/callback"
            )
        assert cid == "mcp-allowlisted"
        reg.assert_called_once()
