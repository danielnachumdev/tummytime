from datetime import datetime

from ....db.models import Baby, ReminderRule, User
from ....i18n.locale import UserLocale
from ....i18n.notification_copy import NotificationCopy
from ....utils.baby_names import BabyNames
from ..clock import ReminderClock
from .base import ReminderStrategy
from .hit import ReminderHit


class MeasurementCadenceReminder(ReminderStrategy):
    kind = "measurement_cadence"

    def hit(self, rule: ReminderRule, baby: Baby, now: datetime) -> ReminderHit | None:
        cadence = rule.cadence_days if rule.cadence_days is not None else 7
        last = self._care.last_measurement_at(baby.id)
        if last is not None and (now - ReminderClock.aware(last)).days < cadence:
            return None
        return ReminderHit(url=f"/babies/{baby.id}/growth", cadence=cadence)

    def copy(self, rule: ReminderRule, baby: Baby, user: User, hit: ReminderHit) -> tuple[str, str]:
        return NotificationCopy.measurement_reminder(
            baby_name=BabyNames.display(baby, UserLocale.for_user(user)),
            cadence_days=hit.cadence or 7,
            locale=UserLocale.for_user(user),
        )
