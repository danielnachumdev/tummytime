from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import Notification, ReminderRule


class ReminderGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def list_rules(self, family_id: int) -> list[ReminderRule]:
        return list(
            self._db.scalars(
                select(ReminderRule)
                .where(ReminderRule.family_id == family_id)
                .order_by(ReminderRule.id)
            ).all()
        )

    def get_rule(self, rule_id: int) -> ReminderRule | None:
        return self._db.get(ReminderRule, rule_id)

    def add_rule(self, rule: ReminderRule) -> ReminderRule:
        self._db.add(rule)
        self._db.commit()
        self._db.refresh(rule)
        return rule

    def save_rule(self, rule: ReminderRule) -> ReminderRule:
        self._db.commit()
        self._db.refresh(rule)
        return rule

    def delete_rule(self, rule: ReminderRule) -> None:
        self._db.delete(rule)
        self._db.commit()

    def list_notifications(self, user_id: int, *, limit: int = 100) -> list[Notification]:
        return list(
            self._db.scalars(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(limit)
            ).all()
        )
