"""Declarative HTTP client for API tests (raft-style expect_status helpers).

Wraps FastAPI ``TestClient`` so call sites assert status in the request and
read JSON from a small response value — same shape as raft ``tests.shared.http``.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, TypeVar

from fastapi.testclient import TestClient
from httpx import Response
from pydantic import BaseModel

_BODY_SNIPPET = 200

T = TypeVar("T", bound=BaseModel)


def _json_payload(value: Any) -> Any:
    if isinstance(value, BaseModel):
        return value.model_dump(mode="json")
    return value


@dataclass(frozen=True)
class HttpResponse:
    """Response after an optional expected-status assert."""

    status: int
    body: str
    headers: Mapping[str, str]
    method: str
    url: str
    raw: Response

    def json(self) -> Any:
        return self.raw.json()

    def parse(self, model: type[T]) -> T:
        return model.model_validate(self.json())

    def parse_list(self, model: type[T]) -> list[T]:
        rows = self.json()
        if not isinstance(rows, list):
            raise AssertionError(f"expected JSON list, got {type(rows).__name__}")
        return [model.model_validate(row) for row in rows]


class HttpClient:
    """GET/POST/PATCH/PUT/DELETE with optional ``expect_status`` (default 200)."""

    def __init__(self, client: TestClient) -> None:
        self._client = client

    @property
    def raw(self) -> TestClient:
        """Underlying Starlette/FastAPI test client (cookies, files, etc.)."""
        return self._client

    def get(
        self,
        path: str,
        *,
        headers: Mapping[str, str] | None = None,
        params: Mapping[str, Any] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        return self.request(
            "GET",
            path,
            headers=headers,
            params=params,
            expect_status=expect_status,
        )

    def post(
        self,
        path: str,
        *,
        json: Any = None,
        data: Any = None,
        files: Any = None,
        headers: Mapping[str, str] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        return self.request(
            "POST",
            path,
            json=json,
            data=data,
            files=files,
            headers=headers,
            expect_status=expect_status,
        )

    def patch(
        self,
        path: str,
        *,
        json: Any = None,
        headers: Mapping[str, str] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        return self.request(
            "PATCH",
            path,
            json=json,
            headers=headers,
            expect_status=expect_status,
        )

    def put(
        self,
        path: str,
        *,
        json: Any = None,
        files: Any = None,
        headers: Mapping[str, str] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        return self.request(
            "PUT",
            path,
            json=json,
            files=files,
            headers=headers,
            expect_status=expect_status,
        )

    def delete(
        self,
        path: str,
        *,
        headers: Mapping[str, str] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        return self.request(
            "DELETE",
            path,
            headers=headers,
            expect_status=expect_status,
        )

    def request(
        self,
        method: str,
        path: str,
        *,
        json: Any = None,
        data: Any = None,
        files: Any = None,
        headers: Mapping[str, str] | None = None,
        params: Mapping[str, Any] | None = None,
        expect_status: int | None = 200,
    ) -> HttpResponse:
        verb = method.upper()
        raw = self._client.request(
            verb,
            path,
            json=_json_payload(json),
            data=data,
            files=files,
            headers=dict(headers) if headers else None,
            params=params,
        )
        resp = self._response(verb, path, raw)
        self._assert_status(resp, expect_status)
        return resp

    @staticmethod
    def _assert_status(resp: HttpResponse, expect_status: int | None) -> None:
        if expect_status is None or resp.status == expect_status:
            return
        snippet = resp.body[:_BODY_SNIPPET].replace("\n", " ")
        raise AssertionError(
            f"{resp.method} {resp.url}: expected status {expect_status}, "
            f"got {resp.status}; body={snippet!r}"
        )

    @staticmethod
    def _response(method: str, path: str, raw: Response) -> HttpResponse:
        # Keep httpx/Starlette Headers (case-insensitive); do not flatten to dict.
        return HttpResponse(
            status=raw.status_code,
            body=raw.text,
            headers=raw.headers,
            method=method,
            url=str(raw.url) if getattr(raw, "url", None) else path,
            raw=raw,
        )
