from datetime import date, datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, EmailStr, Field

from .utils.measurement_time import coerce_measurement_recorded_at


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


class UserPreferences(BaseModel):
    """Client preferences stored in ``users.preferences_json``."""

    model_config = {"extra": "allow"}

    theme: str | None = None
    locale: str | None = None
    activity_updates: bool | None = None
    nudges_enabled: bool | None = None
    nudges_push: bool | None = None
    nudges_in_app: bool | None = None
    nudge_feed_gap: bool | None = None
    nudge_diaper_gap: bool | None = None
    nudge_measurement_gap: bool | None = None


class UserOut(BaseModel):
    id: int
    email: str
    display_name: str
    family_id: int | None
    family_name: str | None
    role: str | None
    preferences: UserPreferences
    permissions: list[str] = []
    is_app_admin: bool = False


class ErrorBody(BaseModel):
    """FastAPI HTTPException / request-validation error payload."""

    detail: Any


class StatusOkOut(BaseModel):
    status: str = "ok"


class AdminBackupImportOut(BaseModel):
    status: str = "ok"
    format_version: int
    created_at: str
    app_version: str
    message: str = "Backup restored. Sign in again if your session no longer works."


class HealthOut(BaseModel):
    status: str
    version: str
    build_id: str | None = None


class AlbumPhotoSummaryOut(BaseModel):
    milestone_count: int
    image_count: int


class AlbumExportOptionOut(BaseModel):
    type_id: str
    label: str
    kind: str
    requires_lupa_oauth: bool
    requires_pages: bool


class LupaStatusOut(BaseModel):
    connected: bool
    oauth_available: bool = True
    availability: str = "available"
    public_base_url: str | None = None
    connected_at: str | None = None
    updated_at: str | None = None
    expires_at: str | None = None


class LupaAuthorizeOut(BaseModel):
    authorize_url: str
    redirect_uri: str


class AdminUserOut(BaseModel):
    id: int
    email: str
    display_name: str
    family_id: int | None
    family_name: str | None
    role: str | None
    is_app_admin: bool
    disabled_at: datetime | None
    created_at: datetime


class AdminUserRolePatch(BaseModel):
    role: str = Field(min_length=1, max_length=32)


class AdminUserMoveBody(BaseModel):
    family_id: int
    role: str | None = Field(default=None, min_length=1, max_length=32)


class AdminUserAppAdminPatch(BaseModel):
    is_app_admin: bool


class AdminFamilyOut(BaseModel):
    id: int
    name: str
    created_at: datetime
    member_count: int
    baby_count: int


class AdminFamilyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class AdminFamilyRename(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class AdminFamilyDeleteBody(BaseModel):
    confirm_name: str


class AdminInviteCreate(BaseModel):
    family_id: int
    role: str = Field(default="parent", min_length=1, max_length=32)
    email: EmailStr | None = None


class AdminInviteOut(BaseModel):
    id: int
    family_id: int
    family_name: str | None
    role: str
    email: str | None
    status: Literal["pending", "accepted", "expired"]
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime


class AdminInviteCreatedOut(AdminInviteOut):
    token: str
    accept_path: str


class PermissionOut(BaseModel):
    code: str
    description: str


class AdminRoleOut(BaseModel):
    id: int
    name: str
    description: str
    is_system: bool
    scope: Literal["membership", "token", "app"]
    permissions: list[str]
    member_count: int


class AdminRoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=32)
    description: str = Field(default="", max_length=255)
    permissions: list[str] = []


class AdminRoleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=32)
    description: str | None = Field(default=None, max_length=255)
    permissions: list[str] | None = None


class PreferencesPatch(BaseModel):
    theme: str | None = None
    locale: str | None = None
    activity_updates: bool | None = None
    nudges_enabled: bool | None = None
    nudges_push: bool | None = None
    nudges_in_app: bool | None = None
    nudge_feed_gap: bool | None = None
    nudge_diaper_gap: bool | None = None
    nudge_measurement_gap: bool | None = None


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


CareEventKind = Literal[
    "poop",
    "pee",
    "feed_left",
    "feed_right",
    "feed_bottle",
    "sleep",
    "wakeup",
    "tummytime",
]


class CareEventCreate(BaseModel):
    kind: CareEventKind
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None


class CareEventUpdate(BaseModel):
    kind: CareEventKind | None = None
    recorded_at: datetime | None = None
    duration_seconds: int | None = None
    notes: str | None = None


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


class WrappedGrowthOut(BaseModel):
    start_weight_kg: float | None
    end_weight_kg: float | None
    start_height_cm: float | None
    end_height_cm: float | None
    start_at: date | None
    end_at: date | None


class WrappedReportOut(BaseModel):
    baby_id: int
    baby_name: str
    avatar_url: str | None
    period_kind: Literal["year", "all_time"]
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
    milestone_count: int
    media_count: int
    growth: WrappedGrowthOut | None
    enough_data: bool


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


MilestoneKind = Literal["developmental", "memory"]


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
    # Calendar day uses the API host's local date (same as baby_age_days / tips).


class RoutineCheckBody(BaseModel):
    checked: bool = True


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


class AlbumShareCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    expires_at: datetime | None = None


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
    birth_date: date
    sex: str | None = None
    avatar_url: str | None = None


class PublicAlbumShareOut(BaseModel):
    share_name: str
    baby: PublicAlbumShareBabyOut
    milestones: list[MilestoneOut]


class VersionStatusOut(BaseModel):
    version: str
    latest_version: str | None = None
    update_available: bool = False
    release_url: str | None = None
