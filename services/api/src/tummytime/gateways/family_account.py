from datetime import UTC, datetime

from sqlalchemy import delete, select, update

from ..db.models import (
    ApiToken,
    AuthIdentity,
    FamilyInvite,
    LupaOAuthConnection,
    LupaOAuthPending,
    Notification,
    PushSubscription,
    Role,
    User,
    UserRole,
)
from .base import BaseGateway


class FamilyAccountGateway(BaseGateway[User]):
    """User-linked rows for members of a family being deleted."""

    model = User

    def enabled_app_admin_ids(self, user_ids: list[int], app_admin_role: str) -> list[int]:
        return list(
            self._db.scalars(
                select(User.id)
                .join(UserRole, UserRole.user_id == User.id)
                .join(Role, Role.id == UserRole.role_id)
                .where(
                    User.id.in_(user_ids),
                    Role.name == app_admin_role,
                    User.disabled_at.is_(None),
                )
            )
        )

    def other_enabled_app_admin_id(self, exclude_ids: list[int], app_admin_role: str) -> int | None:
        return self._db.scalar(
            select(User.id)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                User.id.not_in(exclude_ids),
                Role.name == app_admin_role,
                User.disabled_at.is_(None),
            )
            .order_by(User.id)
            .limit(1)
        )

    def has_created_invites(self, user_id: int) -> bool:
        invite_id = self._db.scalar(
            select(FamilyInvite.id).where(FamilyInvite.created_by_user_id == user_id).limit(1)
        )
        return invite_id is not None

    def reassign_created_invites(self, user_id: int, successor_id: int) -> None:
        self._db.execute(
            update(FamilyInvite)
            .where(FamilyInvite.created_by_user_id == user_id)
            .values(created_by_user_id=successor_id)
        )

    def delete_user(self, user_id: int) -> None:
        self._delete_user_links(user_id)
        self._db.execute(delete(User).where(User.id == user_id))

    def keep_account(self, user: User) -> None:
        user.session_epoch = (user.session_epoch or 0) + 1
        self._revoke_tokens(user.id)
        self._delete_push(user.id)
        self._delete_lupa(user.id)

    def _delete_user_links(self, user_id: int) -> None:
        self._db.execute(delete(Notification).where(Notification.user_id == user_id))
        self._delete_push(user_id)
        self._db.execute(delete(ApiToken).where(ApiToken.user_id == user_id))
        self._delete_lupa(user_id)
        self._db.execute(delete(AuthIdentity).where(AuthIdentity.user_id == user_id))
        self._db.execute(delete(UserRole).where(UserRole.user_id == user_id))

    def _revoke_tokens(self, user_id: int) -> None:
        now = datetime.now(UTC)
        tokens = list(
            self._db.scalars(
                select(ApiToken).where(ApiToken.user_id == user_id, ApiToken.revoked_at.is_(None))
            ).all()
        )
        for token in tokens:
            token.revoked_at = now

    def _delete_push(self, user_id: int) -> None:
        self._db.execute(delete(PushSubscription).where(PushSubscription.user_id == user_id))

    def _delete_lupa(self, user_id: int) -> None:
        self._db.execute(delete(LupaOAuthConnection).where(LupaOAuthConnection.user_id == user_id))
        self._db.execute(delete(LupaOAuthPending).where(LupaOAuthPending.user_id == user_id))
