from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import Baby, Measurement


class BabyGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def list_for_family(self, family_id: int) -> list[Baby]:
        return list(
            self._db.scalars(
                select(Baby)
                .where(Baby.family_id == family_id)
                .order_by(Baby.active.desc(), Baby.birth_date.desc())
            ).all()
        )

    def get(self, baby_id: int) -> Baby | None:
        return self._db.get(Baby, baby_id)

    def add(self, baby: Baby) -> Baby:
        self._db.add(baby)
        self._db.flush()
        return baby

    def add_measurement(self, measurement: Measurement) -> None:
        self._db.add(measurement)

    def commit_refresh(self, baby: Baby) -> Baby:
        self._db.commit()
        self._db.refresh(baby)
        return baby
