"""Request-scoped TraceContext via ASGI middleware."""

from __future__ import annotations

import logging
import re
from io import StringIO

from fastapi import FastAPI
from fastapi.testclient import TestClient

from tummytime.logging_config import TraceIdFilter
from tummytime.main import create_app
from tummytime.trace import TraceContext
from tummytime.trace_middleware import TraceContextMiddleware

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


def test_health_response_includes_request_id() -> None:
    client = TestClient(create_app())
    res = client.get("/api/health")
    assert res.status_code == 200
    tid = res.headers.get("x-request-id")
    assert tid is not None
    assert _UUID_RE.match(tid)


def test_request_logs_share_response_tid() -> None:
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
        client = TestClient(app)
        res = client.get("/probe")
    finally:
        log.handlers.clear()

    assert res.status_code == 200
    tid = res.headers["x-request-id"]
    assert res.json()["tid"] == tid
    assert f"{tid} probe-inside-request" in stream.getvalue()
