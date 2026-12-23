from sqlalchemy import func, select

from ..db.models import AuthIdentity, Baby, Family, FamilyInvite, FamilyMembership, Role, User
from .base import BaseGateway


class AuthGateway(BaseGateway[User]):
    model = User

    def user_count(self) -> int:
        return int(self._db.scalar(select(func.count()).select_from(User)) or 0)

    def get_user_by_email(self, email: str) -> User | None:
        return self._db.scalars(select(User).where(User.email == email)).one_or_none()

    def get_identity(self, provider: str, subject: str) -> AuthIdentity | None:
        return self._db.scalars(
            select(AuthIdentity).where(
                AuthIdentity.provider == provider,
                AuthIdentity.subject == subject,
            )
        ).one_or_none()

    def get_family(self, family_id: int) -> Family | None:
        return self._db.get(Family, family_id)

    def membership_for_user(self, user_id: int) -> FamilyMembership | None:
        return self._db.scalars(
            select(FamilyMembership).where(FamilyMembership.user_id == user_id)
        ).one_or_none()

    def family_member_count(self, family_id: int) -> int:
        return int(
            self._db.scalar(
                select(func.count())
                .select_from(FamilyMembership)
                .where(FamilyMembership.family_id == family_id)
            )
            or 0
        )

    def invite_by_token_hash(self, token_hash: str) -> FamilyInvite | None:
        return self._db.scalars(
            select(FamilyInvite).where(FamilyInvite.token_hash == token_hash)
        ).one_or_none()

    def has_any_role(self) -> bool:
        return self._db.scalar(select(Role.id).limit(1)) is not None

    def has_parent_role(self) -> bool:
        return self._db.scalar(select(Role.id).where(Role.name == "parent").limit(1)) is not None

    def list_memberships(self) -> list[FamilyMembership]:
        return list(self._db.scalars(select(FamilyMembership)).all())

    def get_user(self, user_id: int) -> User | None:
        return self._db.get(User, user_id)

    def get_baby(self, baby_id: int) -> Baby | None:
        return self._db.get(Baby, baby_id)
