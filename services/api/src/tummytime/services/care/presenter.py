from datetime import UTC, datetime

from ...db.models import CareEvent, FeedTimer, SleepTimer, TummytimeTimer
from ...gateways.care import CareGateway
from ...schemas import CareEventOut, FeedTimerOut, SleepTimerOut, TummytimeTimerOut


class CarePresenter:
    """Map care rows to API payloads."""

    def __init__(self, gateway: CareGateway) -> None:
        self._gateway = gateway

    def event_out(self, event: CareEvent) -> CareEventOut:
        return CareEventOut(
            id=event.id,
            baby_id=event.baby_id,
            kind=event.kind,
            recorded_at=event.recorded_at,
            duration_seconds=event.duration_seconds,
            notes=event.notes,
            amount=event.amount,
            amount_unit=event.amount_unit,
            label=event.label,
            detail=event.detail,
            milk_kind=event.milk_kind,
            start_side=event.start_side,
            reporter_user_id=event.reporter_user_id,
            reporter_display_name=self.reporter_display_name(event.reporter_user_id),
        )

    def timer_out(self, timer: TummytimeTimer) -> TummytimeTimerOut:
        return TummytimeTimerOut(
            baby_id=timer.baby_id,
            started_at=timer.started_at,
            started_by_user_id=timer.started_by_user_id,
            started_by_display_name=self.reporter_display_name(timer.started_by_user_id),
            notes=timer.notes,
        )

    def feed_timer_out(self, timer: FeedTimer) -> FeedTimerOut:
        return FeedTimerOut(
            baby_id=timer.baby_id,
            kind=_feed_kind(timer.kind),
            started_at=timer.started_at,
            started_by_user_id=timer.started_by_user_id,
            started_by_display_name=self.reporter_display_name(timer.started_by_user_id),
            feed_event_id=timer.feed_event_id,
        )

    def sleep_timer_out(self, timer: SleepTimer) -> SleepTimerOut:
        return SleepTimerOut(
            baby_id=timer.baby_id,
            started_at=timer.started_at,
            started_by_user_id=timer.started_by_user_id,
            started_by_display_name=self.reporter_display_name(timer.started_by_user_id),
            sleep_event_id=timer.sleep_event_id,
        )

    def reporter_display_name(self, user_id: int) -> str:
        user = self._gateway.get_user(user_id)
        return user.display_name if user is not None else ""

    @staticmethod
    def aware(value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


def _feed_kind(kind: str):
    if kind in {"feed_left", "feed_right", "feed_bottle"}:
        return kind
    return "feed_bottle"
