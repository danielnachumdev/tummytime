"""Gentle care nudges: soft gap notices for feeds, diapers, and measurements.

Copy stays “no … logged” — never claims what the baby needs. Prefs live in
``users.preferences_json``. Push uses kind ``care_nudge``.
"""

import json
import logging
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import User
from ...gateways.auth import AuthGateway
from ...gateways.babies import BabyGateway
from ...gateways.care import CareGateway
from ...gateways.reminders import ReminderGateway
from ...i18n.locale import UserLocale
from ...utils.baby_names import BabyNames
from ...utils.user_timezone import iana_for_user
from ..push import PushNotifier
from ..reminders.clock import ReminderClock
from .nudge import ActiveNudge
from .prefs import CareNudgePrefs
from .strategies import CareNudgeStrategies
from .thresholds import CareNudgeThresholds

logger = logging.getLogger(__name__)


class CareNudgeService:
    def __init__(self, db: Session) -> None:
        self._auth = AuthGateway(db)
        self._babies = BabyGateway(db)
        self._care = CareGateway(db)
        self._reminders = ReminderGateway(db)
        self._push = PushNotifier(db)
        self._strategies = CareNudgeStrategies.default(self._care)
        self._thresholds = CareNudgeThresholds(self._reminders)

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
        thresholds = self._thresholds.for_family(family_id)
        out: list[ActiveNudge] = []
        for baby in self._babies.list_active(family_id, order_by_id=True):
            out.extend(
                self._for_baby(
                    baby.id, BabyNames.display(baby, locale), prefs, thresholds, now, locale
                )
            )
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
            quiet_start, quiet_end = self._thresholds.quiet_hours(family_id)
            for user in users:
                if ReminderClock.in_quiet_hours(
                    now, quiet_start, quiet_end, iana_for_user(user)
                ):
                    continue
                fired += self._notify_user(user, family_id, now)
        if fired:
            self._auth.commit()
            logger.info("Care nudges fired %s notification(s)", fired)
        return fired

    def _for_baby(
        self,
        baby_id: int,
        baby_name: str,
        prefs: dict[str, bool],
        thresholds: dict[str, float],
        now: datetime,
        locale: str,
    ) -> list[ActiveNudge]:
        out: list[ActiveNudge] = []
        for strategy in self._strategies:
            if not prefs.get(strategy.pref_key, True):
                continue
            nudge = strategy.collect(baby_id, baby_name, thresholds[strategy.kind], now, locale)
            if nudge is not None:
                out.append(nudge)
        return out

    def _notify_user(self, user: User, family_id: int, now: datetime) -> int:
        prefs = CareNudgePrefs.public(user)
        if not prefs["nudges_enabled"] or not prefs["nudges_push"]:
            return 0
        raw = CareNudgePrefs.raw(user)
        last_map = CareNudgePrefs.last_map(raw)
        fired = 0
        changed = False
        for nudge in self.collect_active(
            family_id=family_id,
            prefs=prefs,
            now=now,
            locale=UserLocale.for_user(user),
        ):
            if CareNudgePrefs.cooling_down(last_map.get(nudge.key), now):
                continue
            self._push.notify_user(
                user_id=user.id,
                kind="care_nudge",
                title=nudge.title,
                body=nudge.body,
                url=nudge.url,
            )
            last_map[nudge.key] = CareNudgePrefs.stamp(now)
            fired += 1
            changed = True
        if changed:
            raw["nudge_last"] = last_map
            user.preferences_json = json.dumps(raw)
        return fired
