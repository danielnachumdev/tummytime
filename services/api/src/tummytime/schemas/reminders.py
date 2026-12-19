from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class ReminderRuleCreate(BaseModel):
    kind: Literal[
        "feed_gap",
        "diaper_gap",
        "daily_tip",
        "measurement_cadence",
        "custom",
    ]
    baby_id: int | None = None
    enabled: bool = True
    threshold_hours: float | None = None
    cadence_days: int | None = None
    quiet_hours_start: int | None = Field(default=None, ge=0, le=23)
    quiet_hours_end: int | None = Field(default=None, ge=0, le=23)
    custom_title: str | None = None
    custom_body: str | None = None
    fire_at: datetime | None = None


class ReminderRuleUpdate(BaseModel):
    enabled: bool | None = None
    baby_id: int | None = None
    threshold_hours: float | None = None
    cadence_days: int | None = None
    quiet_hours_start: int | None = Field(default=None, ge=0, le=23)
    quiet_hours_end: int | None = Field(default=None, ge=0, le=23)
    custom_title: str | None = None
    custom_body: str | None = None
    fire_at: datetime | None = None


class ReminderRuleOut(BaseModel):
    id: int
    family_id: int
    baby_id: int | None
    kind: str
    enabled: bool
    threshold_hours: float | None
    cadence_days: int | None
    quiet_hours_start: int | None
    quiet_hours_end: int | None
    custom_title: str | None
    custom_body: str | None
    fire_at: datetime | None
    last_fired_at: datetime | None


class NotificationOut(BaseModel):
    id: int
    kind: str
    title: str
    body: str
    url: str
    read_at: datetime | None
    created_at: datetime
