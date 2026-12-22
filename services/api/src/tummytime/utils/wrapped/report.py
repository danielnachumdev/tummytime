from dataclasses import dataclass
from datetime import date
from typing import Literal


@dataclass(frozen=True)
class WrappedReporterRow:
    user_id: int
    display_name: str
    event_count: int
    share: float


@dataclass(frozen=True)
class WrappedMilestone:
    id: int
    title: str
    achieved_at: date | None
    image_url: str | None


@dataclass(frozen=True)
class WrappedPhoto:
    milestone_id: int
    title: str
    achieved_at: date | None
    image_url: str


@dataclass(frozen=True)
class WrappedGrowth:
    start_weight_kg: float | None
    end_weight_kg: float | None
    start_height_cm: float | None
    end_height_cm: float | None
    start_at: date | None
    end_at: date | None


@dataclass(frozen=True)
class WrappedReport:
    period_kind: Literal["year", "all_time", "range"]
    year: int | None
    range_start: date
    range_end: date
    total_events: int
    counts_by_kind: dict[str, int]
    feeds_total: int
    diapers_total: int
    sleep_total: int
    sleep_duration_seconds: int
    feed_left: int
    feed_right: int
    feed_bottle: int
    busiest_day: date | None
    busiest_day_count: int
    busiest_hour: int | None
    night_events: int
    night_share: float | None
    feed_streak_days: int
    reporters: tuple[WrappedReporterRow, ...]
    milestones: tuple[WrappedMilestone, ...]
    photos: tuple[WrappedPhoto, ...]
    milestone_count: int
    media_count: int
    growth: WrappedGrowth | None
    enough_data: bool
