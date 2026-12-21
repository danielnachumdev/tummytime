"""Global FastAPI exception handlers (catch-all after intentional HTTPException)."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError, ResponseValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from ..middleware.access_log_path import AccessLogPath
from .validation_error import ValidationErrorResponse

logger = logging.getLogger("tummytime.errors")
_access_log_path = AccessLogPath()


def _safe_path(request: Request) -> str:
    return _access_log_path.redact(request.url.path)


def register_exception_handlers(app: FastAPI) -> None:
    """Attach handlers that leave HTTPException alone and hide submitted values."""

    @app.exception_handler(RequestValidationError)
    async def request_validation_error(
        _request: Request, _exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(status_code=422, content=ValidationErrorResponse().payload())

    @app.exception_handler(ResponseValidationError)
    async def response_validation_error(
        request: Request, exc: ResponseValidationError
    ) -> JSONResponse:
        logger.error(
            "Response validation failed %s %s",
            request.method,
            _safe_path(request),
            exc_info=exc,
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error"},
        )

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
            _safe_path(request),
        )
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal server error"},
        )
