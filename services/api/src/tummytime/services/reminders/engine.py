import logging
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import Baby, ReminderRule, Tip, User
from ...gateways.babies import BabyGateway
from ...gateways.care import CareGateway
from ...gateways.reminders import ReminderGateway
from ...i18n.locale import UserLocale
from ...i18n.notification_copy import NotificationCopy
from ...utils.baby_age import baby_age_days
from ..push import PushNotifier

logger = logging.getLogger(__name__)

FEED_KINDS = ("feed_left", "feed_right", "feed_bottle")
DIAPER_KINDS = ("pee", "poop")


class ReminderEngine:
    def __init__(self, db: Session) -> None:
        self._reminders = ReminderGateway(db)
        self._care = CareGateway(db)
        self._babies = BabyGateway(db)
        self._push = PushNotifier(db)

    def evaluate(self) -> int:
        now = datetime.now(UTC)
        fired = 0
        for rule in self._reminders.list_enabled():
            if self._in_quiet_hours(now, rule.quiet_hours_start, rule.quiet_hours_end):
                continue
            if self._recently_fired(rule, now):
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
        for rule in self._default_rules(family_id):
            if rule.kind not in existing:
                self._reminders.add(rule)
        self._reminders.commit()

    def _maybe_fire(self, rule: ReminderRule, baby: Baby, now: datetime) -> bool:
        hit = self._reminder_hit(rule, baby, now)
        if hit is None:
            return False
        url, hours, cadence, tip = hit
        for user in self._reminders.family_users(rule.family_id):
            title, body = self._reminder_copy(
                rule, baby, user, hours=hours, cadence=cadence, tip=tip
            )
            self._push.notify_user(
                user_id=user.id,
                kind=rule.kind,
                title=title,
                body=body,
                url=url,
            )
        return True

    def _reminder_hit(
        self, rule: ReminderRule, baby: Baby, now: datetime
    ) -> tuple[str, float | None, int | None, Tip | None] | None:
        kind = rule.kind
        if kind == "feed_gap":
            return self._gap_hit(baby, now, FEED_KINDS, rule.threshold_hours, 3.0)
        if kind == "diaper_gap":
            return self._gap_hit(baby, now, DIAPER_KINDS, rule.threshold_hours, 4.0)
        if kind == "daily_tip":
            return self._daily_tip_hit(rule, baby, now)
        if kind == "measurement_cadence":
            return self._measurement_hit(rule, baby, now)
        if kind == "custom":
            return self._custom_hit(rule, baby, now)
        return None

    def _gap_hit(
        self,
        baby: Baby,
        now: datetime,
        kinds: tuple[str, ...],
        threshold_hours: float | None,
        default_hours: float,
    ) -> tuple[str, float | None, int | None, Tip | None] | None:
        threshold = threshold_hours if threshold_hours is not None else default_hours
        hours = self._hours_since(self._care.last_event_at(baby.id, kinds), now)
        if hours is None or hours < threshold:
            return None
        return f"/babies/{baby.id}/log", hours, None, None

    def _daily_tip_hit(
        self, rule: ReminderRule, baby: Baby, now: datetime
    ) -> tuple[str, float | None, int | None, Tip | None] | None:
        hours = self._hours_since(rule.last_fired_at, now)
        if hours is not None and hours < 20:
            return None
        age = baby_age_days(baby.birth_date)
        tip = self._reminders.tip_for_age(age)
        if tip is None:
            return None
        return f"/babies/{baby.id}/tips", None, None, tip

    def _measurement_hit(
        self, rule: ReminderRule, baby: Baby, now: datetime
    ) -> tuple[str, float | None, int | None, Tip | None] | None:
        cadence = rule.cadence_days if rule.cadence_days is not None else 7
        last_m = self._care.last_measurement_at(baby.id)
        if last_m is not None:
            recorded = last_m if last_m.tzinfo else last_m.replace(tzinfo=UTC)
            if (now - recorded).days < cadence:
                return None
        return f"/babies/{baby.id}/growth", None, cadence, None

    def _custom_hit(
        self, rule: ReminderRule, baby: Baby, now: datetime
    ) -> tuple[str, float | None, int | None, Tip | None] | None:
        if rule.fire_at is None:
            return None
        fire_at = rule.fire_at if rule.fire_at.tzinfo else rule.fire_at.replace(tzinfo=UTC)
        if now < fire_at:
            return None
        if rule.last_fired_at is not None:
            return None
        return f"/babies/{baby.id}", None, None, None

    def _reminder_copy(
        self,
        rule: ReminderRule,
        baby: Baby,
        user: User,
        *,
        hours: float | None,
        cadence: int | None,
        tip: Tip | None,
    ) -> tuple[str, str]:
        locale = UserLocale.for_user(user)
        kind = rule.kind
        if kind == "feed_gap":
            return NotificationCopy.feed_gap_reminder(
                baby_name=baby.name, hours=hours or 0.0, locale=locale
            )
        if kind == "diaper_gap":
            return NotificationCopy.diaper_gap_reminder(
                baby_name=baby.name, hours=hours or 0.0, locale=locale
            )
        if kind == "daily_tip" and tip is not None:
            return NotificationCopy.daily_tip(
                title_en=tip.title_en,
                body_en=tip.body_en,
                title_he=tip.title_he,
                body_he=tip.body_he,
                locale=locale,
            )
        if kind == "measurement_cadence":
            return NotificationCopy.measurement_reminder(
                baby_name=baby.name, cadence_days=cadence or 7, locale=locale
            )
        return NotificationCopy.custom_reminder(
            title=rule.custom_title, body=rule.custom_body, locale=locale
        )

    @staticmethod
    def _default_rules(family_id: int) -> list[ReminderRule]:
        return [
            ReminderRule(
                family_id=family_id,
                kind="feed_gap",
                enabled=True,
                threshold_hours=3.0,
                quiet_hours_start=22,
                quiet_hours_end=6,
            ),
            ReminderRule(
                family_id=family_id,
                kind="diaper_gap",
                enabled=True,
                threshold_hours=4.0,
                quiet_hours_start=22,
                quiet_hours_end=6,
            ),
            ReminderRule(
                family_id=family_id,
                kind="daily_tip",
                enabled=True,
                quiet_hours_start=22,
                quiet_hours_end=8,
            ),
            ReminderRule(
                family_id=family_id,
                kind="measurement_cadence",
                enabled=True,
                cadence_days=7,
            ),
        ]

    @staticmethod
    def _recently_fired(rule: ReminderRule, now: datetime) -> bool:
        if not rule.last_fired_at:
            return False
        last = rule.last_fired_at
        if last.tzinfo is None:
            last = last.replace(tzinfo=UTC)
        return (now - last).total_seconds() < 30 * 60

    @staticmethod
    def _hours_since(ts: datetime | None, now: datetime) -> float | None:
        if ts is None:
            return None
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=UTC)
        return (now - ts).total_seconds() / 3600.0

    @staticmethod
    def _in_quiet_hours(now: datetime, start: int | None, end: int | None) -> bool:
        if start is None or end is None:
            return False
        hour = now.hour
        if start == end:
            return False
        if start < end:
            return start <= hour < end
        return hour >= start or hour < end
