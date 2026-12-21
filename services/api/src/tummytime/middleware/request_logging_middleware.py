"""ASGI middleware: one access-log line per HTTP request (with tid via logging)."""

import logging
import time

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .access_log_path import AccessLogPath

logger = logging.getLogger("tummytime.access")
_access_log_path = AccessLogPath()

_HEALTH_PATHS = frozenset({"/api/health", "/api/v1/health"})


class RequestLoggingMiddleware:
    """Log ``METHOD path → status duration_ms`` after each HTTP response starts."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = scope.get("method", "?")
        path = _access_log_path.redact(str(scope.get("path", "?")))
        started = time.perf_counter()
        status_code = 500

        async def send_logged(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = int(message.get("status", 500))
            await send(message)

        try:
            await self.app(scope, receive, send_logged)
        finally:
            duration_ms = (time.perf_counter() - started) * 1000.0
            level = logging.DEBUG if path in _HEALTH_PATHS else logging.INFO
            logger.log(
                level,
                "%s %s → %s %.1fms",
                method,
                path,
                status_code,
                duration_ms,
            )
