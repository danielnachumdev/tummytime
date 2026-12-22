from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Baby, CareEvent, User
from ...gateways.care import CareGateway
from ...schemas import CareEventCreate, CareEventOut, CareEventUpdate
from ..push import PushNotifier
from .details import CareEventDetails
from .presenter import CarePresenter
from .sleep_wake import (
    end_sleep_for_wake,
    implies_wake,
    restore_sleep_after_wake_removed,
    sync_sleep_after_wake_edit,
)


class CareEventService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._push = PushNotifier(db)
        self._present = CarePresenter(self._gateway)
        self._details = CareEventDetails()

    def create_event(self, *, baby: Baby, body: CareEventCreate, reporter: User) -> CareEventOut:
        details = self._details.normalize(
            body.kind,
            amount=body.amount,
            amount_unit=body.amount_unit,
            label=body.label,
            detail=body.detail,
            milk_kind=body.milk_kind,
            start_side=body.start_side,
        )
        event = CareEvent(
            baby_id=baby.id,
            kind=body.kind,
            recorded_at=body.recorded_at or datetime.now(UTC),
            duration_seconds=body.duration_seconds,
            notes=body.notes,
            reporter_user_id=reporter.id,
            **details,
        )
        self._gateway.add(event)
        self._gateway.flush()
        if implies_wake(event.kind):
            end_sleep_for_wake(self._gateway, baby.id, event.recorded_at)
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
        old_kind = event.kind
        old_at = event.recorded_at
        self._apply_update(event, body, reporter)
        self._gateway.flush()
        sync_sleep_after_wake_edit(
            self._gateway,
            baby.id,
            old_kind=old_kind,
            old_at=old_at,
            new_kind=event.kind,
            new_at=event.recorded_at,
        )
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
        deleted_kind = event.kind
        deleted_at = event.recorded_at
        timer = self._gateway.active_sleep_timer(baby_id)
        if timer is not None and timer.sleep_event_id == event.id:
            self._gateway.delete(timer)
            self._gateway.flush()
        feed_timer = self._gateway.active_feed_timer(baby_id)
        if feed_timer is not None and feed_timer.feed_event_id == event.id:
            self._gateway.delete(feed_timer)
            self._gateway.flush()
        self._gateway.delete(event)
        self._gateway.flush()
        restore_sleep_after_wake_removed(
            self._gateway,
            baby_id,
            removed_kind=deleted_kind,
            removed_at=deleted_at,
        )
        self._gateway.commit()

    def _require_event(self, baby_id: int, event_id: int) -> CareEvent:
        event = self._gateway.get(event_id)
        if event is None or event.baby_id != baby_id:
            raise HTTPException(status_code=404, detail="Event not found")
        return event

    def _apply_update(self, event: CareEvent, body: CareEventUpdate, reporter: User) -> None:
        data = body.model_dump(exclude_unset=True)
        if "kind" in data and data["kind"] is not None:
            event.kind = data["kind"]
        if "recorded_at" in data and data["recorded_at"] is not None:
            event.recorded_at = data["recorded_at"]
        if "duration_seconds" in data:
            event.duration_seconds = data["duration_seconds"]
        if "notes" in data:
            event.notes = data["notes"]
        details = self._details.normalize(
            event.kind,
            amount=data.get("amount", event.amount),
            amount_unit=data.get("amount_unit", event.amount_unit),
            label=data.get("label", event.label),
            detail=data.get("detail", event.detail),
            milk_kind=data.get("milk_kind", event.milk_kind),
            start_side=data.get("start_side", event.start_side),
        )
        event.amount = details["amount"]
        event.amount_unit = details["amount_unit"]
        event.label = details["label"]
        event.detail = details["detail"]
        event.milk_kind = details["milk_kind"]
        event.start_side = details["start_side"]
        event.reporter_user_id = reporter.id
