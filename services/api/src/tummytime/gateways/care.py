from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import joinedload

from ..db.models import (
    CareEvent,
    FeedTimer,
    Measurement,
    Milestone,
    ReminderRule,
    SleepTimer,
    TummytimeTimer,
    User,
)
from .base import BaseGateway


class CareGateway(BaseGateway[CareEvent]):
    model = CareEvent

    def get_user(self, user_id: int) -> User | None:
        return self._db.get(User, user_id)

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

    def active_timer(self, baby_id: int) -> TummytimeTimer | None:
        return self._db.scalar(select(TummytimeTimer).where(TummytimeTimer.baby_id == baby_id))

    def active_sleep_timer(self, baby_id: int) -> SleepTimer | None:
        return self._db.scalar(select(SleepTimer).where(SleepTimer.baby_id == baby_id))

    def active_feed_timer(self, baby_id: int) -> FeedTimer | None:
        return self._db.scalar(select(FeedTimer).where(FeedTimer.baby_id == baby_id))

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

    def last_event_at(self, baby_id: int, kinds: tuple[str, ...]) -> datetime | None:
        return self._db.scalar(
            select(CareEvent.recorded_at)
            .where(CareEvent.baby_id == baby_id, CareEvent.kind.in_(kinds))
            .order_by(CareEvent.recorded_at.desc())
            .limit(1)
        )

    def last_measurement_at(self, baby_id: int) -> datetime | None:
        return self._db.scalar(
            select(Measurement.recorded_at)
            .where(Measurement.baby_id == baby_id)
            .order_by(Measurement.recorded_at.desc())
            .limit(1)
        )
