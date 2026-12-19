from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import ReminderRule
from ...deps import AuthContext, require_baby
from ...gateways.reminders import ReminderGateway
from ...schemas import (
    NotificationOut,
    ReminderRuleCreate,
    ReminderRuleOut,
    ReminderRuleUpdate,
)


class ReminderService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = ReminderGateway(db)

    def list_rules(self, family_id: int) -> list[ReminderRuleOut]:
        return [self._rule_out(r) for r in self._gateway.list_rules(family_id)]

    def create_rule(self, ctx: AuthContext, body: ReminderRuleCreate) -> ReminderRuleOut:
        if body.baby_id is not None:
            require_baby(body.baby_id, ctx, self._db)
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
        return self._rule_out(self._gateway.commit_refresh(self._gateway.add(rule)))

    def update_rule(
        self, ctx: AuthContext, rule_id: int, body: ReminderRuleUpdate
    ) -> ReminderRuleOut:
        rule = self._gateway.get(rule_id)
        if rule is None or rule.family_id != ctx.family_id:
            raise HTTPException(status_code=404, detail="Reminder not found")
        data = body.model_dump(exclude_unset=True)
        if "baby_id" in data and data["baby_id"] is not None:
            require_baby(data["baby_id"], ctx, self._db)
        for key, value in data.items():
            setattr(rule, key, value)
        return self._rule_out(self._gateway.commit_refresh(rule))

    def delete_rule(self, *, family_id: int, rule_id: int) -> None:
        rule = self._gateway.get(rule_id)
        if rule is None or rule.family_id != family_id:
            raise HTTPException(status_code=404, detail="Reminder not found")
        self._gateway.delete(rule)
        self._gateway.commit()

    def list_notifications(self, user_id: int) -> list[NotificationOut]:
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
            for n in self._gateway.list_notifications(user_id)
        ]

    @staticmethod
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
