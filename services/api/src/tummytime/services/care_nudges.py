"""Gentle care nudges: soft gap notices for feeds, diapers, and measurements.

Copy stays “no … logged” — never claims what the baby needs. Prefs live in
``users.preferences_json``. Push uses kind ``care_nudge``.
"""

import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from ..db.models import User
from ..gateways.auth import AuthGateway
from ..gateways.babies import BabyGateway
from ..gateways.care import CareGateway
from ..gateways.reminders import ReminderGateway
from ..i18n.locale import UserLocale
from ..i18n.notification_copy import NotificationCopy
from .push import PushNotifier

logger = logging.getLogger(__name__)

FEED_KINDS = ("feed_left", "feed_right", "feed_bottle")
DIAPER_KINDS = ("pee", "poop")

DEFAULT_FEED_HOURS = 3.0
DEFAULT_DIAPER_HOURS = 4.0
DEFAULT_MEASUREMENT_DAYS = 14
NUDGE_COOLDOWN = timedelta(hours=12)


@dataclass(frozen=True)
class ActiveNudge:
    key: str
    kind: str  # feed_gap | diaper_gap | measurement_gap
    baby_id: int
    baby_name: str
    title: str
    body: str
    url: str


class CareNudgeService:
    def __init__(self, db: Session) -> None:
        self._auth = AuthGateway(db)
        self._babies = BabyGateway(db)
        self._care = CareGateway(db)
        self._reminders = ReminderGateway(db)
        self._push = PushNotifier(db)

    @staticmethod
    def prefs(user: User) -> dict[str, bool]:
        raw = CareNudgeService._prefs(user)
        master = CareNudgeService._pref_bool(raw, "nudges_enabled", False)
        return {
            "nudges_enabled": master,
            "nudges_push": CareNudgeService._pref_bool(raw, "nudges_push", True),
            "nudges_in_app": CareNudgeService._pref_bool(raw, "nudges_in_app", True),
            "nudge_feed_gap": CareNudgeService._pref_bool(raw, "nudge_feed_gap", True),
            "nudge_diaper_gap": CareNudgeService._pref_bool(raw, "nudge_diaper_gap", True),
            "nudge_measurement_gap": CareNudgeService._pref_bool(
                raw, "nudge_measurement_gap", True
            ),
        }

    def collect_active(
        self,
        *,
        family_id: int,
        prefs: dict[str, bool],
        now: datetime | None = None,
        locale: str = UserLocale.DEFAULT,
    ) -> list[ActiveNudge]:
        if not prefs.get("nudges_enabled"):
            return []
        now = now or datetime.now(UTC)
        feed_h, diaper_h, measure_d = self._gap_thresholds(family_id)
        out: list[ActiveNudge] = []
        for baby in self._babies.list_active(family_id, order_by_id=True):
            if prefs.get("nudge_feed_gap", True):
                nudge = self._feed_nudge(baby.id, baby.name, feed_h, now, locale)
                if nudge is not None:
                    out.append(nudge)
            if prefs.get("nudge_diaper_gap", True):
                nudge = self._diaper_nudge(baby.id, baby.name, diaper_h, now, locale)
                if nudge is not None:
                    out.append(nudge)
            if prefs.get("nudge_measurement_gap", True):
                nudge = self._measurement_nudge(
                    baby.id, baby.name, measure_d, now, locale
                )
                if nudge is not None:
                    out.append(nudge)
        return out

    def evaluate(self) -> int:
        """Push enabled care nudges to opted-in users. Returns notify count."""
        now = datetime.now(UTC)
        fired = 0
        users_by_family: dict[int, list[User]] = {}
        for membership in self._auth.list_memberships():
            user = self._auth.get_user(membership.user_id)
            if user is None or user.disabled_at is not None:
                continue
            users_by_family.setdefault(membership.family_id, []).append(user)

        for family_id, users in users_by_family.items():
            quiet_start, quiet_end = self._quiet_hours(family_id)
            if self._in_quiet_hours(now, quiet_start, quiet_end):
                continue
            for user in users:
                fired += self._notify_user(user, family_id, now)
        if fired:
            self._auth.commit()
            logger.info("Care nudges fired %s notification(s)", fired)
        return fired

    def _notify_user(self, user: User, family_id: int, now: datetime) -> int:
        prefs = self.prefs(user)
        if not prefs["nudges_enabled"] or not prefs["nudges_push"]:
            return 0
        raw = self._prefs(user)
        last_map = raw.get("nudge_last")
        if not isinstance(last_map, dict):
            last_map = {}
        fired = 0
        changed = False
        for nudge in self.collect_active(
            family_id=family_id,
            prefs=prefs,
            now=now,
            locale=UserLocale.for_user(user),
        ):
            if self._cooling_down(last_map.get(nudge.key), now):
                continue
            self._push.notify_user(
                user_id=user.id,
                kind="care_nudge",
                title=nudge.title,
                body=nudge.body,
                url=nudge.url,
            )
            last_map[nudge.key] = now.isoformat().replace("+00:00", "Z")
            fired += 1
            changed = True
        if changed:
            raw["nudge_last"] = last_map
            user.preferences_json = json.dumps(raw)
        return fired

    def _feed_nudge(
        self, baby_id: int, baby_name: str, threshold: float, now: datetime, locale: str
    ) -> ActiveNudge | None:
        last = self._care.last_event_at(baby_id, FEED_KINDS)
        if last is None:
            return None
        hours = (now - self._aware(last)).total_seconds() / 3600.0
        if hours < threshold:
            return None
        title, body = NotificationCopy.feed_nudge(
            baby_name=baby_name, hours=hours, locale=locale
        )
        return ActiveNudge(
            key=f"feed_gap:{baby_id}",
            kind="feed_gap",
            baby_id=baby_id,
            baby_name=baby_name,
            title=title,
            body=body,
            url=f"/babies/{baby_id}/log",
        )

    def _diaper_nudge(
        self, baby_id: int, baby_name: str, threshold: float, now: datetime, locale: str
    ) -> ActiveNudge | None:
        last = self._care.last_event_at(baby_id, DIAPER_KINDS)
        if last is None:
            return None
        hours = (now - self._aware(last)).total_seconds() / 3600.0
        if hours < threshold:
            return None
        title, body = NotificationCopy.diaper_nudge(
            baby_name=baby_name, hours=hours, locale=locale
        )
        return ActiveNudge(
            key=f"diaper_gap:{baby_id}",
            kind="diaper_gap",
            baby_id=baby_id,
            baby_name=baby_name,
            title=title,
            body=body,
            url=f"/babies/{baby_id}/log",
        )

    def _measurement_nudge(
        self, baby_id: int, baby_name: str, cadence_days: int, now: datetime, locale: str
    ) -> ActiveNudge | None:
        last = self._care.last_measurement_at(baby_id)
        if last is None:
            return None
        days = (now - self._aware(last)).total_seconds() / 86400.0
        if days < cadence_days:
            return None
        title, body = NotificationCopy.measurement_nudge(
            baby_name=baby_name, days=int(days), locale=locale
        )
        return ActiveNudge(
            key=f"measurement_gap:{baby_id}",
            kind="measurement_gap",
            baby_id=baby_id,
            baby_name=baby_name,
            title=title,
            body=body,
            url=f"/babies/{baby_id}",
        )

    def _gap_thresholds(self, family_id: int) -> tuple[float, float, int]:
        feed_h = DEFAULT_FEED_HOURS
        diaper_h = DEFAULT_DIAPER_HOURS
        measure_d = DEFAULT_MEASUREMENT_DAYS
        for rule in self._reminders.list_rules(family_id):
            if rule.kind == "feed_gap" and rule.threshold_hours is not None:
                feed_h = float(rule.threshold_hours)
            elif rule.kind == "diaper_gap" and rule.threshold_hours is not None:
                diaper_h = float(rule.threshold_hours)
            elif rule.kind == "measurement_cadence" and rule.cadence_days is not None:
                measure_d = int(rule.cadence_days)
        return feed_h, diaper_h, measure_d

    def _quiet_hours(self, family_id: int) -> tuple[int | None, int | None]:
        rule = self._reminders.rule_for_kind(family_id, "feed_gap")
        if rule is None:
            return 22, 7
        return rule.quiet_hours_start, rule.quiet_hours_end

    @staticmethod
    def _cooling_down(prev: object, now: datetime) -> bool:
        if not isinstance(prev, str):
            return False
        try:
            prev_dt = CareNudgeService._aware(datetime.fromisoformat(prev))
        except ValueError:
            return False
        return now - prev_dt < NUDGE_COOLDOWN

    @staticmethod
    def _prefs(user: User) -> dict:
        try:
            data = json.loads(user.preferences_json or "{}")
            return data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            return {}

    @staticmethod
    def _pref_bool(prefs: dict, key: str, default: bool) -> bool:
        value = prefs.get(key)
        if value is None:
            return default
        return bool(value)

    @staticmethod
    def _aware(ts: datetime) -> datetime:
        if ts.tzinfo is None:
            return ts.replace(tzinfo=UTC)
        return ts.astimezone(UTC)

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
