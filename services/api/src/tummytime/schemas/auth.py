from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


class RegisterBody(BaseModel):
    strategy: str = Field(default="password", min_length=1, max_length=32)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str = Field(min_length=1, max_length=200)
    family_name: str = Field(min_length=1, max_length=200)
    # Required tick of the terms checkbox; anything but true is a 422.
    accept_terms: Literal[True]


class RegistrationOpenOut(BaseModel):
    open: bool


class LoginBody(BaseModel):
    strategy: str = Field(min_length=1, max_length=32)
    credentials: dict[str, Any]


class LoginStrategyOut(BaseModel):
    id: str


class LoginStrategiesOut(BaseModel):
    strategies: list[LoginStrategyOut]


class AcceptInviteBody(BaseModel):
    strategy: str = Field(default="password", min_length=1, max_length=32)
    token: str = Field(min_length=8, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    display_name: str = Field(min_length=1, max_length=200)
    accept_terms: Literal[True]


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
    settings_advanced: bool | None = None
    welcome_seen: bool = True
    timezone_mode: str = "auto"
    timezone: str | None = None
    detected_timezone: str | None = None
    effective_timezone: str = "UTC"


class UserOut(BaseModel):
    id: int
    email: str
    display_name: str
    family_id: int | None
    family_name: str | None
    role: str | None
    registration_status: str = "pending"
    preferences: UserPreferences
    permissions: list[str] = []
    is_app_admin: bool = False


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
    settings_advanced: bool | None = None
    welcome_seen: bool | None = None
    timezone_mode: Literal["auto", "manual"] | None = None
    timezone: str | None = None
    detected_timezone: str | None = None


class EmailConfirmBody(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class InvitePreviewOut(BaseModel):
    valid: bool
    email: str | None
    email_bound: bool
    expires_at: datetime
    family_name: str | None = None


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
