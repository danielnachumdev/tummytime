from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import Measurement


class GrowthGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def list_for_baby(self, baby_id: int) -> list[Measurement]:
        return list(
            self._db.scalars(
                select(Measurement)
                .where(Measurement.baby_id == baby_id)
                .order_by(Measurement.recorded_at.desc())
            ).all()
        )

    def get(self, measurement_id: int) -> Measurement | None:
        return self._db.get(Measurement, measurement_id)

    def add(self, measurement: Measurement) -> Measurement:
        self._db.add(measurement)
        self._db.commit()
        self._db.refresh(measurement)
        return measurement

    def commit_refresh(self, measurement: Measurement) -> Measurement:
        self._db.commit()
        self._db.refresh(measurement)
        return measurement

    def delete(self, measurement: Measurement) -> None:
        self._db.delete(measurement)
        self._db.commit()
