import re

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...auth.rbac.permissions import APP_PERMISSION_CODES
from ...auth.rbac.roles import is_app_role, is_token_role
from ...db.models import Permission, Role
from ...gateways.rbac import RbacGateway

_NAME_RE = re.compile(r"^[a-z][a-z0-9_-]{1,31}$")
# Pre-0009 membership names are remapped to ``parent`` by the RBAC gateway.
_RESERVED_NAMES = frozenset({"admin", "owner"})


class CustomRoles:
    """Validate and mutate custom membership roles."""

    def __init__(self, db: Session) -> None:
        self._rbac = RbacGateway(db)

    @staticmethod
    def role_scope(role: Role) -> str:
        if is_token_role(role.name):
            return "token"
        if is_app_role(role.name):
            return "app"
        return "membership"

    def normalize_role_name(self, raw: str, *, current: Role | None = None) -> str:
        name = raw.strip().lower()
        if not _NAME_RE.match(name):
            raise HTTPException(
                status_code=400,
                detail="Role name must be 2-32 lowercase letters, digits, - or _",
            )
        if name in _RESERVED_NAMES or is_token_role(name) or is_app_role(name):
            raise HTTPException(status_code=400, detail="Role name is reserved")
        existing = self._rbac.role_by_name(name)
        if existing is not None and existing is not current:
            raise HTTPException(status_code=409, detail="A role with this name already exists")
        return name

    def resolve_permissions(self, codes: list[str]) -> list[Permission]:
        wanted = sorted(set(codes))
        app_codes = sorted(set(wanted) & APP_PERMISSION_CODES)
        if app_codes:
            raise HTTPException(
                status_code=400,
                detail=(
                    "App permissions cannot be assigned to membership roles: "
                    + ", ".join(app_codes)
                ),
            )
        perms = self._rbac.permissions_by_codes(wanted)
        unknown = set(wanted) - {p.code for p in perms}
        if unknown:
            raise HTTPException(
                status_code=400, detail=f"Unknown permissions: {', '.join(sorted(unknown))}"
            )
        return perms

    def set_role_permissions(self, role: Role, perms: list[Permission]) -> None:
        self._rbac.replace_role_permissions(role, perms)

    @staticmethod
    def require_custom(role: Role) -> None:
        if role.is_system:
            raise HTTPException(status_code=409, detail="System roles are read-only")

    def member_count(self, role_name: str) -> int:
        if is_app_role(role_name):
            return self._rbac.app_role_assignment_count(role_name)
        return self._rbac.membership_role_count(role_name)

    def pending_invite_count(self, role_name: str) -> int:
        return self._rbac.pending_invite_count(role_name)

    def rename_assignments(self, old: str, new: str) -> None:
        self._rbac.rename_assignments(old, new)

    def delete_custom_role(self, role: Role) -> None:
        """Delete an unassigned custom role.

        API tokens downscoped to it are revoked rather than left with ``role_id``
        NULL, which would silently widen them to the owner's full permissions.
        """
        members = self.member_count(role.name)
        invites = self.pending_invite_count(role.name)
        if members or invites:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Role is assigned to {members} member(s) and {invites} pending "
                    "invite(s); reassign them first"
                ),
            )
        self._rbac.retire_role_tokens(role.id)
        self._rbac.delete(role)
