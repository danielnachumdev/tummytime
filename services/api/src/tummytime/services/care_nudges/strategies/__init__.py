from ....gateways.care import CareGateway
from .base import CareNudgeStrategy
from .diaper_gap import DiaperGapNudge
from .feed_gap import FeedGapNudge
from .measurement_gap import MeasurementGapNudge


class CareNudgeStrategies:
    """Default care-nudge registry."""

    @staticmethod
    def default(care: CareGateway) -> list[CareNudgeStrategy]:
        return [
            FeedGapNudge(care),
            DiaperGapNudge(care),
            MeasurementGapNudge(care),
        ]


__all__ = [
    "CareNudgeStrategies",
    "CareNudgeStrategy",
    "DiaperGapNudge",
    "FeedGapNudge",
    "MeasurementGapNudge",
]
