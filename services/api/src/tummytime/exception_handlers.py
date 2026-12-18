"""Global FastAPI exception handlers (catch-all after intentional HTTPException)."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("tummytime.errors")


def register_exception_handlers(app: FastAPI) -> None:
    """Attach handlers that leave HTTPException alone and log unexpected errors."""

    @app.exception_handler(Exception)
    async def unhandled_exception(request: Request, exc: Exception) -> JSONResponse:
        if isinstance(exc, StarletteHTTPException):
            # Should not reach here (Starlette handles these), but be safe.
            return JSONResponse(
                status_code=exc.status_code,
                content={"detail": exc.detail},
            )
        logger.exception(
            "Unhandled error %s %s",
            request.method,
            request.url.path,
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error"},
        )
