from typing import Literal

from pydantic import BaseModel, Field, model_validator

from .care import CareEventKind

FeedLoggingMode = Literal["timestamp", "timer"]


class FamilyPreferencesOut(BaseModel):
    quick_actions: list[CareEventKind]
    onboarding_complete: bool
    feed_logging: FeedLoggingMode = "timestamp"
    pumping_enabled: bool = False


class FamilyPreferencesPatch(BaseModel):
    quick_actions: list[CareEventKind] | None = None
    onboarding_complete: bool | None = None
    feed_logging: FeedLoggingMode | None = None
    pumping_enabled: bool | None = None

    @model_validator(mode="after")
    def require_a_change(self) -> "FamilyPreferencesPatch":
        if (
            self.quick_actions is None
            and self.onboarding_complete is None
            and self.feed_logging is None
            and self.pumping_enabled is None
        ):
            raise ValueError(
                "Provide quick_actions, onboarding_complete, feed_logging, or pumping_enabled"
            )
        return self


class FamilyArchiveImportOut(BaseModel):
    status: str = "ok"
    format_version: int
    created_at: str
    app_version: str
    family_name: str
    replaced: bool


class FamilyArchiveStatusOut(BaseModel):
    has_records: bool


class FamilyDataDeleteBody(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)
    code: str | None = Field(default=None, min_length=6, max_length=6)


class FamilyDeleteCodeBody(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)


class FamilyDeleteCodeOut(BaseModel):
    required: bool


class FamilyMigrationImportOut(BaseModel):
    status: str = "ok"
    babies_created: int
    care_events_created: int
    measurements_created: int
    milestones_created: int
    pump_sessions_created: int = 0
