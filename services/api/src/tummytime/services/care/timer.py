from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Baby, CareEvent, TummytimeTimer, User
from ...gateways.care import CareGateway
from ...schemas import (
    CareEventOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
)
from ..push import PushNotifier
from .presenter import CarePresenter


class CareTimerService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._push = PushNotifier(db)
        self._present = CarePresenter(self._gateway)

    def timer_status(self, baby_id: int) -> TummytimeTimerStatusOut:
        timer = self._gateway.active_timer(baby_id)
        return TummytimeTimerStatusOut(timer=self._present.timer_out(timer) if timer else None)

    def start_timer(
        self, *, baby_id: int, user_id: int, body: TummytimeTimerStart
    ) -> TummytimeTimerOut:
        if self._gateway.active_timer(baby_id) is not None:
            raise HTTPException(status_code=409, detail="Tummy time timer already running")
        timer = TummytimeTimer(
            baby_id=baby_id,
            started_at=datetime.now(UTC),
            started_by_user_id=user_id,
            notes=body.notes,
        )
        return self._present.timer_out(self._gateway.commit_refresh(self._gateway.add(timer)))

    def stop_timer(self, *, baby: Baby, reporter: User) -> CareEventOut:
        timer = self._gateway.active_timer(baby.id)
        if timer is None:
            raise HTTPException(status_code=404, detail="No tummy time timer running")
        event = self._event_from_timer(baby, reporter, timer)
        self._gateway.add(event)
        self._gateway.delete(timer)
        self._push.notify_care_event_activity(
            baby=baby, event=event, reporter=reporter, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._present.event_out(event)

    @staticmethod
    def _event_from_timer(baby: Baby, reporter: User, timer: TummytimeTimer) -> CareEvent:
        started = CarePresenter.aware(timer.started_at)
        now = datetime.now(UTC)
        return CareEvent(
            baby_id=baby.id,
            kind="tummytime",
            recorded_at=now,
            duration_seconds=max(0, int((now - started).total_seconds())),
            notes=timer.notes,
            reporter_user_id=reporter.id,
        )
