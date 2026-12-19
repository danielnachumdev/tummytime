"""Lupa OAuth callback/tools/status error paths."""

from datetime import UTC, datetime, timedelta
from unittest.mock import patch

import pytest

from tests.unit.album.base import AlbumTestCase
from tummytime.config import get_settings
from tummytime.db.models import LupaOAuthConnection, LupaOAuthPending, User
from tummytime.gateways.lupa_mcp import LupaMcpError
from tummytime.integrations.lupa.mcp.oauth_client import LupaOAuthClient
from tummytime.integrations.lupa.mcp.service import LupaMcpService
from tummytime.integrations.lupa.mcp.token_cipher import LupaTokenCipher
from tummytime.schemas import LupaStatusOut


class TestLupaOauthApi(AlbumTestCase):
    def test_callback_error_and_missing_code(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        err = self.http.raw.get(
            "/api/v1/lupa/oauth/callback",
            params={"error": "access_denied"},
            follow_redirects=False,
        )
        assert err.status_code == 302
        assert "lupa=error" in err.headers["location"]
        missing = self.http.raw.get("/api/v1/lupa/oauth/callback", follow_redirects=False)
        assert missing.status_code == 302
        assert "missing_code" in missing.headers["location"]
        unknown = self.http.raw.get(
            "/api/v1/lupa/oauth/callback",
            params={"code": "x", "state": "nope"},
            follow_redirects=False,
        )
        assert unknown.status_code == 302
        assert "lupa=error" in unknown.headers["location"]

    def test_tools_require_connection_and_list_names(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        denied = self.http.get("/api/v1/lupa/tools", expect_status=400)
        assert "not connected" in str(denied.json()["detail"]).lower()
        self._connect()
        with patch(
            "tummytime.gateways.lupa_mcp.LupaMcpGateway.list_tools",
            return_value=[{"name": "start_album"}, {"skip": True}, "nope"],
        ):
            body = self.http.get("/api/v1/lupa/tools").json()
        assert body["tools"] == ["start_album"]
        with patch(
            "tummytime.gateways.lupa_mcp.LupaMcpGateway.list_tools",
            side_effect=LupaMcpError("remote down"),
        ):
            self.http.get("/api/v1/lupa/tools", expect_status=400)

    def test_oauth_client_helpers_and_expired_state(self, tmp_path, monkeypatch) -> None:
        monkeypatch.setenv("LUPA_OAUTH_CLIENT_ID", "preset-client")
        get_settings.cache_clear()
        assert (
            LupaOAuthClient().resolve_client_id("http://127.0.0.1:8088/api/v1/lupa/oauth/callback")
            == "preset-client"
        )
        monkeypatch.delenv("LUPA_OAUTH_CLIENT_ID", raising=False)
        get_settings.cache_clear()
        with pytest.raises(RuntimeError, match="CIMD"):
            LupaOAuthClient().client_metadata_document_url("not-a-url")
        self.boot_registered(tmp_path, monkeypatch)
        with self.db_session() as db:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            db.add(
                LupaOAuthPending(
                    user_id=user.id,
                    state="expired-state",
                    code_verifier="v",
                    client_id="c",
                    redirect_uri="http://127.0.0.1:8088/api/v1/lupa/oauth/callback",
                    expires_at=datetime.now(UTC) - timedelta(minutes=1),
                )
            )
            db.commit()
            with pytest.raises(ValueError, match="expired"):
                LupaMcpService(db).complete_oauth(state="expired-state", code="abc")
            LupaMcpService(db).disconnect(user.id)
            status = LupaMcpService(db).connection_status(user.id)
            assert status["connected"] is False
        connected = self.http.get("/api/v1/lupa/status").parse(LupaStatusOut)
        assert connected.connected is False

    def _connect(self) -> None:
        with self.db_session() as db:
            user = db.query(User).filter(User.email == "parent@example.com").one()
            db.add(
                LupaOAuthConnection(
                    user_id=user.id,
                    client_id="client-demo",
                    access_token_enc=LupaTokenCipher().seal("access-token"),
                    refresh_token_enc=LupaTokenCipher().seal("refresh-token"),
                    expires_at=datetime.now(UTC) + timedelta(hours=2),
                )
            )
            db.commit()
