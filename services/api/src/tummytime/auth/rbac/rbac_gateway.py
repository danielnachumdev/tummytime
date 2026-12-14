from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import (
    FamilyMembership,
    Permission,
    Role,
    RolePermission,
)

# FamilyMembership.role is a string ("admin" / "parent"; legacy "owner" → admin).
_MEMBERSHIP_TO_RBAC = {
    "admin": "admin",
    "owner": "admin",  # legacy pre-0006
    "parent": "parent",
}

MEMBERSHIP_ROLES = ("admin", "parent")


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
        rbac_name = _MEMBERSHIP_TO_RBAC.get(membership.role, "parent")
        role = self.role_by_name(rbac_name)
        if role is None:
            return set()
        return self.permission_codes_for_role(role.id)

    def role_by_name(self, name: str) -> Role | None:
        return self._db.scalar(select(Role).where(Role.name == name))

    def list_roles(self) -> list[Role]:
        return list(self._db.scalars(select(Role).order_by(Role.name.asc())).all())
