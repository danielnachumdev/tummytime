"""Lupa MCP OAuth + status routes (mocked remote HTTP)."""

from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import patch

from fastapi.testclient import TestClient

from tests.helpers import ApiTestCase
from tummytime.lupa_mcp import crypto
from tummytime.lupa_mcp.service import LupaMcpService, _dig_str, _unwrap_tool_result
from tummytime.models import LupaOAuthConnection, User


def _connect_lupa(client: TestClient) -> None:
    from tummytime.config import get_settings
    from tummytime.db import database

    get_settings.cache_clear()
    db = database.SessionLocal()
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


class TestLupaMcp(ApiTestCase):
    def boot_lupa_client(self, tmp_path, monkeypatch):
        return self.boot_client(
            tmp_path,
            monkeypatch,
            token_pepper="test-pepper-lupa-mcp",
            extra_env={"CORS_ORIGINS": "http://127.0.0.1:8088"},
        )

    def register_lupa_parent(self, client) -> None:
        self.register_parent(client, password="password123")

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
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
        res = client.get("/api/lupa/status")
        assert res.status_code == 200
        assert res.json()["connected"] is False

    def test_oauth_start_and_callback(self, tmp_path, monkeypatch) -> None:
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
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
            start = client.post("/api/lupa/oauth/start")
            assert start.status_code == 200, start.text
            body = start.json()
            assert "authorize_url" in body
            assert "client_id=client-demo" in body["authorize_url"]
            assert "resource=https%3A%2F%2Fmcp.lupa.co.il%2Fmcp" in body["authorize_url"]
            assert body["redirect_uri"].endswith("/api/lupa/oauth/callback")
            from tummytime.db import database
            from tummytime.models import LupaOAuthPending

            db = database.SessionLocal()
            try:
                pending = db.query(LupaOAuthPending).one()
                state = pending.state
            finally:
                db.close()
            cb = client.get(
                "/api/lupa/oauth/callback",
                params={"code": "auth-code", "state": state},
                follow_redirects=False,
            )
            assert cb.status_code == 302
            assert "/settings?lupa=connected" in cb.headers["location"]
        status = client.get("/api/lupa/status")
        assert status.status_code == 200
        assert status.json()["connected"] is True
        disconnect = client.post("/api/lupa/oauth/disconnect")
        assert disconnect.status_code == 200
        assert client.get("/api/lupa/status").json()["connected"] is False

    def test_album_export_requires_connection(self, tmp_path, monkeypatch) -> None:
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
        baby = client.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": "2026-01-01", "sex": "female"}
        )
        assert baby.status_code == 200
        baby_id = baby.json()["id"]
        res = client.post(f"/api/lupa/babies/{baby_id}/album/export")
        assert res.status_code == 400
        assert "not connected" in res.json()["detail"].lower()

    def test_album_export_rejects_below_photos_min(self, tmp_path, monkeypatch) -> None:
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
        baby = client.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": "2026-01-01", "sex": "female"}
        )
        baby_id = baby.json()["id"]
        milestone = client.post(
            f"/api/babies/{baby_id}/milestones",
            json={
                "catalog_key": "social_smile",
                "title": "Social smile",
                "achieved_at": "2026-02-01",
            },
        )
        assert milestone.status_code == 200, milestone.text
        mid = milestone.json()["id"]
        jpeg = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
        media = client.post(
            f"/api/babies/{baby_id}/milestones/{mid}/media",
            files={"file": ("demo.jpg", jpeg, "image/jpeg")},
        )
        assert media.status_code == 200, media.text
        _connect_lupa(client)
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
            res = client.post(f"/api/lupa/babies/{baby_id}/album/export")
        assert res.status_code == 400, res.text
        detail = res.json()["detail"].lower()
        assert "at least 24" in detail
        assert "images" in detail

    def test_album_export_uploads_and_finishes(self, tmp_path, monkeypatch) -> None:
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
        baby = client.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": "2026-01-01", "sex": "female"}
        )
        baby_id = baby.json()["id"]
        _connect_lupa(client)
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
            res = client.post(f"/api/lupa/babies/{baby_id}/album/export")
            assert res.status_code == 200, res.text
            data = res.json()
            assert data["ok"] is True
            assert data["album_id"] == "alb-1"
            assert data["uploaded"] == 24
            assert data["unique_photos"] == 24
            assert "padded" not in data
            assert data["open_url"] == "https://online-v3.lupa.co.il/photo-stack/alb-1"
            assert data["closed"] is True

    def test_service_begin_oauth_persists_pending(self, tmp_path, monkeypatch) -> None:
        client = self.boot_lupa_client(tmp_path, monkeypatch)
        self.register_lupa_parent(client)
        from tummytime.db import database

        db = database.SessionLocal()
        try:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            with patch("tummytime.lupa_mcp.oauth.register_public_client", return_value="cid"):
                out = LupaMcpService(db).begin_oauth(user.id)
            assert "authorize_url" in out
            assert out["redirect_uri"].endswith("/api/lupa/oauth/callback")
        finally:
            db.close()
