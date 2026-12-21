from datetime import UTC, date, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import Baby, Measurement
from ..gateways.growth import GrowthGateway
from ..schemas import MeasurementCreate, MeasurementOut, MeasurementUpdate
from ..utils.baby_age import baby_age_days
from ..utils.who_percentiles import percentile


class GrowthService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = GrowthGateway(db)

    def list_measurements(self, baby: Baby) -> list[MeasurementOut]:
        return [
            self._measurement_out(m, baby.birth_date, baby.sex)
            for m in self._gateway.list_for_baby(baby.id)
        ]

    def create_measurement(
        self, *, baby: Baby, user_id: int, body: MeasurementCreate
    ) -> MeasurementOut:
        if body.weight_kg is None and body.height_cm is None and body.head_cm is None:
            raise HTTPException(
                status_code=400, detail="Provide weight_kg, height_cm, and/or head_cm"
            )
        m = Measurement(
            baby_id=baby.id,
            recorded_at=body.recorded_at or datetime.now(UTC),
            weight_kg=body.weight_kg,
            height_cm=body.height_cm,
            head_cm=body.head_cm,
            notes=body.notes,
            created_by_user_id=user_id,
        )
        return self._measurement_out(
            self._gateway.commit_refresh(self._gateway.add(m)), baby.birth_date, baby.sex
        )

    def update_measurement(
        self,
        *,
        baby: Baby,
        measurement_id: int,
        body: MeasurementUpdate,
    ) -> MeasurementOut:
        m = self._require_measurement(baby.id, measurement_id)
        data = body.model_dump(exclude_unset=True)
        if "recorded_at" in data and data["recorded_at"] is not None:
            m.recorded_at = data["recorded_at"]
        if "weight_kg" in data:
            m.weight_kg = data["weight_kg"]
        if "height_cm" in data:
            m.height_cm = data["height_cm"]
        if "head_cm" in data:
            m.head_cm = data["head_cm"]
        if "notes" in data:
            m.notes = data["notes"]
        if m.weight_kg is None and m.height_cm is None and m.head_cm is None:
            raise HTTPException(
                status_code=400, detail="Provide weight_kg, height_cm, and/or head_cm"
            )
        return self._measurement_out(self._gateway.commit_refresh(m), baby.birth_date, baby.sex)

    def delete_measurement(self, *, baby_id: int, measurement_id: int) -> None:
        m = self._require_measurement(baby_id, measurement_id)
        self._gateway.delete(m)
        self._gateway.commit()

    def _require_measurement(self, baby_id: int, measurement_id: int) -> Measurement:
        m = self._gateway.get(measurement_id)
        if m is None or m.baby_id != baby_id:
            raise HTTPException(status_code=404, detail="Measurement not found")
        return m

    def _measurement_out(self, m: Measurement, birth_date: date, sex: str | None) -> MeasurementOut:
        age = baby_age_days(birth_date, m.recorded_at.date())
        return MeasurementOut(
            id=m.id,
            baby_id=m.baby_id,
            recorded_at=m.recorded_at,
            weight_kg=m.weight_kg,
            height_cm=m.height_cm,
            head_cm=m.head_cm,
            notes=m.notes,
            weight_percentile=(
                percentile(m.weight_kg, age, sex, "weight") if m.weight_kg else None
            ),
            height_percentile=(
                percentile(m.height_cm, age, sex, "height") if m.height_cm else None
            ),
        )
