from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import (
    FamilyMembership,
    Permission,
    Role,
    RolePermission,
)
from tummytime.seed.rbac_seeder import DEFAULT_MEMBERSHIP_ROLE, is_token_role

# Pre-0009 family administrator names; app admin is now a user flag.
_LEGACY_MEMBERSHIP_ROLES = {"admin": "parent", "owner": "parent"}


class RbacGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def permission_codes_for_role(self, role_id: int) -> set[str]:
        rows = self._db.scalars(
            select(Permission.code)
            .join(RolePermission, RolePermission.permission_id == Permission.id)
            .where(RolePermission.role_id == role_id)
        ).all()
        return set(rows)

    def permission_codes_for_user(self, user_id: int) -> set[str]:
        membership = self._db.scalar(
            select(FamilyMembership).where(FamilyMembership.user_id == user_id)
        )
        if membership is None:
            return set()
        name = _LEGACY_MEMBERSHIP_ROLES.get(membership.role, membership.role)
        role = self.membership_role_by_name(name)
        if role is None:
            return set()
        return self.permission_codes_for_role(role.id)

    def role_by_name(self, name: str) -> Role | None:
        return self._db.scalar(select(Role).where(Role.name == name))

    def membership_role_by_name(self, name: str) -> Role | None:
        """Role assignable to a family membership (excludes token-only roles)."""
        if is_token_role(name):
            return None
        return self.role_by_name(name)

    def default_membership_role(self) -> Role | None:
        return self.role_by_name(DEFAULT_MEMBERSHIP_ROLE)

    def list_roles(self) -> list[Role]:
        return list(self._db.scalars(select(Role).order_by(Role.name.asc())).all())
