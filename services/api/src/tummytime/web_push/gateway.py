from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import PushSubscription


class WebPushGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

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

    def get(self, subscription_id: int) -> PushSubscription | None:
        return self._db.get(PushSubscription, subscription_id)

    def add(self, sub: PushSubscription) -> PushSubscription:
        self._db.add(sub)
        self._db.commit()
        self._db.refresh(sub)
        return sub

    def save(self, sub: PushSubscription) -> PushSubscription:
        self._db.commit()
        self._db.refresh(sub)
        return sub

    def delete(self, sub: PushSubscription) -> None:
        self._db.delete(sub)
        self._db.commit()
