from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import (
    FamilyMembership,
    Permission,
    Role,
    RolePermission,
    UserRole,
)
from tummytime.seed.rbac_seeder import (
    DEFAULT_MEMBERSHIP_ROLE,
    is_app_role,
    is_token_role,
)

# Pre-0009 family administrator names; app admin is a user-role assignment.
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
        codes: set[str] = set()
        membership = self._db.scalar(
            select(FamilyMembership).where(FamilyMembership.user_id == user_id)
        )
        if membership is not None:
            name = _LEGACY_MEMBERSHIP_ROLES.get(membership.role, membership.role)
            role = self.membership_role_by_name(name)
            if role is not None:
                codes |= self.permission_codes_for_role(role.id)

        app_role_ids = self._db.scalars(
            select(UserRole.role_id).where(UserRole.user_id == user_id)
        ).all()
        for role_id in app_role_ids:
            codes |= self.permission_codes_for_role(role_id)
        return codes

    def role_by_name(self, name: str) -> Role | None:
        return self._db.scalar(select(Role).where(Role.name == name))

    def membership_role_by_name(self, name: str) -> Role | None:
        """Role assignable to a family membership (excludes token/app roles)."""
        if is_token_role(name) or is_app_role(name):
            return None
        return self.role_by_name(name)

    def app_role_by_name(self, name: str) -> Role | None:
        if not is_app_role(name):
            return None
        return self.role_by_name(name)

    def default_membership_role(self) -> Role | None:
        return self.role_by_name(DEFAULT_MEMBERSHIP_ROLE)

    def list_roles(self) -> list[Role]:
        return list(self._db.scalars(select(Role).order_by(Role.name.asc())).all())

    def user_has_role(self, user_id: int, role_name: str) -> bool:
        role = self.role_by_name(role_name)
        if role is None:
            return False
        return (
            self._db.scalar(
                select(UserRole.id).where(
                    UserRole.user_id == user_id, UserRole.role_id == role.id
                )
            )
            is not None
        )

    def grant_user_role(self, user_id: int, role_name: str) -> None:
        role = self.app_role_by_name(role_name)
        if role is None:
            raise ValueError(f"Unknown or non-app role: {role_name}")
        if self.user_has_role(user_id, role_name):
            return
        self._db.add(UserRole(user_id=user_id, role_id=role.id))

    def revoke_user_role(self, user_id: int, role_name: str) -> None:
        role = self.app_role_by_name(role_name)
        if role is None:
            return
        row = self._db.scalar(
            select(UserRole).where(
                UserRole.user_id == user_id, UserRole.role_id == role.id
            )
        )
        if row is not None:
            self._db.delete(row)
