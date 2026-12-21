from datetime import datetime
from typing import Literal

from pydantic import BaseModel

PumpSide = Literal["left", "right"]


class PumpSessionCreate(BaseModel):
    recorded_at: datetime | None = None
    start_side: PumpSide | None = None
    left_duration_seconds: int | None = None
    right_duration_seconds: int | None = None
    left_amount_ml: float | None = None
    right_amount_ml: float | None = None
    notes: str | None = None


class PumpSessionUpdate(BaseModel):
    recorded_at: datetime | None = None
    start_side: PumpSide | None = None
    left_duration_seconds: int | None = None
    right_duration_seconds: int | None = None
    left_amount_ml: float | None = None
    right_amount_ml: float | None = None
    notes: str | None = None


class PumpSessionOut(BaseModel):
    id: int
    family_id: int
    recorded_at: datetime
    start_side: str | None
    left_duration_seconds: int | None
    right_duration_seconds: int | None
    total_duration_seconds: int | None
    left_amount_ml: float | None
    right_amount_ml: float | None
    total_amount_ml: float | None
    notes: str | None
    reporter_user_id: int
    reporter_display_name: str
