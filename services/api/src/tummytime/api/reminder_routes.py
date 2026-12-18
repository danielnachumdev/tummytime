from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import AuthContext, get_db, require, require_baby
from tummytime.models import Notification, ReminderRule
from tummytime.schemas import (
    NotificationOut,
    ReminderRuleCreate,
    ReminderRuleOut,
    ReminderRuleUpdate,
)

router = APIRouter(prefix="/api")


def _rule_out(r: ReminderRule) -> ReminderRuleOut:
    return ReminderRuleOut(
        id=r.id,
        family_id=r.family_id,
        baby_id=r.baby_id,
        kind=r.kind,
        enabled=r.enabled,
        threshold_hours=r.threshold_hours,
        cadence_days=r.cadence_days,
        quiet_hours_start=r.quiet_hours_start,
        quiet_hours_end=r.quiet_hours_end,
        custom_title=r.custom_title,
        custom_body=r.custom_body,
        fire_at=r.fire_at,
        last_fired_at=r.last_fired_at,
    )


@router.get("/reminders", response_model=list[ReminderRuleOut])
def list_reminders(
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> list[ReminderRuleOut]:
    rows = (
        db.query(ReminderRule)
        .filter(ReminderRule.family_id == ctx.family_id)
        .order_by(ReminderRule.id)
        .all()
    )
    return [_rule_out(r) for r in rows]


@router.post("/reminders", response_model=ReminderRuleOut)
def create_reminder(
    body: ReminderRuleCreate,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> ReminderRuleOut:
    if body.baby_id is not None:
        require_baby(body.baby_id, ctx, db)
    rule = ReminderRule(
        family_id=ctx.family_id,
        baby_id=body.baby_id,
        kind=body.kind,
        enabled=body.enabled,
        threshold_hours=body.threshold_hours,
        cadence_days=body.cadence_days,
        quiet_hours_start=body.quiet_hours_start,
        quiet_hours_end=body.quiet_hours_end,
        custom_title=body.custom_title,
        custom_body=body.custom_body,
        fire_at=body.fire_at,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return _rule_out(rule)


@router.patch("/reminders/{rule_id}", response_model=ReminderRuleOut)
def update_reminder(
    rule_id: int,
    body: ReminderRuleUpdate,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> ReminderRuleOut:
    rule = db.get(ReminderRule, rule_id)
    if rule is None or rule.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Reminder not found")
    data = body.model_dump(exclude_unset=True)
    if "baby_id" in data and data["baby_id"] is not None:
        require_baby(data["baby_id"], ctx, db)
    for key, value in data.items():
        setattr(rule, key, value)
    db.commit()
    db.refresh(rule)
    return _rule_out(rule)


@router.delete("/reminders/{rule_id}")
def delete_reminder(
    rule_id: int,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    rule = db.get(ReminderRule, rule_id)
    if rule is None or rule.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Reminder not found")
    db.delete(rule)
    db.commit()
    return {"status": "ok"}


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == ctx.user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
        .all()
    )
    return [
        NotificationOut(
            id=n.id,
            kind=n.kind,
            title=n.title,
            body=n.body,
            url=n.url,
            read_at=n.read_at,
            created_at=n.created_at,
        )
        for n in rows
    ]
