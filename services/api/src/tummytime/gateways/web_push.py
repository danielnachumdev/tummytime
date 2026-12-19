from sqlalchemy import select

from ..db.models import PushSubscription
from .base import BaseGateway


class WebPushGateway(BaseGateway[PushSubscription]):
    model = PushSubscription

    def list_for_user(self, user_id: int) -> list[PushSubscription]:
        return list(
            self._db.scalars(
                select(PushSubscription).where(PushSubscription.user_id == user_id)
            ).all()
        )

    def get_by_endpoint(self, user_id: int, endpoint: str) -> PushSubscription | None:
        return self._db.scalar(
            select(PushSubscription).where(
                PushSubscription.user_id == user_id,
                PushSubscription.endpoint == endpoint,
            )
        )
