from datetime import date
from typing import Literal

from pydantic import BaseModel, Field


class BabyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    name_en: str | None = Field(default=None, max_length=200)
    name_he: str | None = Field(default=None, max_length=200)
    birth_date: date
    sex: Literal["female", "male", "other"] | None = None
    birth_weight_kg: float | None = Field(default=None, gt=0)
    birth_height_cm: float | None = Field(default=None, gt=0)
    birth_head_cm: float | None = Field(default=None, gt=0)
    notes: str | None = None


class BabyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    name_en: str | None = Field(default=None, max_length=200)
    name_he: str | None = Field(default=None, max_length=200)
    birth_date: date | None = None
    sex: Literal["female", "male", "other"] | None = None
    birth_weight_kg: float | None = Field(default=None, gt=0)
    birth_height_cm: float | None = Field(default=None, gt=0)
    birth_head_cm: float | None = Field(default=None, gt=0)
    notes: str | None = None
    active: bool | None = None


class BabyOut(BaseModel):
    id: int
    family_id: int
    name: str
    name_en: str | None = None
    name_he: str | None = None
    birth_date: date
    sex: str | None
    birth_weight_kg: float | None = None
    birth_height_cm: float | None = None
    birth_head_cm: float | None = None
    notes: str | None
    active: bool
    age_days: int
    avatar_url: str | None = None
