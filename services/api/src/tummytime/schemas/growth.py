from datetime import datetime
from typing import Annotated, Any

from pydantic import BaseModel, BeforeValidator

from ..utils.measurement_time import coerce_measurement_recorded_at


def _measurement_recorded_at(value: Any) -> datetime | None:
    return coerce_measurement_recorded_at(value)


MeasurementRecordedAt = Annotated[
    datetime | None,
    BeforeValidator(_measurement_recorded_at),
]


class MeasurementCreate(BaseModel):
    # Date-only ISO (YYYY-MM-DD) → noon UTC; full datetime keeps clock time.
    recorded_at: MeasurementRecordedAt = None
    weight_kg: float | None = None
    height_cm: float | None = None
    head_cm: float | None = None
    notes: str | None = None


class MeasurementUpdate(BaseModel):
    recorded_at: MeasurementRecordedAt = None
    weight_kg: float | None = None
    height_cm: float | None = None
    head_cm: float | None = None
    notes: str | None = None


class MeasurementOut(BaseModel):
    id: int
    baby_id: int
    recorded_at: datetime
    weight_kg: float | None
    height_cm: float | None
    head_cm: float | None = None
    notes: str | None
    weight_percentile: float | None = None
    height_percentile: float | None = None
