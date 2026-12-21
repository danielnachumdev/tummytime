from pydantic import BaseModel, Field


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
