"""Authorization-layer helpers (cross-family, token roles, admin gates)."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from tests.shared.http import HttpClient
from tummytime.schemas import ApiTokenCreatedOut, RoleOut


def assert_status(
    http: HttpClient,
    method: str,
    path: str,
    *,
    expect_status: int,
    **request_kwargs: Any,
) -> None:
    http.request(method, path, expect_status=expect_status, **request_kwargs)


def assert_forbidden(
    http: HttpClient,
    method: str,
    path: str,
    **request_kwargs: Any,
) -> None:
    assert_status(http, method, path, expect_status=403, **request_kwargs)


def assert_not_found(
    http: HttpClient,
    method: str,
    path: str,
    **request_kwargs: Any,
) -> None:
    assert_status(http, method, path, expect_status=404, **request_kwargs)


@contextmanager
def as_other_family(
    api: Any,
    *,
    email: str = "other-family@example.com",
    password: str | None = None,
    display_name: str = "Other Parent",
    family_name: str = "Other Family",
    baby_name: str = "Other Baby",
) -> Iterator[int]:
    """Yield another family's baby id while switching the default cookie jar."""
    with api.other_family(
        email=email,
        password=password,
        display_name=display_name,
        family_name=family_name,
        baby_name=baby_name,
    ) as baby_id:
        yield baby_id


def token_role_id(api: Any, name: str) -> int:
    roles = api.http.get("/api/v1/tokens/roles").parse_list(RoleOut)
    return next(r.id for r in roles if r.name == name)


def mint_named_token(
    api: Any,
    *,
    name: str = "agent",
    role_name: str | None = None,
) -> ApiTokenCreatedOut:
    payload: dict[str, str | int] = {"name": name}
    if role_name is not None:
        payload["role_id"] = token_role_id(api, role_name)
    return api.http.post("/api/v1/tokens", json=payload, expect_status=201).parse(
        ApiTokenCreatedOut
    )


def as_bearer_role(api: Any, role_name: str | None, *, token_name: str = "agent") -> HttpClient:
    """Mint a token (optional downscope role) and return a Bearer HttpClient."""
    minted = mint_named_token(api, name=token_name, role_name=role_name)
    return api.bearer_http(minted.token)
