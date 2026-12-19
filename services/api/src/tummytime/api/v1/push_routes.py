from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.session import get_db
from ...schemas import PushSubscribeBody, PushSubscriptionOut, VapidPublicOut
from ...services.web_push import WebPushService

router = APIRouter()


@router.get("/push/vapid-public-key", response_model=VapidPublicOut)
def vapid_public_key() -> VapidPublicOut:
    return WebPushService.vapid_public()


@router.get("/me/push/subscriptions", response_model=list[PushSubscriptionOut])
def list_subs(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> list[PushSubscriptionOut]:
    return WebPushService(db).list_subscriptions(ctx.user.id)


@router.post("/me/push/subscriptions", response_model=PushSubscriptionOut)
def subscribe(
    body: PushSubscribeBody,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> PushSubscriptionOut:
    return WebPushService(db).subscribe(ctx.user.id, body)


@router.delete("/me/push/subscriptions/{subscription_id}")
def unsubscribe(
    subscription_id: int,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    WebPushService(db).unsubscribe(user_id=ctx.user.id, subscription_id=subscription_id)
    return {"status": "ok"}
