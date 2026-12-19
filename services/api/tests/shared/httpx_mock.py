"""Patch ``httpx.Client`` so gateway tests never leave the process."""

from collections.abc import Callable
from typing import Any, Self
from unittest.mock import patch

import httpx


class HttpxClientPatch:
    """Force ``httpx.Client`` in ``module`` onto a MockTransport handler."""

    def __init__(self, module: str, handler: Callable[[httpx.Request], httpx.Response]) -> None:
        self._module = module
        self._handler = handler
        self._real = httpx.Client
        self._patch: Any = None

    def __enter__(self) -> Self:
        real = self._real
        handler = self._handler

        def factory(*args: Any, **kwargs: Any) -> httpx.Client:
            kwargs = dict(kwargs)
            kwargs["transport"] = httpx.MockTransport(handler)
            return real(*args, **kwargs)

        self._patch = patch(f"{self._module}.httpx.Client", side_effect=factory)
        self._patch.start()
        return self

    def __exit__(self, *_exc: object) -> None:
        if self._patch is not None:
            self._patch.stop()
