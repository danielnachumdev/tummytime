from datetime import datetime

from ....db.models import Baby, ReminderRule, User
from ....i18n.locale import UserLocale
from ....i18n.notification_copy import NotificationCopy
from ....utils.baby_age import baby_age_days
from ..clock import ReminderClock
from .base import ReminderStrategy
from .hit import ReminderHit


class DailyTipReminder(ReminderStrategy):
    kind = "daily_tip"

    def hit(self, rule: ReminderRule, baby: Baby, now: datetime) -> ReminderHit | None:
        hours = ReminderClock.hours_since(rule.last_fired_at, now)
        if hours is not None and hours < 20:
            return None
        tip = self._reminders.tip_for_age(baby_age_days(baby.birth_date))
        if tip is None:
            return None
        return ReminderHit(url=f"/babies/{baby.id}/tips", tip=tip)

    def copy(self, rule: ReminderRule, baby: Baby, user: User, hit: ReminderHit) -> tuple[str, str]:
        tip = hit.tip
        if tip is None:
            return NotificationCopy.custom_reminder(
                title=rule.custom_title,
                body=rule.custom_body,
                locale=UserLocale.for_user(user),
            )
        return NotificationCopy.daily_tip(
            title_en=tip.title_en,
            body_en=tip.body_en,
            title_he=tip.title_he,
            body_he=tip.body_he,
            locale=UserLocale.for_user(user),
        )
