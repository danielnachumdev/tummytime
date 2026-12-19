"""Gentle care nudges: soft gap notices for feeds, diapers, and measurements.

Copy stays “no … logged” — never claims what the baby needs. Prefs live in
``users.preferences_json``. Push uses kind ``care_nudge``.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from ..db.models import Baby, CareEvent, FamilyMembership, Measurement, ReminderRule, User
from ..utils.notification_copy.copy import NotificationCopy
from ..utils.notification_copy.locale import UserLocale
from .push import notify_user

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


def _prefs(user: User) -> dict:
    try:
        data = json.loads(user.preferences_json or "{}")
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _pref_bool(prefs: dict, key: str, default: bool) -> bool:
    value = prefs.get(key)
    if value is None:
        return default
    return bool(value)


def nudge_prefs(user: User) -> dict[str, bool]:
    prefs = _prefs(user)
    master = _pref_bool(prefs, "nudges_enabled", False)
    return {
        "nudges_enabled": master,
        "nudges_push": _pref_bool(prefs, "nudges_push", True),
        "nudges_in_app": _pref_bool(prefs, "nudges_in_app", True),
        "nudge_feed_gap": _pref_bool(prefs, "nudge_feed_gap", True),
        "nudge_diaper_gap": _pref_bool(prefs, "nudge_diaper_gap", True),
        "nudge_measurement_gap": _pref_bool(prefs, "nudge_measurement_gap", True),
    }


def _aware(ts: datetime) -> datetime:
    if ts.tzinfo is None:
        return ts.replace(tzinfo=UTC)
    return ts.astimezone(UTC)


def _last_event_at(db: Session, baby_id: int, kinds: tuple[str, ...]) -> datetime | None:
    row = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id, CareEvent.kind.in_(kinds))
        .order_by(CareEvent.recorded_at.desc())
        .first()
    )
    return row.recorded_at if row else None


def _last_measurement_at(db: Session, baby_id: int) -> datetime | None:
    row = (
        db.query(Measurement)
        .filter(Measurement.baby_id == baby_id)
        .order_by(Measurement.recorded_at.desc())
        .first()
    )
    return row.recorded_at if row else None


def _gap_thresholds(db: Session, family_id: int) -> tuple[float, float, int]:
    feed_h = DEFAULT_FEED_HOURS
    diaper_h = DEFAULT_DIAPER_HOURS
    measure_d = DEFAULT_MEASUREMENT_DAYS
    rules = db.query(ReminderRule).filter(ReminderRule.family_id == family_id).all()
    for rule in rules:
        if rule.kind == "feed_gap" and rule.threshold_hours is not None:
            feed_h = float(rule.threshold_hours)
        elif rule.kind == "diaper_gap" and rule.threshold_hours is not None:
            diaper_h = float(rule.threshold_hours)
        elif rule.kind == "measurement_cadence" and rule.cadence_days is not None:
            measure_d = int(rule.cadence_days)
    return feed_h, diaper_h, measure_d


def _quiet_hours(db: Session, family_id: int) -> tuple[int | None, int | None]:
    rule = (
        db.query(ReminderRule)
        .filter(ReminderRule.family_id == family_id, ReminderRule.kind == "feed_gap")
        .first()
    )
    if rule is None:
        return 22, 7
    return rule.quiet_hours_start, rule.quiet_hours_end


def _in_quiet_hours(now: datetime, start: int | None, end: int | None) -> bool:
    if start is None or end is None:
        return False
    hour = now.hour
    if start == end:
        return False
    if start < end:
        return start <= hour < end
    return hour >= start or hour < end


def collect_active_nudges(
    db: Session,
    *,
    family_id: int,
    prefs: dict[str, bool],
    now: datetime | None = None,
    locale: str = UserLocale.DEFAULT,
) -> list[ActiveNudge]:
    if not prefs.get("nudges_enabled"):
        return []
    now = now or datetime.now(UTC)
    feed_h, diaper_h, measure_d = _gap_thresholds(db, family_id)
    babies = (
        db.query(Baby)
        .filter(Baby.family_id == family_id, Baby.active.is_(True))
        .order_by(Baby.id)
        .all()
    )
    out: list[ActiveNudge] = []
    for baby in babies:
        if prefs.get("nudge_feed_gap", True):
            last = _last_event_at(db, baby.id, FEED_KINDS)
            if last is not None:
                hours = (now - _aware(last)).total_seconds() / 3600.0
                if hours >= feed_h:
                    title, body = NotificationCopy.feed_nudge(
                        baby_name=baby.name, hours=hours, locale=locale
                    )
                    out.append(
                        ActiveNudge(
                            key=f"feed_gap:{baby.id}",
                            kind="feed_gap",
                            baby_id=baby.id,
                            baby_name=baby.name,
                            title=title,
                            body=body,
                            url=f"/babies/{baby.id}/log",
                        )
                    )
        if prefs.get("nudge_diaper_gap", True):
            last = _last_event_at(db, baby.id, DIAPER_KINDS)
            if last is not None:
                hours = (now - _aware(last)).total_seconds() / 3600.0
                if hours >= diaper_h:
                    title, body = NotificationCopy.diaper_nudge(
                        baby_name=baby.name, hours=hours, locale=locale
                    )
                    out.append(
                        ActiveNudge(
                            key=f"diaper_gap:{baby.id}",
                            kind="diaper_gap",
                            baby_id=baby.id,
                            baby_name=baby.name,
                            title=title,
                            body=body,
                            url=f"/babies/{baby.id}/log",
                        )
                    )
        if prefs.get("nudge_measurement_gap", True):
            last = _last_measurement_at(db, baby.id)
            if last is not None:
                days = (now - _aware(last)).total_seconds() / 86400.0
                if days >= measure_d:
                    title, body = NotificationCopy.measurement_nudge(
                        baby_name=baby.name, days=int(days), locale=locale
                    )
                    out.append(
                        ActiveNudge(
                            key=f"measurement_gap:{baby.id}",
                            kind="measurement_gap",
                            baby_id=baby.id,
                            baby_name=baby.name,
                            title=title,
                            body=body,
                            url=f"/babies/{baby.id}",
                        )
                    )
    return out


def evaluate_care_nudges(db: Session) -> int:
    """Push enabled care nudges to opted-in users. Returns notify count."""
    now = datetime.now(UTC)
    fired = 0
    memberships = db.query(FamilyMembership).all()
    users_by_family: dict[int, list[User]] = {}
    for m in memberships:
        user = db.get(User, m.user_id)
        if user is None or user.disabled_at is not None:
            continue
        users_by_family.setdefault(m.family_id, []).append(user)

    for family_id, users in users_by_family.items():
        quiet_start, quiet_end = _quiet_hours(db, family_id)
        if _in_quiet_hours(now, quiet_start, quiet_end):
            continue
        for user in users:
            prefs = nudge_prefs(user)
            if not prefs["nudges_enabled"] or not prefs["nudges_push"]:
                continue
            raw = _prefs(user)
            last_map = raw.get("nudge_last")
            if not isinstance(last_map, dict):
                last_map = {}
            active = collect_active_nudges(
                db,
                family_id=family_id,
                prefs=prefs,
                now=now,
                locale=UserLocale.for_user(user),
            )
            changed = False
            for nudge in active:
                prev = last_map.get(nudge.key)
                if isinstance(prev, str):
                    try:
                        prev_dt = _aware(datetime.fromisoformat(prev))
                        if now - prev_dt < NUDGE_COOLDOWN:
                            continue
                    except ValueError:
                        pass
                notify_user(
                    db,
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
    if fired:
        db.commit()
        logger.info("Care nudges fired %s notification(s)", fired)
    return fired
