from sqlalchemy import select

from ..db.models import FamilyMembership, Notification, PushSubscription, User
from .base import BaseGateway


class WebPushGateway(BaseGateway[PushSubscription]):
    model = PushSubscription

    def list_for_user(self, user_id: int) -> list[PushSubscription]:
        return list(
            self._db.scalars(
                select(PushSubscription).where(PushSubscription.user_id == user_id)
            ).all()
        )

    def family_members(self, family_id: int) -> list[tuple[FamilyMembership, User]]:
        rows = self._db.execute(
            select(FamilyMembership, User)
            .join(User, User.id == FamilyMembership.user_id)
            .where(FamilyMembership.family_id == family_id)
        ).all()
        return [(membership, user) for membership, user in rows]

    def add_notification(self, note: Notification) -> Notification:
        self._db.add(note)
        self._db.flush()
        return note

    def get_by_endpoint(self, user_id: int, endpoint: str) -> PushSubscription | None:
        return self._db.scalar(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id,
                PushSubscription.endpoint == endpoint,
            )
        )
