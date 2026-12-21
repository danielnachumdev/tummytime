from pydantic import BaseModel, Field


class FamilyDataDeleteBody(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)
    code: str | None = Field(default=None, min_length=6, max_length=6)


class FamilyDeleteCodeBody(BaseModel):
    confirm_name: str = Field(min_length=1, max_length=200)


class FamilyDeleteCodeOut(BaseModel):
    required: bool
