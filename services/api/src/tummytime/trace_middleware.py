"""ASGI middleware: one :class:`TraceContext` per HTTP request."""

from __future__ import annotations

from starlette.types import ASGIApp, Receive, Scope, Send

from tummytime.trace import TraceContext

REQUEST_ID_HEADER = b"x-request-id"


def _header_value(scope: Scope, name: bytes) -> str | None:
    for key, value in scope.get("headers") or []:
        if key == name:
            text = value.decode("latin-1").strip()
            return text or None
    return None


class TraceContextMiddleware:
    """Enter :class:`TraceContext` for each HTTP request; echo ``X-Request-ID``.

    Incoming ``X-Request-ID`` (if present) is recorded as the Raft-style parent
    branch id; the request still gets a fresh child tid for local correlation.
    """

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        parent = _header_value(scope, REQUEST_ID_HEADER)
        with TraceContext(parent_tid=parent) as tid:
            tid_bytes = tid.encode("ascii")

            async def send_with_tid(message: dict) -> None:
                if message["type"] == "http.response.start":
                    headers = list(message.get("headers") or [])
                    # Prefer our scoped tid; drop any prior request-id set downstream.
                    headers = [(k, v) for k, v in headers if k != REQUEST_ID_HEADER]
                    headers.append((REQUEST_ID_HEADER, tid_bytes))
                    message = {**message, "headers": headers}
                await send(message)

            await self.app(scope, receive, send_with_tid)
