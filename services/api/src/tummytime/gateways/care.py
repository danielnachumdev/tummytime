from __future__ import annotations

from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from ..db.models import (
    CareEvent,
    Measurement,
    Milestone,
    ReminderRule,
    TummytimeTimer,
    User,
)


class CareGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def get_user(self, user_id: int) -> User | None:
        return self._db.get(User, user_id)

    def get_event(self, event_id: int) -> CareEvent | None:
        return self._db.get(CareEvent, event_id)

    def list_events(
        self,
        baby_id: int,
        *,
        limit: int | None = None,
        ascending: bool = False,
        from_: datetime | None = None,
        to: datetime | None = None,
    ) -> list[CareEvent]:
        stmt = select(CareEvent).where(CareEvent.baby_id == baby_id)
        if from_ is not None:
            stmt = stmt.where(CareEvent.recorded_at >= from_)
        if to is not None:
            stmt = stmt.where(CareEvent.recorded_at <= to)
        if ascending:
            stmt = stmt.order_by(CareEvent.recorded_at.asc(), CareEvent.id.asc())
        else:
            stmt = stmt.order_by(CareEvent.recorded_at.desc())
        if limit is not None:
            stmt = stmt.limit(limit)
        return list(self._db.scalars(stmt).all())

    def add_event(self, event: CareEvent) -> CareEvent:
        self._db.add(event)
        self._db.flush()
        return event

    def delete_event(self, event: CareEvent) -> None:
        self._db.delete(event)

    def commit(self) -> None:
        self._db.commit()

    def refresh(self, obj: object) -> None:
        self._db.refresh(obj)

    def active_timer(self, baby_id: int) -> TummytimeTimer | None:
        return self._db.scalar(
            select(TummytimeTimer).where(TummytimeTimer.baby_id == baby_id)
        )

    def add_timer(self, timer: TummytimeTimer) -> TummytimeTimer:
        self._db.add(timer)
        self._db.commit()
        self._db.refresh(timer)
        return timer

    def delete_timer(self, timer: TummytimeTimer) -> None:
        self._db.delete(timer)

    def list_reminder_rules(self, family_id: int, baby_id: int) -> list[ReminderRule]:
        return list(
            self._db.scalars(
                select(ReminderRule)
                .where(ReminderRule.family_id == family_id)
                .where(or_(ReminderRule.baby_id.is_(None), ReminderRule.baby_id == baby_id))
                .order_by(ReminderRule.id)
            ).all()
        )

    def list_milestones(self, baby_id: int) -> list[Milestone]:
        return list(
            self._db.scalars(
                select(Milestone)
                .options(joinedload(Milestone.media))
                .where(Milestone.baby_id == baby_id)
                .order_by(Milestone.id.asc())
            )
            .unique()
            .all()
        )

    def list_measurements(self, baby_id: int) -> list[Measurement]:
        return list(
            self._db.scalars(
                select(Measurement)
                .where(Measurement.baby_id == baby_id)
                .order_by(Measurement.recorded_at.asc())
            ).all()
        )
