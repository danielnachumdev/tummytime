from datetime import UTC, datetime

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.models import ApiToken, PushSubscription, Role, User, UserRole
from tummytime.seed.rbac_seeder import APP_ADMIN_ROLE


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


def user_is_app_admin(db: Session, user_id: int) -> bool:
    return RbacGateway(db).user_has_role(user_id, APP_ADMIN_ROLE)


def set_user_app_admin(db: Session, user_id: int, *, enabled: bool) -> None:
    gateway = RbacGateway(db)
    if enabled:
        gateway.grant_user_role(user_id, APP_ADMIN_ROLE)
    else:
        gateway.revoke_user_role(user_id, APP_ADMIN_ROLE)


def enabled_app_admin_count(db: Session, *, excluding_user_id: int | None = None) -> int:
    stmt = (
        select(func.count())
        .select_from(UserRole)
        .join(Role, Role.id == UserRole.role_id)
        .join(User, User.id == UserRole.user_id)
        .where(Role.name == APP_ADMIN_ROLE, User.disabled_at.is_(None))
    )
    if excluding_user_id is not None:
        stmt = stmt.where(UserRole.user_id != excluding_user_id)
    return int(db.scalar(stmt) or 0)
