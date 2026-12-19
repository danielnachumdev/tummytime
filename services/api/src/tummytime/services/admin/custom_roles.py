import re
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ...auth.rbac.permissions import APP_PERMISSION_CODES
from ...auth.rbac.roles import is_app_role, is_token_role
from ...db.models import (
    ApiToken,
    FamilyInvite,
    FamilyMembership,
    Permission,
    Role,
    RolePermission,
    UserRole,
)

_NAME_RE = re.compile(r"^[a-z][a-z0-9_-]{1,31}$")
# Pre-0009 membership names are remapped to ``parent`` by the RBAC gateway.
_RESERVED_NAMES = frozenset({"admin", "owner"})


def role_scope(role: Role) -> str:
    if is_token_role(role.name):
        return "token"
    if is_app_role(role.name):
        return "app"
    return "membership"


def normalize_role_name(db: Session, raw: str, *, current: Role | None = None) -> str:
    name = raw.strip().lower()
    if not _NAME_RE.match(name):
        raise HTTPException(
            status_code=400,
            detail="Role name must be 2-32 lowercase letters, digits, - or _",
        )
    if name in _RESERVED_NAMES or is_token_role(name) or is_app_role(name):
        raise HTTPException(status_code=400, detail="Role name is reserved")
    existing = db.scalar(select(Role).where(Role.name == name))
    if existing is not None and existing is not current:
        raise HTTPException(status_code=409, detail="A role with this name already exists")
    return name


def resolve_permissions(db: Session, codes: list[str]) -> list[Permission]:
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
    perms = list(db.scalars(select(Permission).where(Permission.code.in_(wanted))))
    unknown = set(wanted) - {p.code for p in perms}
    if unknown:
        raise HTTPException(
            status_code=400, detail=f"Unknown permissions: {', '.join(sorted(unknown))}"
        )
    return perms


def set_role_permissions(db: Session, role: Role, perms: list[Permission]) -> None:
    db.execute(delete(RolePermission).where(RolePermission.role_id == role.id))
    for perm in perms:
        db.add(RolePermission(role_id=role.id, permission_id=perm.id))


def require_custom(role: Role) -> None:
    if role.is_system:
        raise HTTPException(status_code=409, detail="System roles are read-only")


def member_count(db: Session, role_name: str) -> int:
    if is_app_role(role_name):
        return int(
            db.scalar(
                select(func.count())
                .select_from(UserRole)
                .join(Role, Role.id == UserRole.role_id)
                .where(Role.name == role_name)
            )
            or 0
        )
    return int(
        db.scalar(
            select(func.count())
            .select_from(FamilyMembership)
            .where(FamilyMembership.role == role_name)
        )
        or 0
    )


def pending_invite_count(db: Session, role_name: str) -> int:
    return int(
        db.scalar(
            select(func.count())
            .select_from(FamilyInvite)
            .where(FamilyInvite.role == role_name, FamilyInvite.accepted_at.is_(None))
        )
        or 0
    )


def rename_assignments(db: Session, old: str, new: str) -> None:
    db.execute(
        update(FamilyMembership).where(FamilyMembership.role == old).values(role=new)
    )
    db.execute(update(FamilyInvite).where(FamilyInvite.role == old).values(role=new))


def delete_custom_role(db: Session, role: Role) -> None:
    """Delete an unassigned custom role.

    API tokens downscoped to it are revoked rather than left with ``role_id``
    NULL, which would silently widen them to the owner's full permissions.
    """
    members = member_count(db, role.name)
    invites = pending_invite_count(db, role.name)
    if members or invites:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Role is assigned to {members} member(s) and {invites} pending "
                "invite(s); reassign them first"
            ),
        )
    now = datetime.now(UTC)
    db.execute(
        update(ApiToken)
        .where(ApiToken.role_id == role.id, ApiToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    db.execute(update(ApiToken).where(ApiToken.role_id == role.id).values(role_id=None))
    db.execute(delete(RolePermission).where(RolePermission.role_id == role.id))
    db.delete(role)
