from datetime import datetime

from ....db.models import Baby
from ....gateways.care import CareGateway
from ..clock import ReminderClock
from .hit import ReminderHit


class GapReminder:
    """Shared last-event gap check for feed and diaper reminders."""

    def __init__(self, care: CareGateway) -> None:
        self._care = care

    def hit(
        self,
        baby: Baby,
        now: datetime,
        kinds: tuple[str, ...],
        threshold_hours: float | None,
        default_hours: float,
    ) -> ReminderHit | None:
        threshold = threshold_hours if threshold_hours is not None else default_hours
        hours = ReminderClock.hours_since(self._care.last_event_at(baby.id, kinds), now)
        if hours is None or hours < threshold:
            return None
        return ReminderHit(url=f"/babies/{baby.id}/log", hours=hours)
