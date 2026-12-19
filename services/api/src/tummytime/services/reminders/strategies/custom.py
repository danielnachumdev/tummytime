from datetime import datetime

from ....db.models import Baby, ReminderRule, User
from ....i18n.locale import UserLocale
from ....i18n.notification_copy import NotificationCopy
from ..clock import ReminderClock
from .base import ReminderStrategy
from .hit import ReminderHit


class CustomReminder(ReminderStrategy):
    kind = "custom"

    def hit(self, rule: ReminderRule, baby: Baby, now: datetime) -> ReminderHit | None:
        if rule.fire_at is None:
            return None
        if now < ReminderClock.aware(rule.fire_at):
            return None
        if rule.last_fired_at is not None:
            return None
        return ReminderHit(url=f"/babies/{baby.id}")

    def copy(self, rule: ReminderRule, baby: Baby, user: User, hit: ReminderHit) -> tuple[str, str]:
        return NotificationCopy.custom_reminder(
            title=rule.custom_title,
            body=rule.custom_body,
            locale=UserLocale.for_user(user),
        )
