from abc import ABC, abstractmethod
from datetime import datetime

from ....gateways.care import CareGateway
from ..nudge import ActiveNudge


class CareNudgeStrategy(ABC):
    """One care-nudge kind."""

    kind: str
    pref_key: str

    def __init__(self, care: CareGateway) -> None:
        self._care = care

    @abstractmethod
    def collect(
        self,
        baby_id: int,
        baby_name: str,
        threshold: float,
        now: datetime,
        locale: str,
    ) -> ActiveNudge | None:
        raise NotImplementedError
