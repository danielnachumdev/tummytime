from abc import ABC, abstractmethod
from datetime import datetime

from ....db.models import Baby, ReminderRule, User
from ....gateways.care import CareGateway
from ....gateways.reminders import ReminderGateway
from .hit import ReminderHit


class ReminderStrategy(ABC):
    """One reminder kind: whether it should fire, and the push copy."""

    kind: str

    def __init__(self, care: CareGateway, reminders: ReminderGateway) -> None:
        self._care = care
        self._reminders = reminders

    @abstractmethod
    def hit(self, rule: ReminderRule, baby: Baby, now: datetime) -> ReminderHit | None:
        raise NotImplementedError

    @abstractmethod
    def copy(self, rule: ReminderRule, baby: Baby, user: User, hit: ReminderHit) -> tuple[str, str]:
        raise NotImplementedError
