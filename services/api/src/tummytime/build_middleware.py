"""ASGI middleware: ``X-Tummytime-Build`` on every HTTP response."""

from __future__ import annotations

from typing import Optional

from starlette.types import ASGIApp, Receive, Scope, Send

from tummytime.build_id import resolve_build_id

BUILD_HEADER = b"x-tummytime-build"


class BuildIdMiddleware:
    """Echo the deploy build id so a tab on an older SPA bundle can reload."""

    def __init__(self, app: ASGIApp, build_id: Optional[str] = None) -> None:
        self.app = app
        self._build_id = build_id

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        build_id = self._build_id if scope["type"] == "http" else None
        if not build_id:
            await self.app(scope, receive, send)
            return
        value = build_id.encode("ascii")

        async def send_with_build(message: dict) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers") or [])
                headers.append((BUILD_HEADER, value))
                message = {**message, "headers": headers}
            await send(message)

        await self.app(scope, receive, send_with_build)


def build_id_from_settings(settings) -> Optional[str]:
    return resolve_build_id(env_value=getattr(settings, "tummytime_build_id", "") or "")
