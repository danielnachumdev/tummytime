"""Lupa MCP OAuth + status routes (mocked remote HTTP)."""

from datetime import UTC, date, datetime, timedelta
from typing import Any, ClassVar
from unittest.mock import patch
from urllib.parse import parse_qs, urlparse

import httpx

from tests.shared.http import HttpClient as _HttpClient
from tests.unit.album.base import AlbumTestCase
from tummytime.lupa_mcp import crypto
from tummytime.lupa_mcp import oauth as lupa_oauth
from tummytime.lupa_mcp.service import LupaMcpService, _dig_str, _unwrap_tool_result
from tummytime.models import LupaOAuthConnection, LupaOAuthPending, User


class TestLupaMcp(AlbumTestCase):
    _lupa_env: ClassVar[dict[str, Any]] = {
        "password": "password123",
        "token_pepper": "test-pepper-lupa-mcp",
        "extra_env": {"CORS_ORIGINS": "http://127.0.0.1:8088"},
    }

    def _setup_registered(self, tmp_path, monkeypatch):
        """Boot DB + register default parent; sets self.client / self.http."""
        return self.boot_registered(tmp_path, monkeypatch, **self._lupa_env)[0]

    def _setup_registered_with_baby(self, tmp_path, monkeypatch, *, birth_date=date(2026, 1, 1)):
        baby_id = self.given_baby(tmp_path, monkeypatch, birth_date=birth_date, **self._lupa_env)
        return self.client, baby_id

    def _connect_lupa(self) -> None:
        from tummytime.config import get_settings

        get_settings.cache_clear()
        db = self.open_db()
        try:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            row = LupaOAuthConnection(
                user_id=user.id,
                client_id="client-demo",
                access_token_enc=crypto.seal("access-token"),
                refresh_token_enc=crypto.seal("refresh-token"),
                expires_at=datetime.now(UTC) + timedelta(hours=2),
            )
            db.add(row)
            db.commit()
        finally:
            db.close()

    def test_crypto_round_trip(self, tmp_path, monkeypatch) -> None:
        monkeypatch.setenv("TOKEN_PEPPER", "pepper-a")
        from tummytime.config import get_settings

        get_settings.cache_clear()
        sealed = crypto.seal("access-token-plain")
        assert sealed != "access-token-plain"
        assert crypto.open_sealed(sealed) == "access-token-plain"
        assert crypto.open_sealed("not-a-token") is None

    def test_unwrap_and_dig_helpers(self) -> None:
        assert _unwrap_tool_result(
            {"content": [{"type": "text", "text": '{"album_id":"a1"}'}]}
        ) == {"album_id": "a1"}
        nested = {"data": {"album": {"id": "x9", "upload_link": "https://example.com/u"}}}
        assert _dig_str(nested, ("album_id", "id")) == "x9"
        assert _dig_str(nested, ("upload_url", "upload_link", "url")) == "https://example.com/u"
        live = {
            "album": "f9823ed98d0044899e9e463a6be2a072",
            "upload_url": "https://online-v3.lupa.co.il/photo-stack/f9823ed98d0044899e9e463a6be2a072",
        }
        assert _dig_str(live, ("album_id", "album", "id", "albumId")) == live["album"]
        assert _dig_str(live, ("upload_url", "upload_link")) == live["upload_url"]

    def test_lupa_status_disconnected(self, tmp_path, monkeypatch) -> None:
        self._setup_registered(tmp_path, monkeypatch)
        res = self.http.get("/api/lupa/status")
        body = res.json()
        assert body["connected"] is False
        assert body["oauth_available"] is True
        assert body["availability"] == "available"

    def test_lupa_oauth_tbd_for_public_public_base_url(self, tmp_path, monkeypatch) -> None:
        """Non-loopback PUBLIC_BASE_URL → OAuth disabled (TBD) until Lupa allowlists."""
        self.boot_registered(
            tmp_path,
            monkeypatch,
            password="password123",
            token_pepper="test-pepper-lupa-mcp",
            extra_env={
                "PUBLIC_BASE_URL": "https://tummytime.example.com",
                "CORS_ORIGINS": "https://tummytime.example.com",
            },
        )
        status = self.http.get("/api/lupa/status").json()
        assert status["oauth_available"] is False
        assert status["availability"] == "tbd"
        assert status["public_base_url"] == "https://tummytime.example.com"
        assert status["connected"] is False
        denied = self.http.post("/api/lupa/oauth/start", expect_status=503)
        assert "tbd" in denied.json()["detail"].lower()

    def test_oauth_start_and_callback(self, tmp_path, monkeypatch) -> None:
        self._setup_registered(tmp_path, monkeypatch)
        with (
            patch("tummytime.lupa_mcp.oauth.register_public_client", return_value="client-demo"),
            patch("tummytime.lupa_mcp.oauth.exchange_code") as exchange,
        ):
            from tummytime.lupa_mcp.oauth import TokenBundle

            exchange.return_value = TokenBundle(
                access_token="access-1",
                refresh_token="refresh-1",
                expires_at=datetime.now(UTC) + timedelta(hours=1),
            )
            body = self.http.post("/api/lupa/oauth/start").json()
            assert "authorize_url" in body
            assert "client_id=client-demo" in body["authorize_url"]
            assert "resource=https%3A%2F%2Fmcp.lupa.co.il%2Fmcp" in body["authorize_url"]
            assert body["redirect_uri"].endswith("/api/lupa/oauth/callback")
            db = self.open_db()
            try:
                pending = db.query(LupaOAuthPending).one()
                state = pending.state
            finally:
                db.close()
            cb_raw = self.http.raw.get(
                "/api/lupa/oauth/callback",
                params={"code": "auth-code", "state": state},
                follow_redirects=False,
            )
            cb = _HttpClient._response("GET", "/api/lupa/oauth/callback", cb_raw)
            _HttpClient._assert_status(cb, 302)
            assert "/settings?lupa=connected" in cb.headers["location"]
        status = self.http.get("/api/lupa/status")
        assert status.json()["connected"] is True
        self.http.post("/api/lupa/oauth/disconnect")
        assert self.http.get("/api/lupa/status").json()["connected"] is False

    def test_oauth_start_public_https_falls_back_to_cimd_when_dcr_rejects_redirect(
        self, tmp_path, monkeypatch
    ) -> None:
        """Prod shape: HTTPS SPA origin. Lupa DCR returns 400 ``invalid_redirect_uri``
        ("A redirect URI is not allowed.") for non-loopback callbacks, which made
        ``POST /api/lupa/oauth/start`` return 502. Fall back to CIMD client_id URL.
        """
        self.boot_registered(
            tmp_path,
            monkeypatch,
            password="password123",
            token_pepper="test-pepper-lupa-mcp",
            extra_env={
                "PUBLIC_BASE_URL": "https://app.example.com",
                "CORS_ORIGINS": "https://app.example.com",
                # Force-enable to exercise CIMD after an operator allowlists / opts in.
                "LUPA_OAUTH_ENABLED": "true",
            },
        )
        dcr_response = httpx.Response(
            400,
            text='{"error":"invalid_redirect_uri","error_description":"A redirect URI is not allowed."}',
            request=httpx.Request("POST", "https://api.lupa.co.il/oauth/register"),
        )

        def _dcr_rejected(_redirect_uri: str, **_kwargs: Any) -> str:
            raise httpx.HTTPStatusError(
                "Lupa DCR failed (400)",
                request=dcr_response.request,
                response=dcr_response,
            )

        with patch(
            "tummytime.lupa_mcp.oauth.register_public_client",
            side_effect=_dcr_rejected,
        ):
            body = self.http.post("/api/lupa/oauth/start").json()
        assert body["redirect_uri"] == "https://app.example.com/api/lupa/oauth/callback"
        meta_url = "https://app.example.com/api/lupa/oauth/client-metadata"
        query = parse_qs(urlparse(body["authorize_url"]).query)
        assert query.get("client_id") == [meta_url]
        assert query.get("resource") == ["https://mcp.lupa.co.il/mcp"]
        db = self.open_db()
        try:
            pending = db.query(LupaOAuthPending).one()
            assert pending.client_id == meta_url
            assert pending.redirect_uri == body["redirect_uri"]
        finally:
            db.close()
        meta = self.http.get("/api/lupa/oauth/client-metadata").json()
        assert meta["client_id"] == meta_url
        assert meta["redirect_uris"] == [body["redirect_uri"]]
        assert meta["token_endpoint_auth_method"] == "none"
    def test_album_export_requires_connection(self, tmp_path, monkeypatch) -> None:
        _client, baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        res = self.http.post(f"/api/lupa/babies/{baby_id}/album/export", expect_status=400)
        assert "not connected" in res.json()["detail"].lower()

    def test_album_export_rejects_below_photos_min(self, tmp_path, monkeypatch) -> None:
        _client, baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        mid = self.http.post(
            f"/api/babies/{baby_id}/milestones",
            json={
                "catalog_key": "social_smile",
                "title": "Social smile",
                "achieved_at": "2026-02-01",
            },
        ).json()["id"]
        jpeg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
        self.upload_milestone_media(
            baby_id,
            mid,
            filename="demo.jpg",
            content=jpeg,
            content_type="image/jpeg",
        )
        self._connect_lupa()
        with (
            patch("tummytime.lupa_mcp.client.LupaMcpClient.initialize", return_value={}),
            patch(
                "tummytime.lupa_mcp.client.LupaMcpClient.call_tool",
                side_effect=AssertionError("must not call MCP when under photos_min"),
            ),
            patch(
                "tummytime.lupa_mcp.upload.upload_images",
                side_effect=AssertionError("must not upload when under photos_min"),
            ),
        ):
            res = self.http.post(f"/api/lupa/babies/{baby_id}/album/export", expect_status=400)
        detail = res.json()["detail"].lower()
        assert "at least 24" in detail
        assert "images" in detail

    def test_album_export_uploads_and_finishes(self, tmp_path, monkeypatch) -> None:
        _client, baby_id = self._setup_registered_with_baby(tmp_path, monkeypatch)
        self._connect_lupa()
        from pathlib import Path

        from tummytime.lupa_mcp.upload import LocalImage, UploadStats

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

        def fake_upload(**kwargs: Any) -> tuple[str, UploadStats]:
            assert kwargs["album"] == "alb-1"
            assert kwargs["upload_ticket"] == "tick-1"
            assert "photos_min" not in kwargs
            assert len(kwargs["images"]) == 24
            return ("tick-1", UploadStats(uploaded=24))

        with (
            patch("tummytime.lupa_mcp.client.LupaMcpClient.initialize", return_value={}),
            patch(
                "tummytime.lupa_mcp.client.LupaMcpClient.call_tool",
                autospec=True,
                side_effect=fake_call_tool,
            ),
            patch(
                "tummytime.lupa_mcp.service.LupaMcpService._milestone_images",
                return_value=fake_images,
            ),
            patch("tummytime.lupa_mcp.upload.upload_images", side_effect=fake_upload),
        ):
            data = self.http.post(f"/api/lupa/babies/{baby_id}/album/export").json()
            assert data["ok"] is True
            assert data["album_id"] == "alb-1"
            assert data["uploaded"] == 24
            assert data["unique_photos"] == 24
            assert "padded" not in data
            assert data["open_url"] == "https://online-v3.lupa.co.il/photo-stack/alb-1"
            assert data["closed"] is True

    def test_service_begin_oauth_persists_pending(self, tmp_path, monkeypatch) -> None:
        self._setup_registered(tmp_path, monkeypatch)
        db = self.open_db()
        try:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            with patch("tummytime.lupa_mcp.oauth.register_public_client", return_value="cid"):
                out = LupaMcpService(db).begin_oauth(user.id)
            assert "authorize_url" in out
            assert out["redirect_uri"].endswith("/api/lupa/oauth/callback")
        finally:
            db.close()

    def test_resolve_client_id_loopback_uses_dcr(self) -> None:
        with patch(
            "tummytime.lupa_mcp.oauth.register_public_client", return_value="mcp-loopback"
        ) as reg:
            cid = lupa_oauth.resolve_client_id(
                "http://127.0.0.1:8088/api/lupa/oauth/callback"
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
            "tummytime.lupa_mcp.oauth.register_public_client",
            side_effect=httpx.HTTPStatusError(
                "Lupa DCR failed (400)",
                request=dcr_response.request,
                response=dcr_response,
            ),
        ):
            cid = lupa_oauth.resolve_client_id(
                "https://app.example.com/api/lupa/oauth/callback"
            )
        assert cid == "https://app.example.com/api/lupa/oauth/client-metadata"

    def test_resolve_client_id_public_https_uses_dcr_when_allowlisted(self) -> None:
        with patch(
            "tummytime.lupa_mcp.oauth.register_public_client",
            return_value="mcp-allowlisted",
        ) as reg:
            cid = lupa_oauth.resolve_client_id(
                "https://app.example.com/api/lupa/oauth/callback"
            )
        assert cid == "mcp-allowlisted"
        reg.assert_called_once()
