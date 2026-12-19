from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import CareEvent
from ...gateways.care import CareGateway
from ...schemas import CareStatsOut
from .kinds import CareEventKinds
from .presenter import CarePresenter


class CareStatsService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)

    def stats(self, baby_id: int, window: str) -> CareStatsOut:
        now = datetime.now(UTC)
        window, since = self._window_start(window, now)
        events = self._gateway.list_events(baby_id)
        counts, last_by_kind = self._count(events, since)
        return CareStatsOut(
            window=window,
            counts=counts,
            last_by_kind=last_by_kind,
            hours_since=self._hours_since(last_by_kind, now),
        )

    @staticmethod
    def last_by_kind(events: list[CareEvent]) -> dict[str, datetime | None]:
        last: dict[str, datetime | None] = {kind: None for kind in CareEventKinds.ORDER}
        for event in events:
            recorded = CarePresenter.aware(event.recorded_at)
            if event.kind in last and last[event.kind] is None:
                last[event.kind] = recorded
        return last

    @staticmethod
    def hours_since(
        last_by_kind: dict[str, datetime | None], now: datetime
    ) -> dict[str, float | None]:
        return CareStatsService._hours_since(last_by_kind, now)

    @staticmethod
    def _window_start(window: str, now: datetime) -> tuple[str, float]:
        if window == "7d":
            return window, now.timestamp() - 7 * 86400
        if window == "30d":
            return window, now.timestamp() - 30 * 86400
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        return "today", start.timestamp()

    @staticmethod
    def _count(
        events: list[CareEvent], since: float
    ) -> tuple[dict[str, int], dict[str, datetime | None]]:
        counts = {kind: 0 for kind in CareEventKinds.ORDER}
        last_by_kind: dict[str, datetime | None] = {kind: None for kind in CareEventKinds.ORDER}
        for event in events:
            recorded = CarePresenter.aware(event.recorded_at)
            if last_by_kind.get(event.kind) is None:
                last_by_kind[event.kind] = recorded
            if recorded.timestamp() >= since and event.kind in counts:
                counts[event.kind] += 1
        return counts, last_by_kind

    @staticmethod
    def _hours_since(
        last_by_kind: dict[str, datetime | None], now: datetime
    ) -> dict[str, float | None]:
        hours: dict[str, float | None] = {}
        for kind, ts in last_by_kind.items():
            hours[kind] = None if ts is None else round((now - ts).total_seconds() / 3600.0, 2)
        return hours
