from datetime import UTC, datetime

from sqlalchemy import delete, func, select, update

from ...db.models import (
    ApiToken,
    FamilyInvite,
    FamilyMembership,
    Permission,
    Role,
    RolePermission,
    UserRole,
)
from ...gateways.base import BaseGateway
from .roles import DEFAULT_MEMBERSHIP_ROLE, is_app_role, is_token_role

# Pre-0009 family administrator names; app admin is a user-role assignment.
_LEGACY_MEMBERSHIP_ROLES = {"admin": "parent", "owner": "parent"}


class RbacGateway(BaseGateway[Role]):
    model = Role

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

    def permissions_by_codes(self, codes: list[str]) -> list[Permission]:
        if not codes:
            return []
        return list(
            self._db.scalars(select(Permission).where(Permission.code.in_(codes))).all()
        )

    def replace_role_permissions(self, role: Role, perms: list[Permission]) -> None:
        self._db.execute(delete(RolePermission).where(RolePermission.role_id == role.id))
        for perm in perms:
            self._db.add(RolePermission(role_id=role.id, permission_id=perm.id))

    def membership_role_count(self, role_name: str) -> int:
        return int(
            self._db.scalar(
                select(func.count())
                .select_from(FamilyMembership)
                .where(FamilyMembership.role == role_name)
            )
            or 0
        )

    def app_role_assignment_count(self, role_name: str) -> int:
        return int(
            self._db.scalar(
                select(func.count())
                .select_from(UserRole)
                .join(Role, Role.id == UserRole.role_id)
                .where(Role.name == role_name)
            )
            or 0
        )

    def pending_invite_count(self, role_name: str) -> int:
        return int(
            self._db.scalar(
                select(func.count())
                .select_from(FamilyInvite)
                .where(FamilyInvite.role == role_name, FamilyInvite.accepted_at.is_(None))
            )
            or 0
        )

    def rename_assignments(self, old: str, new: str) -> None:
        self._db.execute(
            update(FamilyMembership).where(FamilyMembership.role == old).values(role=new)
        )
        self._db.execute(
            update(FamilyInvite).where(FamilyInvite.role == old).values(role=new)
        )

    def retire_role_tokens(self, role_id: int) -> None:
        now = datetime.now(UTC)
        self._db.execute(
            update(ApiToken)
            .where(ApiToken.role_id == role_id, ApiToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        self._db.execute(
            update(ApiToken).where(ApiToken.role_id == role_id).values(role_id=None)
        )
        self._db.execute(delete(RolePermission).where(RolePermission.role_id == role_id))
