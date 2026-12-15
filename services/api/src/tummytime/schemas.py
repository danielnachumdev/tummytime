from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, EmailStr, Field

from tummytime.measurement_time import coerce_measurement_recorded_at


def _measurement_recorded_at(value: Any) -> datetime | None:
    return coerce_measurement_recorded_at(value)


MeasurementRecordedAt = Annotated[
    datetime | None,
    BeforeValidator(_measurement_recorded_at),
]


class RegisterBody(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str = Field(min_length=1, max_length=200)
    family_name: str = Field(min_length=1, max_length=200)


class RegistrationOpenOut(BaseModel):
    open: bool


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class AcceptInviteBody(BaseModel):
    token: str = Field(min_length=8, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str = Field(min_length=1, max_length=200)


class UserOut(BaseModel):
    id: int
    email: str
    display_name: str
    family_id: int | None
    family_name: str | None
    role: str | None
    preferences: dict
    permissions: list[str] = []


class FamilyMemberOut(BaseModel):
    membership_id: int
    user_id: int
    email: str
    display_name: str
    role: str
    created_at: datetime


class FamilyMemberRolePatch(BaseModel):
    role: Literal["admin", "parent"]


class FamilyInviteAdminOut(BaseModel):
    id: int
    email: str | None
    email_bound: bool
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime
    created_by_user_id: int


class PreferencesPatch(BaseModel):
    theme: str | None = None
    locale: str | None = None
    activity_updates: bool | None = None


class InviteCreateBody(BaseModel):
    email: EmailStr | None = None


class InviteOut(BaseModel):
    token: str
    email: str | None
    expires_at: datetime
    accept_path: str


class InvitePreviewOut(BaseModel):
    valid: bool
    email: str | None
    email_bound: bool
    expires_at: datetime
    family_name: str | None = None


class BabyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    birth_date: date
    sex: Literal["female", "male", "other"] | None = None
    birth_weight_kg: float | None = Field(default=None, gt=0)
    birth_height_cm: float | None = Field(default=None, gt=0)
    notes: str | None = None


class BabyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    birth_date: date | None = None
    sex: Literal["female", "male", "other"] | None = None
    birth_weight_kg: float | None = Field(default=None, gt=0)
    birth_height_cm: float | None = Field(default=None, gt=0)
    notes: str | None = None
    active: bool | None = None


class BabyOut(BaseModel):
    id: int
    family_id: int
    name: str
    birth_date: date
    sex: str | None
    birth_weight_kg: float | None = None
    birth_height_cm: float | None = None
    notes: str | None
    active: bool
    age_days: int
    avatar_url: str | None = None


class CareEventCreate(BaseModel):
    kind: Literal["poop", "pee", "feed_left", "feed_right", "feed_bottle"]
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None


class CareEventUpdate(BaseModel):
    kind: Literal["poop", "pee", "feed_left", "feed_right", "feed_bottle"] | None = None
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None


class CareEventOut(BaseModel):
    id: int
    baby_id: int
    kind: str
    recorded_at: datetime
    duration_seconds: int | None
    notes: str | None
    reporter_user_id: int
    reporter_display_name: str


class CareEventImportResult(BaseModel):
    created: int
    skipped: int
    errors: list[str]


class CareStatsOut(BaseModel):
    window: str
    counts: dict[str, int]
    last_by_kind: dict[str, datetime | None]
    hours_since: dict[str, float | None]


class MeasurementCreate(BaseModel):
    # Date-only ISO (YYYY-MM-DD) → noon UTC; full datetime keeps clock time.
    recorded_at: MeasurementRecordedAt = None
    weight_kg: float | None = None
    height_cm: float | None = None
    notes: str | None = None


class MeasurementUpdate(BaseModel):
    recorded_at: MeasurementRecordedAt = None
    weight_kg: float | None = None
    height_cm: float | None = None
    notes: str | None = None


class MeasurementOut(BaseModel):
    id: int
    baby_id: int
    recorded_at: datetime
    weight_kg: float | None
    height_cm: float | None
    notes: str | None
    weight_percentile: float | None = None
    height_percentile: float | None = None


class MilestoneCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    catalog_key: str | None = None
    achieved_at: date | None = None
    notes: str | None = None


class MilestoneUpdate(BaseModel):
    title: str | None = None
    achieved_at: date | None = None
    notes: str | None = None


class MilestoneMediaOut(BaseModel):
    id: int
    milestone_id: int
    content_type: str
    original_filename: str | None
    content_url: str
    created_at: datetime


class MilestoneOut(BaseModel):
    id: int
    baby_id: int
    catalog_key: str | None
    title: str
    achieved_at: date | None
    notes: str | None
    media: list[MilestoneMediaOut] = []


class TipOut(BaseModel):
    id: int
    key: str
    days_from: int
    days_to: int
    title: str
    body: str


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


class PushSubscribeBody(BaseModel):
    endpoint: str
    p256dh: str
    auth: str


class PushSubscriptionOut(BaseModel):
    id: int
    endpoint: str


class VapidPublicOut(BaseModel):
    public_key: str


class NotificationOut(BaseModel):
    id: int
    kind: str
    title: str
    body: str
    url: str
    read_at: datetime | None
    created_at: datetime


class TrackCreateExternal(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    external_url: str = Field(min_length=1)


class TrackOut(BaseModel):
    id: int
    family_id: int
    title: str
    source: str
    external_url: str | None
    content_type: str | None
    play_url: str | None


class CatalogMilestoneOut(BaseModel):
    key: str
    category: str
    title_en: str
    title_he: str
    typical_days_from: int
    typical_days_to: int


class RoleOut(BaseModel):
    id: int
    name: str
    description: str


class ApiTokenCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    role_id: int | None = None


class ApiTokenOut(BaseModel):
    id: int
    name: str
    role_id: int | None
    role_name: str | None = None
    created_at: datetime
    last_used_at: datetime | None
    revoked_at: datetime | None


class ApiTokenCreatedOut(ApiTokenOut):
    token: str


class VersionStatusOut(BaseModel):
    version: str
    latest_version: str | None = None
    update_available: bool = False
    release_url: str | None = None

