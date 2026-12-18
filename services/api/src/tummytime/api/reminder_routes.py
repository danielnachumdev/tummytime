from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import AuthContext, get_db, require
from tummytime.reminders.service import ReminderService
from tummytime.schemas import (
    NotificationOut,
    ReminderRuleCreate,
    ReminderRuleOut,
    ReminderRuleUpdate,
)

router = APIRouter(prefix="/api")


@router.get("/reminders", response_model=list[ReminderRuleOut])
def list_reminders(
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> list[ReminderRuleOut]:
    return ReminderService(db).list_rules(ctx.family_id)


@router.post("/reminders", response_model=ReminderRuleOut)
def create_reminder(
    body: ReminderRuleCreate,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> ReminderRuleOut:
    return ReminderService(db).create_rule(ctx, body)


@router.patch("/reminders/{rule_id}", response_model=ReminderRuleOut)
def update_reminder(
    rule_id: int,
    body: ReminderRuleUpdate,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> ReminderRuleOut:
    return ReminderService(db).update_rule(ctx, rule_id, body)


@router.delete("/reminders/{rule_id}")
def delete_reminder(
    rule_id: int,
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    ReminderService(db).delete_rule(family_id=ctx.family_id, rule_id=rule_id)
    return {"status": "ok"}


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    ctx: AuthContext = Depends(require(Permission.REMINDERS_MANAGE)),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    return ReminderService(db).list_notifications(ctx.user.id)
