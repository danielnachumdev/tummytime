from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from .milestones import MilestoneOut


class AlbumShareCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    expires_at: datetime | None = None
    lang: Literal["en", "he"] | None = None


class AlbumShareOut(BaseModel):
    id: int
    baby_id: int
    name: str
    token_prefix: str
    expires_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime
    active: bool


class AlbumShareCreatedOut(AlbumShareOut):
    token: str
    share_path: str


class PublicAlbumShareBabyOut(BaseModel):
    id: int
    name: str
    name_en: str | None = None
    name_he: str | None = None
    birth_date: date
    sex: str | None = None
    avatar_url: str | None = None


class PublicAlbumShareOut(BaseModel):
    share_name: str
    baby: PublicAlbumShareBabyOut
    milestones: list[MilestoneOut]
