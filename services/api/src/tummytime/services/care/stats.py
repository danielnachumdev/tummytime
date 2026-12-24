from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import CareEvent, User
from ...gateways.care import CareGateway
from ...schemas import CareStatsOut
from ...utils.diaper_counts import diaper_change_count
from ...utils.user_timezone import iana_for_user
from .kinds import CareEventKinds
from .presenter import CarePresenter
from .sleep_totals import current_sleep_status, sleep_and_awake_seconds, window_start_at


class CareStatsService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)

    def stats(
        self,
        baby_id: int,
        window: str,
        tz_offset_minutes: int = 0,
        user: User | None = None,
    ) -> CareStatsOut:
        now = datetime.now(UTC)
        window, window_start = window_start_at(
            window, now, tz_offset_minutes, timezone=iana_for_user(user)
        )
        events = self._gateway.list_events(baby_id)
        counts, last_by_kind = self._count(events, window_start.timestamp())
        timer = self._gateway.active_sleep_timer(baby_id)
        sleep_seconds, awake_seconds = sleep_and_awake_seconds(
            events,
            window_start=window_start,
            now=now,
            active_started_at=timer.started_at if timer else None,
        )
        rest = current_sleep_status(
            events,
            now=now,
            active_started_at=timer.started_at if timer else None,
        )
        return CareStatsOut(
            window=window,
            counts=counts,
            last_by_kind=last_by_kind,
            hours_since=self._hours_since(last_by_kind, now),
            sleep_duration_seconds=sleep_seconds,
            awake_seconds=awake_seconds,
            diaper_changes=diaper_change_count(events, since=window_start),
            sleep_status=rest[0] if rest else None,
            sleep_status_since=rest[1] if rest else None,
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
    def _window_start(
        window: str, now: datetime, tz_offset_minutes: int = 0
    ) -> tuple[str, float]:
        name, start = window_start_at(window, now, tz_offset_minutes)
        return name, start.timestamp()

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
