"""Minimal Streamable-HTTP MCP JSON-RPC client for Lupa's remote server."""

from __future__ import annotations

import json
import logging
from typing import Any

import httpx

from tummytime.config import get_settings

logger = logging.getLogger(__name__)


class LupaMcpError(RuntimeError):
    def __init__(self, message: str, *, request_id: str | None = None, payload: Any = None):
        super().__init__(message)
        self.request_id = request_id
        self.payload = payload


class LupaMcpClient:
    """Call Lupa MCP tools with a Bearer access token.

    Speaks JSON-RPC over Streamable HTTP. Session id from ``Mcp-Session-Id`` is
    reused across calls when the server returns one.
    """

    def __init__(self, access_token: str, *, mcp_url: str | None = None) -> None:
        settings = get_settings()
        self._token = access_token
        self._url = (mcp_url or settings.lupa_mcp_url).rstrip("/")
        self._session_id: str | None = None
        self._initialized = False
        self._next_id = 1

    def _headers(self) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {self._token}",
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
        }
        if self._session_id:
            headers["Mcp-Session-Id"] = self._session_id
        return headers

    def _parse_body(self, res: httpx.Response) -> dict[str, Any]:
        sid = res.headers.get("mcp-session-id") or res.headers.get("Mcp-Session-Id")
        if sid:
            self._session_id = sid
        ctype = res.headers.get("content-type", "")
        text = res.text
        if "text/event-stream" in ctype:
            # Take the last JSON data: line from the SSE stream.
            payload: dict[str, Any] | None = None
            for line in text.splitlines():
                if line.startswith("data:"):
                    chunk = line[5:].strip()
                    if not chunk or chunk == "[DONE]":
                        continue
                    try:
                        payload = json.loads(chunk)
                    except json.JSONDecodeError:
                        continue
            if payload is None:
                raise LupaMcpError("empty SSE MCP response", payload=text[:500])
            return payload
        try:
            data = res.json()
        except json.JSONDecodeError as exc:
            raise LupaMcpError(
                f"non-JSON MCP response ({res.status_code})",
                payload=text[:500],
            ) from exc
        if not isinstance(data, dict):
            raise LupaMcpError("unexpected MCP JSON shape", payload=data)
        return data

    def _rpc(self, method: str, params: dict[str, Any] | None = None) -> Any:
        req_id = self._next_id
        self._next_id += 1
        body: dict[str, Any] = {
            "jsonrpc": "2.0",
            "id": req_id,
            "method": method,
        }
        if params is not None:
            body["params"] = params
        with httpx.Client(timeout=httpx.Timeout(30.0, read=120.0)) as client:
            res = client.post(self._url, headers=self._headers(), json=body)
        if res.status_code == 401:
            raise LupaMcpError("Lupa MCP unauthorized (token expired or revoked)")
        if res.status_code >= 400:
            raise LupaMcpError(
                f"Lupa MCP HTTP {res.status_code}",
                payload=res.text[:500],
            )
        data = self._parse_body(res)
        if "error" in data:
            err = data["error"]
            msg = err.get("message") if isinstance(err, dict) else str(err)
            rid = None
            if isinstance(err, dict):
                rid = err.get("data", {}).get("request_id") if isinstance(err.get("data"), dict) else None
            raise LupaMcpError(str(msg), request_id=rid, payload=err)
        return data.get("result")

    def initialize(self) -> Any:
        result = self._rpc(
            "initialize",
            {
                "protocolVersion": "2025-03-26",
                "capabilities": {},
                "clientInfo": {"name": "tummytime", "version": "0.1"},
            },
        )
        # Spec: client should send notifications/initialized after initialize.
        try:
            self._notify("notifications/initialized")
        except LupaMcpError:
            logger.debug("notifications/initialized not acknowledged", exc_info=True)
        self._initialized = True
        return result

    def _notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        body: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            body["params"] = params
        with httpx.Client(timeout=30.0) as client:
            client.post(self._url, headers=self._headers(), json=body)

    def list_tools(self) -> list[dict[str, Any]]:
        self.ensure_ready()
        result = self._rpc("tools/list")
        tools = result.get("tools") if isinstance(result, dict) else None
        return tools if isinstance(tools, list) else []

    def call_tool(self, name: str, arguments: dict[str, Any] | None = None) -> Any:
        self.ensure_ready()
        result = self._rpc(
            "tools/call",
            {"name": name, "arguments": arguments or {}},
        )
        return result

    def ensure_ready(self) -> None:
        if not self._initialized:
            self.initialize()
