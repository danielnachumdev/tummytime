from __future__ import annotations

import logging
from datetime import UTC, datetime

from sqlalchemy.orm import Session

from tummytime.deps import baby_age_days
from tummytime.models import (
    Baby,
    CareEvent,
    FamilyMembership,
    Measurement,
    ReminderRule,
    Tip,
)
from tummytime.push import notify_user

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


def _family_user_ids(db: Session, family_id: int) -> list[int]:
    rows = (
        db.query(FamilyMembership.user_id)
        .filter(FamilyMembership.family_id == family_id)
        .all()
    )
    return [r[0] for r in rows]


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
    title = ""
    body = ""
    url = f"/babies/{baby.id}"
    kind = rule.kind

    if kind == "feed_gap":
        threshold = rule.threshold_hours if rule.threshold_hours is not None else 3.0
        hours = _hours_since(_last_event_at(db, baby.id, FEED_KINDS), now)
        if hours is None or hours < threshold:
            return False
        title = f"Feeding reminder · {baby.name}"
        body = f"Last feed was about {hours:.1f} hours ago."
        url = f"/babies/{baby.id}/log"
    elif kind == "diaper_gap":
        threshold = rule.threshold_hours if rule.threshold_hours is not None else 4.0
        hours = _hours_since(_last_event_at(db, baby.id, DIAPER_KINDS), now)
        if hours is None or hours < threshold:
            return False
        title = f"Diaper reminder · {baby.name}"
        body = f"Last diaper was about {hours:.1f} hours ago."
        url = f"/babies/{baby.id}/log"
    elif kind == "daily_tip":
        if rule.last_fired_at:
            last = rule.last_fired_at
            if last.tzinfo is None:
                last = last.replace(tzinfo=UTC)
            if (now - last).total_seconds() < 20 * 3600:
                return False
        age = baby_age_days(baby.birth_date)
        tip = (
            db.query(Tip)
            .filter(Tip.days_from <= age, Tip.days_to >= age)
            .order_by(Tip.days_from.desc())
            .first()
        )
        if tip is None:
            return False
        title = tip.title_en
        body = tip.body_en
        url = f"/babies/{baby.id}/tips"
    elif kind == "measurement_cadence":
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
                return False
        title = f"Measure {baby.name}"
        body = f"Time for a weight/height check (every {cadence} days)."
        url = f"/babies/{baby.id}/growth"
    elif kind == "custom":
        if rule.fire_at is None:
            return False
        fire_at = rule.fire_at
        if fire_at.tzinfo is None:
            fire_at = fire_at.replace(tzinfo=UTC)
        if now < fire_at:
            return False
        if rule.last_fired_at is not None:
            return False
        title = rule.custom_title or "Reminder"
        body = rule.custom_body or ""
    else:
        return False

    for user_id in _family_user_ids(db, rule.family_id):
        notify_user(
            db,
            user_id=user_id,
            kind=kind,
            title=title,
            body=body,
            url=url,
        )
    return True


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
