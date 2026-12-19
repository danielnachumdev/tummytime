from sqlalchemy import select

from ..db.models import Notification, ReminderRule
from .base import BaseGateway


class ReminderGateway(BaseGateway[ReminderRule]):
    model = ReminderRule

    def list_rules(self, family_id: int) -> list[ReminderRule]:
        return list(
            self._db.scalars(
                select(ReminderRule)
                .where(ReminderRule.family_id == family_id)
                .order_by(ReminderRule.id)
            ).all()
        )

    def list_notifications(self, user_id: int, *, limit: int = 100) -> list[Notification]:
        return list(
            self._db.scalars(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(limit)
            ).all()
        )
