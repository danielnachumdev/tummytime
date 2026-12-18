from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from tummytime.models import Family, FamilyInvite, FamilyMembership, Role, User


class AuthGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def user_count(self) -> int:
        return int(self._db.scalar(select(func.count()).select_from(User)) or 0)

    def get_user_by_email(self, email: str) -> User | None:
        return self._db.scalars(select(User).where(User.email == email)).one_or_none()

    def get_user(self, user_id: int) -> User | None:
        return self._db.get(User, user_id)

    def get_family(self, family_id: int) -> Family | None:
        return self._db.get(Family, family_id)

    def membership_for_user(self, user_id: int) -> FamilyMembership | None:
        return self._db.scalars(
            select(FamilyMembership).where(FamilyMembership.user_id == user_id)
        ).one_or_none()

    def invite_by_token_hash(self, token_hash: str) -> FamilyInvite | None:
        return self._db.scalars(
            select(FamilyInvite).where(FamilyInvite.token_hash == token_hash)
        ).one_or_none()

    def has_any_role(self) -> bool:
        return self._db.scalar(select(Role.id).limit(1)) is not None

    def has_parent_role(self) -> bool:
        return (
            self._db.scalar(select(Role.id).where(Role.name == "parent").limit(1))
            is not None
        )

    def add(self, obj: object) -> None:
        self._db.add(obj)

    def flush(self) -> None:
        self._db.flush()

    def commit(self) -> None:
        self._db.commit()

    def commit_refresh(self, obj: object) -> None:
        self._db.commit()
        self._db.refresh(obj)
