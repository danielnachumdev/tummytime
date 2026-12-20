from datetime import datetime

from ....db.models import Baby, ReminderRule, User
from ....i18n.locale import UserLocale
from ....i18n.notification_copy import NotificationCopy
from ....utils.baby_names import BabyNames
from .base import ReminderStrategy
from .gap import GapReminder
from .hit import ReminderHit

DIAPER_KINDS = ("pee", "poop")


class DiaperGapReminder(ReminderStrategy):
    kind = "diaper_gap"

    def hit(self, rule: ReminderRule, baby: Baby, now: datetime) -> ReminderHit | None:
        return GapReminder(self._care).hit(baby, now, DIAPER_KINDS, rule.threshold_hours, 4.0)

    def copy(self, rule: ReminderRule, baby: Baby, user: User, hit: ReminderHit) -> tuple[str, str]:
        return NotificationCopy.diaper_gap_reminder(
            baby_name=BabyNames.display(baby, UserLocale.for_user(user)),
            hours=hit.hours or 0.0,
            locale=UserLocale.for_user(user),
        )
