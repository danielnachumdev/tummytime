"""Instance-wide anonymized usage for the app admin. No identity fields on purpose."""

from datetime import date, datetime

from pydantic import BaseModel, Field

USAGE_PRIVACY_NOTE = (
    "Counts are instance-wide totals. Names, emails, birth dates, notes, photos, "
    "token names, and per-family rows are never included."
)


class UsageCountOut(BaseModel):
    key: str
    count: int


class UsageDayCountOut(BaseModel):
    day: date
    count: int


class AdminUsageOut(BaseModel):
    privacy_note: str = Field(default=USAGE_PRIVACY_NOTE)
    window_days: int
    generated_at: datetime

    families_count: int
    families_active_in_window: int
    users_count: int
    users_enabled: int
    users_disabled: int
    babies_count: int
    beta_requests_by_status: list[UsageCountOut]
    invites_open: int
    invites_consumed: int

    care_events_in_window: int
    care_events_by_kind: list[UsageCountOut]
    care_events_by_day: list[UsageDayCountOut]
    growth_entries_in_window: int
    milestones_in_window: int
    media_in_window: int
    pump_sessions_in_window: int

    onboarding_completed: int
    pumping_enabled: int
    feed_logging_mix: list[UsageCountOut]
    push_subscriptions_count: int
    reminders_enabled: int
    tokens_active: int
    tokens_revoked: int
    share_links_active: int
    tracks_count: int

    media_count: int
    media_bytes: int
