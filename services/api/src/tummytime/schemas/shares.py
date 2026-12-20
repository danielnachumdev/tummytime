from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from .care import WrappedReportOut


class ShareCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    expires_at: datetime | None = None
    lang: Literal["en", "he"] | None = None


class ShareOut(BaseModel):
    id: int
    baby_id: int
    kind: str
    resource_key: str | None
    name: str
    token_prefix: str
    expires_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime
    active: bool


class ShareCreatedOut(ShareOut):
    token: str
    share_path: str


class PublicCelebrationShareOut(BaseModel):
    share_name: str
    celebration_key: str
    report: WrappedReportOut
