from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import RoutineDayCheck, RoutineItem


class RoutineGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def has_any_item(self) -> bool:
        return self._db.scalar(select(RoutineItem.id).limit(1)) is not None

    def items_for_age(self, age_days: int) -> list[RoutineItem]:
        return list(
            self._db.scalars(
                select(RoutineItem)
                .where(RoutineItem.days_from <= age_days, RoutineItem.days_to >= age_days)
                .order_by(RoutineItem.sort, RoutineItem.key)
            ).all()
        )

    def get_item_by_key(self, item_key: str) -> RoutineItem | None:
        return self._db.scalars(
            select(RoutineItem).where(RoutineItem.key == item_key)
        ).one_or_none()

    def checks_for_day(self, baby_id: int, local_date: date) -> list[RoutineDayCheck]:
        return list(
            self._db.scalars(
                select(RoutineDayCheck).where(
                    RoutineDayCheck.baby_id == baby_id,
                    RoutineDayCheck.local_date == local_date,
                )
            ).all()
        )

    def get_check(
        self, baby_id: int, local_date: date, item_key: str
    ) -> RoutineDayCheck | None:
        return self._db.scalars(
            select(RoutineDayCheck).where(
                RoutineDayCheck.baby_id == baby_id,
                RoutineDayCheck.local_date == local_date,
                RoutineDayCheck.item_key == item_key,
            )
        ).one_or_none()

    def add_check(self, check: RoutineDayCheck) -> RoutineDayCheck:
        self._db.add(check)
        self._db.commit()
        return check

    def commit(self) -> None:
        self._db.commit()
