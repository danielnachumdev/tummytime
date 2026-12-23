from typing import Any

from pydantic import BaseModel


class ErrorBody(BaseModel):
    """FastAPI HTTPException / request-validation error payload."""

    detail: Any


class StatusOkOut(BaseModel):
    status: str = "ok"


class HealthOut(BaseModel):
    status: str
    version: str
    build_id: str | None = None


class SiteInfoOut(BaseModel):
    operator_name: str | None = None
    contact_email: str | None = None


class VersionStatusOut(BaseModel):
    version: str
    latest_version: str | None = None
    update_available: bool = False
    release_url: str | None = None
    terms_version: str
