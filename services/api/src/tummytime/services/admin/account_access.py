from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...auth.rbac.roles import APP_ADMIN_ROLE
from ...db.models import User
from ...gateways.admin import AdminGateway
from ...gateways.rbac import RbacGateway


class AccountAccess:
    """Account disable/enable, token revoke, and app-admin assignment."""

    def __init__(self, db: Session) -> None:
        self._admin = AdminGateway(db)
        self._rbac = RbacGateway(db)

    def revoke_api_tokens(self, user_id: int) -> int:
        return self._admin.revoke_active_tokens(user_id)

    def disable_user(self, user: User) -> None:
        """Block login, invalidate every session cookie, revoke tokens and push."""
        if user.disabled_at is None:
            user.disabled_at = datetime.now(UTC)
        user.session_epoch = (user.session_epoch or 0) + 1
        self._admin.revoke_active_tokens(user.id)
        self._admin.delete_push_subscriptions(user.id)

    def user_is_app_admin(self, user_id: int) -> bool:
        return self._rbac.user_has_role(user_id, APP_ADMIN_ROLE)

    def set_user_app_admin(self, user_id: int, *, enabled: bool) -> None:
        if enabled:
            self._rbac.grant_user_role(user_id, APP_ADMIN_ROLE)
        else:
            self._rbac.revoke_user_role(user_id, APP_ADMIN_ROLE)

    def enabled_app_admin_count(self, *, excluding_user_id: int | None = None) -> int:
        return self._admin.enabled_app_admin_count(
            APP_ADMIN_ROLE, excluding_user_id=excluding_user_id
        )

    def guard_last_admin(self, user: User, action: str) -> None:
        if (
            self.user_is_app_admin(user.id)
            and self.enabled_app_admin_count(excluding_user_id=user.id) == 0
        ):
            raise HTTPException(status_code=409, detail=f"Cannot {action} the last app admin")
