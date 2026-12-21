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
