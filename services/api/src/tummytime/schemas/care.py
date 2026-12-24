from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

CareEventKind = Literal[
    "poop",
    "pee",
    "diaper_dry",
    "feed_left",
    "feed_right",
    "feed_bottle",
    "solids",
    "sleep",
    "wakeup",
    "tummytime",
    "bath",
    "temperature",
    "medication",
    "vaccine",
]
MilkKind = Literal["formula", "expressed"]
StartSide = Literal["left", "right"]


class CareNudgeOut(BaseModel):
    key: str
    kind: str
    baby_id: int
    baby_name: str
    title: str
    body: str
    url: str


class CareNudgesOut(BaseModel):
    nudges: list[CareNudgeOut]


class CareEventCreate(BaseModel):
    kind: CareEventKind
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None
    amount: float | None = None
    amount_unit: str | None = None
    label: str | None = None
    detail: str | None = None
    milk_kind: MilkKind | None = None
    start_side: StartSide | None = None


class CareEventUpdate(BaseModel):
    kind: CareEventKind | None = None
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None
    amount: float | None = None
    amount_unit: str | None = None
    label: str | None = None
    detail: str | None = None
    milk_kind: MilkKind | None = None
    start_side: StartSide | None = None


class TummytimeTimerOut(BaseModel):
    baby_id: int
    started_at: datetime
    started_by_user_id: int
    started_by_display_name: str
    notes: str | None = None


class TummytimeTimerStart(BaseModel):
    notes: str | None = None


class TummytimeTimerStatusOut(BaseModel):
    timer: TummytimeTimerOut | None


class SleepTimerOut(BaseModel):
    baby_id: int
    started_at: datetime
    started_by_user_id: int
    started_by_display_name: str
    sleep_event_id: int | None = None


class SleepTimerStart(BaseModel):
    started_at: datetime | None = None


class SleepTimerStop(BaseModel):
    ended_at: datetime | None = None


class SleepTimerStatusOut(BaseModel):
    timer: SleepTimerOut | None


FeedTimerKind = Literal["feed_left", "feed_right", "feed_bottle"]


class FeedTimerOut(BaseModel):
    baby_id: int
    kind: FeedTimerKind
    started_at: datetime
    started_by_user_id: int
    started_by_display_name: str
    feed_event_id: int | None = None


class FeedTimerStart(BaseModel):
    kind: FeedTimerKind
    started_at: datetime | None = None


class FeedTimerStop(BaseModel):
    ended_at: datetime | None = None
    amount: float | None = None
    amount_unit: str | None = None


class FeedTimerStatusOut(BaseModel):
    timer: FeedTimerOut | None


class CareEventOut(BaseModel):
    id: int
    baby_id: int
    kind: str
    recorded_at: datetime
    duration_seconds: int | None
    notes: str | None
    amount: float | None = None
    amount_unit: str | None = None
    label: str | None = None
    detail: str | None = None
    milk_kind: str | None = None
    start_side: str | None = None
    reporter_user_id: int
    reporter_display_name: str


class SleepTimerStopOut(BaseModel):
    sleep: CareEventOut
    wakeup: CareEventOut


class CareEventImportResult(BaseModel):
    created: int
    skipped: int
    errors: list[str]


class CareStatsOut(BaseModel):
    window: str
    counts: dict[str, int]
    last_by_kind: dict[str, datetime | None]
    hours_since: dict[str, float | None]
    sleep_duration_seconds: int = 0
    awake_seconds: int = 0
    diaper_changes: int = 0
    sleep_status: Literal["asleep", "awake"] | None = None
    sleep_status_since: datetime | None = None


class BabyBriefReminderOut(BaseModel):
    id: int
    kind: str
    enabled: bool
    baby_id: int | None
    threshold_hours: float | None
    cadence_days: int | None
    last_fired_at: datetime | None


class BabyBriefOut(BaseModel):
    baby_id: int
    baby_name: str
    age_days: int
    as_of: datetime
    last_by_kind: dict[str, datetime | None]
    hours_since: dict[str, float | None]
    recent_events: list[CareEventOut]
    reminders: list[BabyBriefReminderOut] | None = None


class WrappedReporterOut(BaseModel):
    user_id: int
    display_name: str
    event_count: int
    share: float


class WrappedMilestoneOut(BaseModel):
    id: int
    title: str
    achieved_at: date | None
    image_url: str | None


class WrappedPhotoOut(BaseModel):
    milestone_id: int
    title: str
    achieved_at: date | None
    image_url: str


class WrappedGrowthOut(BaseModel):
    start_weight_kg: float | None
    end_weight_kg: float | None
    start_height_cm: float | None
    end_height_cm: float | None
    start_at: date | None
    end_at: date | None


class CelebrationOut(BaseModel):
    baby_id: int
    key: str
    reached_on: date
    url: str


class WrappedReportOut(BaseModel):
    baby_id: int
    baby_name: str
    avatar_url: str | None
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
    reporters: list[WrappedReporterOut]
    milestones: list[WrappedMilestoneOut]
    photos: list[WrappedPhotoOut]
    milestone_count: int
    media_count: int
    growth: WrappedGrowthOut | None
    enough_data: bool
