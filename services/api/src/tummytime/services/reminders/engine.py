from __future__ import annotations

import logging
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...db.models import (
    Baby,
    CareEvent,
    FamilyMembership,
    Measurement,
    ReminderRule,
    Tip,
    User,
)
from ...deps import baby_age_days
from ...utils.notification_copy.copy import NotificationCopy
from ...utils.notification_copy.locale import UserLocale
from ..push import notify_user

logger = logging.getLogger(__name__)

FEED_KINDS = ("feed_left", "feed_right", "feed_bottle")
DIAPER_KINDS = ("pee", "poop")


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _in_quiet_hours(now: datetime, start: int | None, end: int | None) -> bool:
    if start is None or end is None:
        return False
    hour = now.hour
    if start == end:
        return False
    if start < end:
        return start <= hour < end
    return hour >= start or hour < end


def _family_users(db: Session, family_id: int) -> list[User]:
    rows = (
        db.query(User)
        .join(FamilyMembership, FamilyMembership.user_id == User.id)
        .filter(FamilyMembership.family_id == family_id)
        .all()
    )
    return list(rows)


def _last_event_at(db: Session, baby_id: int, kinds: tuple[str, ...]) -> datetime | None:
    row = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id, CareEvent.kind.in_(kinds))
        .order_by(CareEvent.recorded_at.desc())
        .first()
    )
    return row.recorded_at if row else None


def _hours_since(ts: datetime | None, now: datetime) -> float | None:
    if ts is None:
        return None
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    return (now - ts).total_seconds() / 3600.0


def evaluate_reminders(db: Session) -> int:
    now = _utc_now()
    fired = 0
    rules = db.query(ReminderRule).filter(ReminderRule.enabled.is_(True)).all()
    for rule in rules:
        if _in_quiet_hours(now, rule.quiet_hours_start, rule.quiet_hours_end):
            continue
        if rule.last_fired_at:
            last = rule.last_fired_at
            if last.tzinfo is None:
                last = last.replace(tzinfo=UTC)
            if (now - last).total_seconds() < 30 * 60:
                continue
        babies = _babies_for_rule(db, rule)
        for baby in babies:
            if _maybe_fire(db, rule, baby, now):
                fired += 1
                rule.last_fired_at = now
                break
    db.commit()
    return fired


def _babies_for_rule(db: Session, rule: ReminderRule) -> list[Baby]:
    q = db.query(Baby).filter(Baby.family_id == rule.family_id, Baby.active.is_(True))
    if rule.baby_id is not None:
        q = q.filter(Baby.id == rule.baby_id)
    return q.all()


def _maybe_fire(db: Session, rule: ReminderRule, baby: Baby, now: datetime) -> bool:
    hit = _reminder_hit(db, rule, baby, now)
    if hit is None:
        return False
    url, hours, cadence, tip = hit
    for user in _family_users(db, rule.family_id):
        title, body = _reminder_copy(rule, baby, user, hours=hours, cadence=cadence, tip=tip)
        notify_user(
            db,
            user_id=user.id,
            kind=rule.kind,
            title=title,
            body=body,
            url=url,
        )
    return True


def _reminder_hit(
    db: Session, rule: ReminderRule, baby: Baby, now: datetime
) -> tuple[str, float | None, int | None, Tip | None] | None:
    kind = rule.kind
    if kind == "feed_gap":
        return _gap_hit(db, baby, now, FEED_KINDS, rule.threshold_hours, 3.0)
    if kind == "diaper_gap":
        return _gap_hit(db, baby, now, DIAPER_KINDS, rule.threshold_hours, 4.0)
    if kind == "daily_tip":
        return _daily_tip_hit(db, rule, baby, now)
    if kind == "measurement_cadence":
        return _measurement_hit(db, rule, baby, now)
    if kind == "custom":
        return _custom_hit(rule, baby, now)
    return None


def _gap_hit(
    db: Session,
    baby: Baby,
    now: datetime,
    kinds: tuple[str, ...],
    threshold_hours: float | None,
    default_hours: float,
) -> tuple[str, float | None, int | None, Tip | None] | None:
    threshold = threshold_hours if threshold_hours is not None else default_hours
    hours = _hours_since(_last_event_at(db, baby.id, kinds), now)
    if hours is None or hours < threshold:
        return None
    return f"/babies/{baby.id}/log", hours, None, None


def _daily_tip_hit(
    db: Session, rule: ReminderRule, baby: Baby, now: datetime
) -> tuple[str, float | None, int | None, Tip | None] | None:
    if rule.last_fired_at:
        last = rule.last_fired_at
        if last.tzinfo is None:
            last = last.replace(tzinfo=UTC)
        if (now - last).total_seconds() < 20 * 3600:
            return None
    age = baby_age_days(baby.birth_date)
    tip = (
        db.query(Tip)
        .filter(Tip.days_from <= age, Tip.days_to >= age)
        .order_by(Tip.days_from.desc())
        .first()
    )
    if tip is None:
        return None
    return f"/babies/{baby.id}/tips", None, None, tip


def _measurement_hit(
    db: Session, rule: ReminderRule, baby: Baby, now: datetime
) -> tuple[str, float | None, int | None, Tip | None] | None:
    cadence = rule.cadence_days if rule.cadence_days is not None else 7
    last_m = (
        db.query(Measurement)
        .filter(Measurement.baby_id == baby.id)
        .order_by(Measurement.recorded_at.desc())
        .first()
    )
    if last_m is not None:
        recorded = last_m.recorded_at
        if recorded.tzinfo is None:
            recorded = recorded.replace(tzinfo=UTC)
        if (now - recorded).days < cadence:
            return None
    return f"/babies/{baby.id}/growth", None, cadence, None


def _custom_hit(
    rule: ReminderRule, baby: Baby, now: datetime
) -> tuple[str, float | None, int | None, Tip | None] | None:
    if rule.fire_at is None:
        return None
    fire_at = rule.fire_at
    if fire_at.tzinfo is None:
        fire_at = fire_at.replace(tzinfo=UTC)
    if now < fire_at:
        return None
    if rule.last_fired_at is not None:
        return None
    return f"/babies/{baby.id}", None, None, None


def _reminder_copy(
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


def ensure_default_rules(db: Session, family_id: int) -> None:
    existing = {
        r.kind
        for r in db.query(ReminderRule).filter(ReminderRule.family_id == family_id).all()
    }
    defaults = [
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
    for rule in defaults:
        if rule.kind not in existing:
            db.add(rule)
    db.commit()
