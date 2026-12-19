from datetime import date
from typing import Literal

from pydantic import BaseModel


class RoutineMediaOut(BaseModel):
    type: Literal["image", "link", "video"]
    url: str
    label: str


class RoutineItemOut(BaseModel):
    key: str
    category: str
    title: str
    body: str
    checked: bool
    media: list[RoutineMediaOut] = []


class RoutineTodayOut(BaseModel):
    baby_id: int
    baby_name: str
    age_days: int
    age_band: str
    local_date: date
    checked_count: int
    total_count: int
    items: list[RoutineItemOut]


class RoutineCheckBody(BaseModel):
    checked: bool = True
