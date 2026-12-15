from datetime import UTC, datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from tummytime.models import ApiToken, PushSubscription, User


def revoke_api_tokens(db: Session, user_id: int) -> int:
    now = datetime.now(UTC)
    tokens = db.scalars(
        select(ApiToken).where(ApiToken.user_id == user_id, ApiToken.revoked_at.is_(None))
    ).all()
    for token in tokens:
        token.revoked_at = now
    return len(tokens)


def disable_user(db: Session, user: User) -> None:
    """Block login, invalidate every session cookie, revoke tokens and push."""
    if user.disabled_at is None:
        user.disabled_at = datetime.now(UTC)
    user.session_epoch = (user.session_epoch or 0) + 1
    revoke_api_tokens(db, user.id)
    db.execute(delete(PushSubscription).where(PushSubscription.user_id == user.id))


def enabled_app_admin_count(db: Session, *, excluding_user_id: int | None = None) -> int:
    stmt = select(func.count()).select_from(User).where(
        User.is_app_admin.is_(True), User.disabled_at.is_(None)
    )
    if excluding_user_id is not None:
        stmt = stmt.where(User.id != excluding_user_id)
    return int(db.scalar(stmt) or 0)
