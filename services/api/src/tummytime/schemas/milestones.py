from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

MilestoneKind = Literal["developmental", "memory"]


class AlbumPhotoSummaryOut(BaseModel):
    milestone_count: int
    image_count: int


class AlbumExportOptionOut(BaseModel):
    type_id: str
    label: str
    kind: str
    requires_lupa_oauth: bool
    requires_pages: bool


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    kind: MilestoneKind | None = None
    catalog_key: str | None = None
    achieved_at: date | None = None
    notes: str | None = None


class MilestoneUpdate(BaseModel):
    title: str | None = None
    achieved_at: date | None = None
    notes: str | None = None
    # Null clears a parent override (auto layout). Omit to leave unchanged.
    album_layout: str | None = None


class MilestoneMediaOut(BaseModel):
    id: int
    milestone_id: int
    content_type: str
    original_filename: str | None
    content_url: str
    # Preview JPEG for image media; null for video/audio or when unavailable.
    thumb_url: str | None = None
    taken_at: datetime | None = None
    width: int | None = None
    height: int | None = None
    sort_index: int = 0
    include_in_album: bool = True
    created_at: datetime


class MediaReorderIn(BaseModel):
    media_ids: list[int]


class MilestoneMediaUpdate(BaseModel):
    include_in_album: bool | None = None


class MilestoneOut(BaseModel):
    id: int
    baby_id: int
    kind: MilestoneKind = "developmental"
    catalog_key: str | None
    title: str
    achieved_at: date | None
    notes: str | None
    album_layout: str | None = None
    media: list[MilestoneMediaOut] = []


class TipOut(BaseModel):
    id: int
    key: str
    days_from: int
    days_to: int
    title: str
    body: str


class CatalogMilestoneOut(BaseModel):
    key: str
    category: str
    title_en: str
    title_he: str
    typical_days_from: int
    typical_days_to: int
