"""Lupa MCP gateway, upload, payload, and format helpers (mocked HTTP)."""

from pathlib import Path
from unittest.mock import patch

import httpx
import pytest

from tests.shared.httpx_mock import HttpxClientPatch
from tests.shared.media import PNG_1X1
from tests.unit.album.base import AlbumTestCase
from tummytime.gateways.lupa_mcp import LupaMcpError, LupaMcpGateway
from tummytime.integrations.lupa.mcp.format_picker import LupaFormatPicker
from tummytime.integrations.lupa.mcp.photo_upload import LocalImage, LupaPhotoUploader
from tummytime.integrations.lupa.mcp.tool_payload import LupaToolPayload


class TestLupaGatewayApi(AlbumTestCase):
    def test_initialize_reuses_session_and_lists_tools(self) -> None:
        calls: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            payload = request.read()
            calls.append(payload.decode())
            if b"notifications/initialized" in payload:
                return httpx.Response(202)
            if b"tools/list" in payload:
                assert request.headers.get("mcp-session-id") == "sess-1"
                return httpx.Response(
                    200,
                    json={"jsonrpc": "2.0", "id": 2, "result": {"tools": [{"name": "start_album"}]}},
                )
            return httpx.Response(
                200,
                json={"jsonrpc": "2.0", "id": 1, "result": {"ok": True}},
                headers={"mcp-session-id": "sess-1"},
            )

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", handler):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client.initialize()
            tools = client.list_tools()
        assert tools == [{"name": "start_album"}]
        assert any("initialize" in call for call in calls)

    def test_sse_rpc_error_and_http_failures(self) -> None:
        def sse(_request: httpx.Request) -> httpx.Response:
            body = 'data: not-json\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n'
            return httpx.Response(200, text=body, headers={"content-type": "text/event-stream"})

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", sse):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp/")
            client._initialized = True
            assert client.call_tool("ping") == {"ok": True}

        def unauthorized(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(401, text="nope")

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", unauthorized):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="unauthorized"):
                client.call_tool("ping")

        def http_error(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(500, text="boom")

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", http_error):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="HTTP 500"):
                client.call_tool("ping")

    def test_parse_errors_and_rpc_payload(self) -> None:
        def bad_json(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, text="not-json")

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", bad_json):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="non-JSON"):
                client.call_tool("ping")

        def not_dict(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, json=["nope"])

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", not_dict):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="unexpected"):
                client.call_tool("ping")

        def rpc_error(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "error": {"message": "denied", "data": {"request_id": "r1"}},
                },
            )

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", rpc_error):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="denied") as caught:
                client.call_tool("ping")
            assert caught.value.request_id == "r1"

        def empty_sse(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200, text="data: [DONE]\n", headers={"content-type": "text/event-stream"}
            )

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", empty_sse):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            client._initialized = True
            with pytest.raises(LupaMcpError, match="empty SSE"):
                client.call_tool("ping")

    def test_list_tools_non_list_and_notify_error(self) -> None:
        def handler(request: httpx.Request) -> httpx.Response:
            payload = request.read()
            if b"tools/list" in payload:
                return httpx.Response(200, json={"jsonrpc": "2.0", "id": 2, "result": "x"})
            return httpx.Response(200, json={"jsonrpc": "2.0", "id": 1, "result": {}})

        with HttpxClientPatch("tummytime.gateways.lupa_mcp", handler):
            client = LupaMcpGateway("tok", mcp_url="https://mcp.example.com/mcp")
            with patch.object(client, "_notify", side_effect=LupaMcpError("nack")):
                client.initialize()
            assert client.list_tools() == []


class TestLupaUploadApi(AlbumTestCase):
    def test_upload_skips_missing_and_sets_folder(self, tmp_path: Path) -> None:
        photo = tmp_path / "demo.png"
        photo.write_bytes(PNG_1X1)
        missing = tmp_path / "gone.png"
        seen: list[str] = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(str(request.url))
            if str(request.url).endswith("/folder-name"):
                return httpx.Response(200, json={"ok": True})
            return httpx.Response(200, json={"ok": True})

        images = [
            LocalImage(path=photo, content_type="", filename="demo.png"),
            LocalImage(path=missing, content_type="image/png", filename="gone.png"),
        ]
        with HttpxClientPatch("tummytime.integrations.lupa.mcp.photo_upload", handler):
            ticket, stats = LupaPhotoUploader().upload(
                album="alb",
                upload_ticket="t1",
                images=images,
                folder_name="Demo Baby",
            )
        assert ticket == "t1"
        assert stats.uploaded == 1
        assert stats.skipped == 1
        assert any(url.endswith("/folder-name") for url in seen)

    def test_upload_retries_refresh_and_records_http_error(self, tmp_path: Path) -> None:
        photo = tmp_path / "demo.png"
        photo.write_bytes(PNG_1X1)
        attempts = {"n": 0}

        def handler(_request: httpx.Request) -> httpx.Response:
            attempts["n"] += 1
            if attempts["n"] == 1:
                return httpx.Response(401, text="expired")
            if attempts["n"] == 2:
                return httpx.Response(503, text="busy")
            return httpx.Response(400, text="bad")

        with HttpxClientPatch("tummytime.integrations.lupa.mcp.photo_upload", handler):
            _ticket, stats = LupaPhotoUploader().upload(
                album="alb",
                upload_ticket="old",
                images=[LocalImage(path=photo, content_type="image/png", filename="demo.png")],
                refresh_ticket=lambda: "new",
            )
        assert stats.uploaded == 0
        assert stats.skipped == 1
        assert stats.errors and "upload failed" in stats.errors[0]


class TestLupaPayloadApi(AlbumTestCase):
    def test_unwrap_dig_list_and_closed(self) -> None:
        payload = LupaToolPayload()
        assert payload.unwrap("plain") == "plain"
        assert payload.unwrap({"structuredContent": {"id": "a"}}) == {"id": "a"}
        assert payload.unwrap({"content": [{"json": {"k": 1}}]}) == {"k": 1}
        joined = payload.unwrap(
            {"content": [{"type": "text", "text": "one"}, {"type": "text", "text": "two"}]}
        )
        assert joined == {"text": "one\ntwo"}
        assert payload.unwrap({"content": [{"type": "text", "text": "not-json"}]}) == {
            "text": "not-json"
        }
        assert payload.dig_str(["skip", {"id": "z"}], ("id",)) == "z"
        assert payload.dig_str(12, ("id",)) is None
        assert payload.as_list({"formats": [1]}) == [1]
        assert payload.as_list("x") == []
        assert payload.album_is_closed("READY", None) is True
        assert payload.album_is_closed(None, {"status": {"text": "GENERATING"}}) is True
        assert payload.album_is_closed("open", None) is False
        nested = {"data": "album-raw"}
        assert payload.dig_str(nested, ("data",)) == "album-raw"

    def test_format_picker_nested_and_empty(self) -> None:
        picker = LupaFormatPicker()
        nested = {
            "formats": [
                {
                    "format": "Classic Plus",
                    "covers": [
                        {
                            "cover_id": "c1",
                            "densities": [
                                {"density": "magazine", "imageMin": 1, "imageMax": 10},
                                {"density": "single", "imageMin": 1, "imageMax": 40},
                            ],
                        }
                    ],
                }
            ]
        }
        picked = picker.pick_format(nested, format_hint="classic", photo_count=24)
        assert picked["cover_id"] == "c1"
        assert picked["density"] == "single"
        assert picker.pick_format([], format_hint="classic", photo_count=1) == {}
        assert picker.pick_theme([]) == {}
        assert picker.pick_theme([{"theme_id": "t1"}]) == {"theme": "t1"}
        flat = [{"cover_id": "c2", "density": "single", "format": "other"}]
        assert picker.pick_format(flat, format_hint="classic", photo_count=99)["cover_id"] == "c2"
        assert picker.format_candidates({"formats": "nope"}) == []
        assert picker.pick_theme([{"name": "plain"}]) == {"theme": "plain"}
        assert picker.pick_theme(["x"]) == {}
