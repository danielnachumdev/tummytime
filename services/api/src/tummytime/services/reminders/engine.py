from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import Baby, ReminderRule
from ...gateways.babies import BabyGateway
from ...gateways.care import CareGateway
from ...gateways.reminders import ReminderGateway
from ...utils.user_timezone import iana_for_user
from ..push import PushNotifier
from .clock import ReminderClock
from .defaults import ReminderDefaults
from .strategies import ReminderStrategies


class ReminderEngine:
    def __init__(self, db: Session) -> None:
        self._reminders = ReminderGateway(db)
        self._care = CareGateway(db)
        self._babies = BabyGateway(db)
        self._push = PushNotifier(db)
        self._strategies = ReminderStrategies.default(self._care, self._reminders)

    def evaluate(self) -> int:
        now = datetime.now(UTC)
        fired = 0
        for rule in self._reminders.list_enabled():
            users = [
                user
                for user in self._reminders.family_users(rule.family_id)
                if user.disabled_at is None
            ]
            if users and all(
                ReminderClock.in_quiet_hours(
                    now,
                    rule.quiet_hours_start,
                    rule.quiet_hours_end,
                    iana_for_user(user),
                )
                for user in users
            ):
                continue
            if ReminderClock.recently_fired(rule.last_fired_at, now):
                continue
            for baby in self._babies.list_active(rule.family_id, baby_id=rule.baby_id):
                if self._maybe_fire(rule, baby, now):
                    fired += 1
                    rule.last_fired_at = now
                    break
        self._reminders.commit()
        return fired

    def ensure_default_rules(self, family_id: int) -> None:
        existing = {rule.kind for rule in self._reminders.list_rules(family_id)}
        for rule in ReminderDefaults.rules(family_id):
            if rule.kind not in existing:
                self._reminders.add(rule)
        self._reminders.commit()

    def _maybe_fire(self, rule: ReminderRule, baby: Baby, now: datetime) -> bool:
        strategy = self._strategies.get(rule.kind)
        if strategy is None:
            return False
        hit = strategy.hit(rule, baby, now)
        if hit is None:
            return False
        for user in self._reminders.family_users(rule.family_id):
            if user.disabled_at is not None:
                continue
            if ReminderClock.in_quiet_hours(
                now, rule.quiet_hours_start, rule.quiet_hours_end, iana_for_user(user)
            ):
                continue
            title, body = strategy.copy(rule, baby, user, hit)
            self._push.notify_user(
                user_id=user.id,
                kind=rule.kind,
                title=title,
                body=body,
                url=hit.url,
            )
        return True
