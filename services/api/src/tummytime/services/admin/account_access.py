from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...auth.rbac.rbac_gateway import RbacGateway
from ...auth.rbac.roles import APP_ADMIN_ROLE
from ...db.models import User
from ...gateways.admin import AdminGateway


def revoke_api_tokens(db: Session, user_id: int) -> int:
    return AdminGateway(db).revoke_active_tokens(user_id)


def disable_user(db: Session, user: User) -> None:
    """Block login, invalidate every session cookie, revoke tokens and push."""
    if user.disabled_at is None:
        user.disabled_at = datetime.now(UTC)
    user.session_epoch = (user.session_epoch or 0) + 1
    gateway = AdminGateway(db)
    gateway.revoke_active_tokens(user.id)
    gateway.delete_push_subscriptions(user.id)


def user_is_app_admin(db: Session, user_id: int) -> bool:
    return RbacGateway(db).user_has_role(user_id, APP_ADMIN_ROLE)


def set_user_app_admin(db: Session, user_id: int, *, enabled: bool) -> None:
    gateway = RbacGateway(db)
    if enabled:
        gateway.grant_user_role(user_id, APP_ADMIN_ROLE)
    else:
        gateway.revoke_user_role(user_id, APP_ADMIN_ROLE)


def enabled_app_admin_count(db: Session, *, excluding_user_id: int | None = None) -> int:
    return AdminGateway(db).enabled_app_admin_count(
        APP_ADMIN_ROLE, excluding_user_id=excluding_user_id
    )
