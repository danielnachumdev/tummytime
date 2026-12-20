from datetime import UTC, datetime

from sqlalchemy import delete, func, or_, select, update

from ..db.models import (
    ApiToken,
    Baby,
    BabyCelebration,
    BetaAccessRequest,
    CareEvent,
    Family,
    FamilyInvite,
    FamilyMembership,
    Measurement,
    Milestone,
    MilestoneMedia,
    Notification,
    Permission,
    PushSubscription,
    ReminderRule,
    Role,
    Track,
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

    def baby_ids_for_family(self, family_id: int) -> list[int]:
        return list(self._db.scalars(select(Baby.id).where(Baby.family_id == family_id)))

    def milestone_ids_for_babies(self, baby_ids: list[int]) -> list[int]:
        return list(self._db.scalars(select(Milestone.id).where(Milestone.baby_id.in_(baby_ids))))

    def media_storage_keys(self, milestone_ids: list[int]) -> list[str]:
        return list(
            self._db.scalars(
                select(MilestoneMedia.storage_key).where(
                    MilestoneMedia.milestone_id.in_(milestone_ids)
                )
            ).all()
        )

    def avatar_storage_keys(self, family_id: int) -> list[str]:
        return [
            key
            for key in self._db.scalars(
                select(Baby.avatar_storage_key).where(Baby.family_id == family_id)
            )
            if key
        ]

    def track_storage_keys(self, family_id: int) -> list[str]:
        return [
            key
            for key in self._db.scalars(
                select(Track.storage_key).where(Track.family_id == family_id)
            )
            if key
        ]

    def member_ids(self, family_id: int) -> list[int]:
        return list(
            self._db.scalars(
                select(FamilyMembership.user_id).where(FamilyMembership.family_id == family_id)
            )
        )

    def users_by_ids(self, user_ids: list[int]) -> list[User]:
        return list(self._db.scalars(select(User).where(User.id.in_(user_ids))))

    def delete_family_rows(
        self,
        family_id: int,
        baby_ids: list[int],
        milestone_ids: list[int],
        member_ids: list[int],
    ) -> None:
        self._db.execute(
            delete(MilestoneMedia).where(MilestoneMedia.milestone_id.in_(milestone_ids))
        )
        self._db.execute(delete(Milestone).where(Milestone.baby_id.in_(baby_ids)))
        self._db.execute(delete(Measurement).where(Measurement.baby_id.in_(baby_ids)))
        self._db.execute(delete(CareEvent).where(CareEvent.baby_id.in_(baby_ids)))
        self._db.execute(delete(BabyCelebration).where(BabyCelebration.baby_id.in_(baby_ids)))
        self._db.execute(
            delete(ReminderRule).where(
                or_(ReminderRule.family_id == family_id, ReminderRule.baby_id.in_(baby_ids))
            )
        )
        self._db.execute(delete(Track).where(Track.family_id == family_id))
        self._db.execute(delete(Baby).where(Baby.family_id == family_id))
        self._db.execute(
            update(BetaAccessRequest)
            .where(BetaAccessRequest.family_id == family_id)
            .values(family_id=None, invite_id=None)
        )
        self._db.execute(delete(FamilyInvite).where(FamilyInvite.family_id == family_id))
        self._db.execute(delete(Notification).where(Notification.user_id.in_(member_ids)))
        self._db.execute(delete(FamilyMembership).where(FamilyMembership.family_id == family_id))
        self._db.execute(delete(Family).where(Family.id == family_id))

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
