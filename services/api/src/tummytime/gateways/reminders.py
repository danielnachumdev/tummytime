from sqlalchemy import select

from ..db.models import FamilyMembership, Notification, ReminderRule, Tip, User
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

    def list_enabled(self) -> list[ReminderRule]:
        return list(
            self._db.scalars(
                select(ReminderRule).where(ReminderRule.enabled.is_(True))
            ).all()
        )

    def rule_for_kind(self, family_id: int, kind: str) -> ReminderRule | None:
        return self._db.scalar(
            select(ReminderRule).where(
                ReminderRule.family_id == family_id, ReminderRule.kind == kind
            )
        )

    def family_users(self, family_id: int) -> list[User]:
        return list(
            self._db.scalars(
                select(User)
                .join(FamilyMembership, FamilyMembership.user_id == User.id)
                .where(FamilyMembership.family_id == family_id)
            ).all()
        )

    def tip_for_age(self, age_days: int) -> Tip | None:
        return self._db.scalars(
            select(Tip)
            .where(Tip.days_from <= age_days, Tip.days_to >= age_days)
            .order_by(Tip.days_from.desc())
        ).first()

    def list_notifications(self, user_id: int, *, limit: int = 100) -> list[Notification]:
        return list(
            self._db.scalars(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(limit)
            ).all()
        )
