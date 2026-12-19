from ....gateways.care import CareGateway
from ....gateways.reminders import ReminderGateway
from .base import ReminderStrategy
from .custom import CustomReminder
from .daily_tip import DailyTipReminder
from .diaper_gap import DiaperGapReminder
from .feed_gap import FeedGapReminder
from .hit import ReminderHit
from .measurement_cadence import MeasurementCadenceReminder


class ReminderStrategies:
    """Default reminder-kind registry."""

    @staticmethod
    def default(care: CareGateway, reminders: ReminderGateway) -> dict[str, ReminderStrategy]:
        strategies: list[ReminderStrategy] = [
            FeedGapReminder(care, reminders),
            DiaperGapReminder(care, reminders),
            DailyTipReminder(care, reminders),
            MeasurementCadenceReminder(care, reminders),
            CustomReminder(care, reminders),
        ]
        return {strategy.kind: strategy for strategy in strategies}


__all__ = [
    "CustomReminder",
    "DailyTipReminder",
    "DiaperGapReminder",
    "FeedGapReminder",
    "MeasurementCadenceReminder",
    "ReminderHit",
    "ReminderStrategies",
    "ReminderStrategy",
]
