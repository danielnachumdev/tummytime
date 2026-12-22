from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Baby, CareEvent, SleepTimer, User
from ...gateways.care import CareGateway
from ...schemas import (
    SleepTimerOut,
    SleepTimerStart,
    SleepTimerStatusOut,
    SleepTimerStop,
    SleepTimerStopOut,
)
from ..push import PushNotifier
from .presenter import CarePresenter

_MAX_BACKDATE = timedelta(hours=48)
_FUTURE_SKEW = timedelta(seconds=60)


class CareSleepTimerService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._push = PushNotifier(db)
        self._present = CarePresenter(self._gateway)

    def timer_status(self, baby_id: int) -> SleepTimerStatusOut:
        timer = self._gateway.active_sleep_timer(baby_id)
        return SleepTimerStatusOut(timer=self._present.sleep_timer_out(timer) if timer else None)

    def start_timer(self, *, baby: Baby, user: User, body: SleepTimerStart) -> SleepTimerOut:
        if self._gateway.active_sleep_timer(baby.id) is not None:
            raise HTTPException(status_code=409, detail="Sleep timer already running")
        started = self._clamp_instant(body.started_at, field="started_at")
        event = CareEvent(
            baby_id=baby.id,
            kind="sleep",
            recorded_at=started,
            reporter_user_id=user.id,
        )
        self._gateway.add(event)
        self._gateway.flush()
        timer = SleepTimer(
            baby_id=baby.id,
            started_at=started,
            started_by_user_id=user.id,
            sleep_event_id=event.id,
        )
        self._gateway.add(timer)
        self._push.notify_care_event_activity(
            baby=baby, event=event, reporter=user, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(timer)
        return self._present.sleep_timer_out(timer)

    def stop_timer(self, *, baby: Baby, reporter: User, body: SleepTimerStop) -> SleepTimerStopOut:
        timer = self._gateway.active_sleep_timer(baby.id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No sleep timer running")
        started = CarePresenter.aware(timer.started_at)
        ended = self._clamp_instant(body.ended_at, field="ended_at")
        if ended < started:
            raise HTTPException(status_code=400, detail="Wake time is before sleep started")
        sleep_event = self._sleep_event_for_timer(baby, reporter, timer, started)
        sleep_event.duration_seconds = max(0, int((ended - started).total_seconds()))
        wakeup = CareEvent(
            baby_id=baby.id,
            kind="wakeup",
            recorded_at=ended,
            reporter_user_id=reporter.id,
        )
        self._gateway.add(wakeup)
        self._gateway.delete(timer)
        self._push.notify_care_event_activity(
            baby=baby, event=wakeup, reporter=reporter, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(sleep_event)
        self._gateway.refresh(wakeup)
        return SleepTimerStopOut(
            sleep=self._present.event_out(sleep_event),
            wakeup=self._present.event_out(wakeup),
        )

    def cancel_timer(self, *, baby_id: int) -> None:
        timer = self._gateway.active_sleep_timer(baby_id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No sleep timer running")
        event = None
        if timer.sleep_event_id is not None:
            event = self._gateway.get(timer.sleep_event_id)
        self._gateway.delete(timer)
        self._gateway.flush()
        if event is not None and event.baby_id == baby_id:
            self._gateway.delete(event)
        self._gateway.commit()

    def _sleep_event_for_timer(
        self, baby: Baby, reporter: User, timer: SleepTimer, started: datetime
    ) -> CareEvent:
        if timer.sleep_event_id is not None:
            event = self._gateway.get(timer.sleep_event_id)
            if event is not None and event.baby_id == baby.id and event.kind == "sleep":
                return event
        event = CareEvent(
            baby_id=baby.id,
            kind="sleep",
            recorded_at=started,
            reporter_user_id=reporter.id,
        )
        self._gateway.add(event)
        return event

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
