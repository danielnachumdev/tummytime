from datetime import UTC, datetime

from sqlalchemy import delete, func, select

from ..db.models import (
    ApiToken,
    Baby,
    Family,
    FamilyInvite,
    FamilyMembership,
    Permission,
    PushSubscription,
    Role,
    User,
    UserRole,
)
from .base import BaseGateway


class AdminGateway(BaseGateway[User]):
    model = User

    def list_users(self) -> list[User]:
        return list(
            self._db.scalars(select(User).order_by(User.created_at.asc(), User.id.asc())).all()
        )

    def get_family(self, family_id: int) -> Family | None:
        return self._db.get(Family, family_id)

    def membership_for_user(self, user_id: int) -> FamilyMembership | None:
        return self._db.scalar(select(FamilyMembership).where(FamilyMembership.user_id == user_id))

    def list_families(self) -> list[Family]:
        return list(
            self._db.scalars(select(Family).order_by(Family.name.asc(), Family.id.asc())).all()
        )

    def family_member_count(self, family_id: int) -> int:
        return int(
            self._db.scalar(
                select(func.count())
                .select_from(FamilyMembership)
                .where(FamilyMembership.family_id == family_id)
            )
            or 0
        )

    def family_baby_count(self, family_id: int) -> int:
        return int(
            self._db.scalar(
                select(func.count()).select_from(Baby).where(Baby.family_id == family_id)
            )
            or 0
        )

    def family_names(self) -> dict[int, str]:
        return dict(self._db.execute(select(Family.id, Family.name)).all())

    def list_invites(self) -> list[FamilyInvite]:
        return list(
            self._db.scalars(
                select(FamilyInvite).order_by(
                    FamilyInvite.created_at.desc(), FamilyInvite.id.desc()
                )
            ).all()
        )

    def list_invites_for_family(self, family_id: int) -> list[FamilyInvite]:
        return list(
            self._db.scalars(
                select(FamilyInvite)
                .where(FamilyInvite.family_id == family_id)
                .order_by(FamilyInvite.created_at.desc(), FamilyInvite.id.desc())
            ).all()
        )

    def get_invite(self, invite_id: int) -> FamilyInvite | None:
        return self._db.get(FamilyInvite, invite_id)

    def user_id_by_email(self, email: str) -> int | None:
        return self._db.scalar(select(User.id).where(User.email == email))

    def get_role(self, role_id: int) -> Role | None:
        return self._db.get(Role, role_id)

    def list_permissions(self) -> list[Permission]:
        return list(self._db.scalars(select(Permission).order_by(Permission.code.asc())).all())

    def revoke_active_tokens(self, user_id: int) -> int:
        now = datetime.now(UTC)
        tokens = list(
            self._db.scalars(
                select(ApiToken).where(ApiToken.user_id == user_id, ApiToken.revoked_at.is_(None))
            ).all()
        )
        for token in tokens:
            token.revoked_at = now
        return len(tokens)

    def delete_push_subscriptions(self, user_id: int) -> None:
        self._db.execute(delete(PushSubscription).where(PushSubscription.user_id == user_id))

    def enabled_app_admin_count(
        self, app_admin_role: str, *, excluding_user_id: int | None = None
    ) -> int:
        stmt = (
            select(func.count())
            .select_from(UserRole)
            .join(Role, Role.id == UserRole.role_id)
            .join(User, User.id == UserRole.user_id)
            .where(Role.name == app_admin_role, User.disabled_at.is_(None))
        )
        if excluding_user_id is not None:
            stmt = stmt.where(UserRole.user_id != excluding_user_id)
        return int(self._db.scalar(stmt) or 0)

    def app_admin_in_family(self, family_id: int, app_admin_role: str) -> int | None:
        return self._db.scalar(
            select(User.id)
            .join(FamilyMembership, FamilyMembership.user_id == User.id)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(
                FamilyMembership.family_id == family_id,
                Role.name == app_admin_role,
            )
            .limit(1)
        )
