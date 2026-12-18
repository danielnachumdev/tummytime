from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy.orm import Session

from tummytime.models import PushSubscription
from tummytime.push import vapid_key_store
from tummytime.schemas import PushSubscribeBody, PushSubscriptionOut, VapidPublicOut
from tummytime.web_push.gateway import WebPushGateway


class WebPushService:
    def __init__(self, db: Session) -> None:
        self._gateway = WebPushGateway(db)

    @staticmethod
    def vapid_public() -> VapidPublicOut:
        return VapidPublicOut(public_key=vapid_key_store.public_key())

    def list_subscriptions(self, user_id: int) -> list[PushSubscriptionOut]:
        return [
            PushSubscriptionOut(id=r.id, endpoint=r.endpoint)
            for r in self._gateway.list_for_user(user_id)
        ]

    def subscribe(self, user_id: int, body: PushSubscribeBody) -> PushSubscriptionOut:
        existing = self._gateway.get_by_endpoint(user_id, body.endpoint)
        if existing:
            existing.p256dh = body.p256dh
            existing.auth = body.auth
            saved = self._gateway.save(existing)
            return PushSubscriptionOut(id=saved.id, endpoint=saved.endpoint)
        sub = PushSubscription(
            user_id=user_id,
            endpoint=body.endpoint,
            p256dh=body.p256dh,
            auth=body.auth,
        )
        saved = self._gateway.add(sub)
        return PushSubscriptionOut(id=saved.id, endpoint=saved.endpoint)

    def unsubscribe(self, *, user_id: int, subscription_id: int) -> None:
        sub = self._gateway.get(subscription_id)
        if sub is None or sub.user_id != user_id:
            raise HTTPException(status_code=404, detail="Subscription not found")
        self._gateway.delete(sub)
