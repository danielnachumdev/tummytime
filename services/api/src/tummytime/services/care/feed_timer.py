from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Baby, CareEvent, Family, FeedTimer, User
from ...gateways.care import CareGateway
from ...schemas import CareEventOut, FeedTimerOut, FeedTimerStart, FeedTimerStatusOut, FeedTimerStop
from ..family_preferences import read_feed_logging
from ..push import PushNotifier
from .presenter import CarePresenter
from .sleep_wake import end_sleep_for_wake, restore_sleep_after_wake_removed

_MAX_BACKDATE = timedelta(hours=48)
_FUTURE_SKEW = timedelta(seconds=60)
_FEED_KINDS = frozenset({"feed_left", "feed_right", "feed_bottle"})


class CareFeedTimerService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = CareGateway(db)
        self._push = PushNotifier(db)
        self._present = CarePresenter(self._gateway)

    def timer_status(self, baby_id: int) -> FeedTimerStatusOut:
        timer = self._gateway.active_feed_timer(baby_id)
        return FeedTimerStatusOut(timer=self._present.feed_timer_out(timer) if timer else None)

    def start_timer(self, *, baby: Baby, user: User, body: FeedTimerStart) -> FeedTimerOut:
        self._require_timer_mode(baby)
        active = self._gateway.active_feed_timer(baby.id)
        if active is not None and active.kind == body.kind:
            raise HTTPException(status_code=409, detail="Feed timer already running")
        if active is not None:
            self._finish_timer(baby=baby, reporter=user, timer=active, ended=datetime.now(UTC))
        started = self._clamp_instant(body.started_at, field="started_at")
        event = CareEvent(
            baby_id=baby.id,
            kind=body.kind,
            recorded_at=started,
            reporter_user_id=user.id,
            start_side=body.kind.removeprefix("feed_") if body.kind != "feed_bottle" else None,
        )
        self._gateway.add(event)
        self._gateway.flush()
        end_sleep_for_wake(self._gateway, baby.id, event.recorded_at)
        timer = FeedTimer(
            baby_id=baby.id,
            kind=body.kind,
            started_at=started,
            started_by_user_id=user.id,
            feed_event_id=event.id,
        )
        self._gateway.add(timer)
        self._push.notify_care_event_activity(
            baby=baby, event=event, reporter=user, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(timer)
        return self._present.feed_timer_out(timer)

    def stop_timer(self, *, baby: Baby, reporter: User, body: FeedTimerStop) -> CareEventOut:
        timer = self._gateway.active_feed_timer(baby.id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No feed timer running")
        ended = self._clamp_instant(body.ended_at, field="ended_at")
        event = self._finish_timer(
            baby=baby,
            reporter=reporter,
            timer=timer,
            ended=ended,
            amount=body.amount,
            amount_unit=body.amount_unit,
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._present.event_out(event)

    def cancel_timer(self, *, baby_id: int) -> None:
        timer = self._gateway.active_feed_timer(baby_id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No feed timer running")
        event = None
        if timer.feed_event_id is not None:
            event = self._gateway.get(timer.feed_event_id)
        self._gateway.delete(timer)
        self._gateway.flush()
        deleted_kind = None
        deleted_at = None
        if event is not None and event.baby_id == baby_id:
            deleted_kind = event.kind
            deleted_at = event.recorded_at
            self._gateway.delete(event)
            self._gateway.flush()
        if deleted_kind is not None and deleted_at is not None:
            restore_sleep_after_wake_removed(
                self._gateway,
                baby_id,
                removed_kind=deleted_kind,
                removed_at=deleted_at,
            )
        self._gateway.commit()

    def _finish_timer(
        self,
        *,
        baby: Baby,
        reporter: User,
        timer: FeedTimer,
        ended: datetime,
        amount: float | None = None,
        amount_unit: str | None = None,
    ) -> CareEvent:
        started = CarePresenter.aware(timer.started_at)
        if ended < started:
            raise HTTPException(status_code=400, detail="Feed stop is before the feed started")
        event = self._feed_event_for_timer(baby, reporter, timer, started)
        event.duration_seconds = max(0, int((ended - started).total_seconds()))
        if timer.kind == "feed_bottle" and amount is not None:
            if amount <= 0:
                raise HTTPException(status_code=400, detail="Bottle amount must be positive")
            event.amount = amount
            event.amount_unit = (amount_unit or "ml").strip() or "ml"
        self._gateway.delete(timer)
        self._gateway.flush()
        return event

    def _feed_event_for_timer(
        self, baby: Baby, reporter: User, timer: FeedTimer, started: datetime
    ) -> CareEvent:
        if timer.feed_event_id is not None:
            event = self._gateway.get(timer.feed_event_id)
            if event is not None and event.baby_id == baby.id and event.kind in _FEED_KINDS:
                return event
        event = CareEvent(
            baby_id=baby.id,
            kind=timer.kind,
            recorded_at=started,
            reporter_user_id=reporter.id,
        )
        self._gateway.add(event)
        self._gateway.flush()
        return event

    def _require_timer_mode(self, baby: Baby) -> None:
        family = self._db.get(Family, baby.family_id)
        if family is None or read_feed_logging(family) != "timer":
            raise HTTPException(status_code=409, detail="Feed timer is off")

    @staticmethod
    def _clamp_instant(value: datetime | None, *, field: str) -> datetime:
        now = datetime.now(UTC)
        if value is None:
            return now
        instant = CarePresenter.aware(value)
        if instant > now + _FUTURE_SKEW:
            raise HTTPException(status_code=400, detail=f"{field} cannot be in the future")
        if instant < now - _MAX_BACKDATE:
            raise HTTPException(status_code=400, detail=f"{field} is too far in the past")
        return min(instant, now)
