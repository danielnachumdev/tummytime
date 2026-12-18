"""Authentication-layer helpers (anonymous / bad Bearer → 401)."""

from __future__ import annotations

from typing import Any

from tests.shared.http import HttpClient


def anon_http(api: Any) -> HttpClient:
    """Fresh cookie-less client against the already-bound DB."""
    return api.http_for(api.fresh_client())


def assert_requires_auth(
    api: Any,
    method: str,
    path: str,
    *,
    expect_status: int = 401,
    **request_kwargs: Any,
) -> None:
    """Anonymous request must be rejected with ``expect_status`` (default 401)."""
    anon_http(api).request(method, path, expect_status=expect_status, **request_kwargs)


def assert_public(
    api: Any,
    method: str,
    path: str,
    **request_kwargs: Any,
) -> None:
    """Anonymous request must not receive 401 (route is public or optional-auth)."""
    resp = anon_http(api).request(method, path, expect_status=None, **request_kwargs)
    if resp.status == 401:
        raise AssertionError(f"{method} {path}: expected public/optional, got 401")


def assert_bad_bearer_rejected(
    api: Any,
    method: str,
    path: str,
    *,
    expect_status: int = 401,
    token: str = "tt_not_a_real_token",
    **request_kwargs: Any,
) -> None:
    """Garbage Bearer token must not authenticate."""
    api.bearer_http(token).request(method, path, expect_status=expect_status, **request_kwargs)
