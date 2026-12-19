from dataclasses import dataclass

from ....db.models import Tip


@dataclass(frozen=True)
class ReminderHit:
    url: str
    hours: float | None = None
    cadence: int | None = None
    tip: Tip | None = None
