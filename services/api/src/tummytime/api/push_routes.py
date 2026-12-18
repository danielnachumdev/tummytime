from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import AuthContext, get_db, require
from tummytime.models import PushSubscription
from tummytime.push import vapid_key_store
from tummytime.schemas import PushSubscribeBody, PushSubscriptionOut, VapidPublicOut

router = APIRouter(prefix="/api")


@router.get("/push/vapid-public-key", response_model=VapidPublicOut)
def vapid_public_key() -> VapidPublicOut:
    return VapidPublicOut(public_key=vapid_key_store.public_key())


@router.get("/me/push/subscriptions", response_model=list[PushSubscriptionOut])
def list_subs(
    ctx: AuthContext = Depends(require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> list[PushSubscriptionOut]:
    rows = (
        db.query(PushSubscription)
        .filter(PushSubscription.user_id == ctx.user.id)
        .all()
    )
    return [PushSubscriptionOut(id=r.id, endpoint=r.endpoint) for r in rows]


@router.post("/me/push/subscriptions", response_model=PushSubscriptionOut)
def subscribe(
    body: PushSubscribeBody,
    ctx: AuthContext = Depends(require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> PushSubscriptionOut:
    existing = (
        db.query(PushSubscription)
        .filter(
            PushSubscription.user_id == ctx.user.id,
            PushSubscription.endpoint == body.endpoint,
        )
        .one_or_none()
    )
    if existing:
        existing.p256dh = body.p256dh
        existing.auth = body.auth
        db.commit()
        db.refresh(existing)
        return PushSubscriptionOut(id=existing.id, endpoint=existing.endpoint)
    sub = PushSubscription(
        user_id=ctx.user.id,
        endpoint=body.endpoint,
        p256dh=body.p256dh,
        auth=body.auth,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return PushSubscriptionOut(id=sub.id, endpoint=sub.endpoint)


@router.delete("/me/push/subscriptions/{subscription_id}")
def unsubscribe(
    subscription_id: int,
    ctx: AuthContext = Depends(require(Permission.PUSH_MANAGE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    sub = db.get(PushSubscription, subscription_id)
    if sub is None or sub.user_id != ctx.user.id:
        raise HTTPException(status_code=404, detail="Subscription not found")
    db.delete(sub)
    db.commit()
    return {"status": "ok"}
