from dataclasses import dataclass
from datetime import date, datetime


@dataclass(frozen=True)
class CareEventRow:
    kind: str
    recorded_at: datetime
    duration_seconds: int | None
    reporter_user_id: int
    reporter_display_name: str


@dataclass(frozen=True)
class MilestoneRow:
    id: int
    title: str
    achieved_at: date | None
    media_urls: tuple[str, ...]


@dataclass(frozen=True)
class MeasurementRow:
    recorded_at: datetime
    weight_kg: float | None
    height_cm: float | None
