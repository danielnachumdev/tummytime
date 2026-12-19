from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Baby, CareEvent, User
from ...gateways.care import CareGateway
from ...schemas import CareEventCreate, CareEventOut, CareEventUpdate
from ..push import PushNotifier
from .presenter import CarePresenter


class CareEventService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._push = PushNotifier(db)
        self._present = CarePresenter(self._gateway)

    def create_event(self, *, baby: Baby, body: CareEventCreate, reporter: User) -> CareEventOut:
        event = CareEvent(
            baby_id=baby.id,
            kind=body.kind,
            recorded_at=body.recorded_at or datetime.now(UTC),
            duration_seconds=body.duration_seconds,
            notes=body.notes,
            reporter_user_id=reporter.id,
        )
        self._gateway.add(event)
        self._push.notify_care_event_activity(
            baby=baby, event=event, reporter=reporter, action="logged"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._present.event_out(event)

    def update_event(
        self, *, baby: Baby, event_id: int, body: CareEventUpdate, reporter: User
    ) -> CareEventOut:
        event = self._require_event(baby.id, event_id)
        self._apply_update(event, body, reporter)
        self._push.notify_care_event_activity(
            baby=baby, event=event, reporter=reporter, action="updated"
        )
        self._gateway.commit()
        self._gateway.refresh(event)
        return self._present.event_out(event)

    def list_events(self, baby_id: int, *, limit: int = 100) -> list[CareEventOut]:
        limit = max(1, min(limit, 500))
        return [
            self._present.event_out(event)
            for event in self._gateway.list_events(baby_id, limit=limit)
        ]

    def delete_event(self, *, baby_id: int, event_id: int) -> None:
        event = self._require_event(baby_id, event_id)
        self._gateway.delete(event)
        self._gateway.commit()

    def _require_event(self, baby_id: int, event_id: int) -> CareEvent:
        event = self._gateway.get(event_id)
        if event is None or event.baby_id != baby_id:
            raise HTTPException(status_code=404, detail="Event not found")
        return event

    @staticmethod
    def _apply_update(event: CareEvent, body: CareEventUpdate, reporter: User) -> None:
        data = body.model_dump(exclude_unset=True)
        if "kind" in data and data["kind"] is not None:
            event.kind = data["kind"]
        if "recorded_at" in data and data["recorded_at"] is not None:
            event.recorded_at = data["recorded_at"]
        if "duration_seconds" in data:
            event.duration_seconds = data["duration_seconds"]
        if "notes" in data:
            event.notes = data["notes"]
        event.reporter_user_id = reporter.id
