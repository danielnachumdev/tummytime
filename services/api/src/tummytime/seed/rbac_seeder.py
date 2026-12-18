from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import (
    PERMISSION_DESCRIPTIONS,
    Permission,
    permission_codes,
)
from tummytime.models import Permission as PermissionRow
from tummytime.models import Role, RolePermission

PERMISSIONS: list[tuple[str, str]] = [
    (code.value, PERMISSION_DESCRIPTIONS[code]) for code in Permission
]

_ALL_CODES = list(permission_codes())

_PARENT_CODES = [code for code in _ALL_CODES if not code.startswith("app:")]

_AGENT_CORE = [
    Permission.FAMILY_READ,
    Permission.BABIES_READ,
    Permission.BABIES_WRITE,
    Permission.CARE_READ,
    Permission.CARE_WRITE,
    Permission.GROWTH_READ,
    Permission.GROWTH_WRITE,
    Permission.MILESTONES_READ,
    Permission.MILESTONES_WRITE,
    Permission.MUSIC_READ,
    Permission.MUSIC_WRITE,
]

_AGENT_READONLY = [
    Permission.FAMILY_READ,
    Permission.BABIES_READ,
    Permission.CARE_READ,
    Permission.GROWTH_READ,
    Permission.MILESTONES_READ,
    Permission.MUSIC_READ,
]

_AGENT_CARE = [
    Permission.FAMILY_READ,
    Permission.BABIES_READ,
    Permission.CARE_READ,
    Permission.CARE_WRITE,
]

APP_ADMIN_ROLE = "app_admin"
APP_ADMIN_PERMISSION = Permission.APP_ADMIN

ROLES: dict[str, tuple[str, list[str]]] = {
    "parent": (
        "Full family access (babies, care, growth, milestones, music, reminders, push, tokens)",
        _PARENT_CODES,
    ),
    "agent_worker": (
        "Read/write babies, care, growth, milestones, and music; no reminders, push, or tokens",
        [p.value for p in _AGENT_CORE],
    ),
    "agent_readonly": (
        "Read-only family, babies, care, growth, milestones, and music",
        [p.value for p in _AGENT_READONLY],
    ),
    "agent_care": (
        "Read family/babies and read/write care events only",
        [p.value for p in _AGENT_CARE],
    ),
    APP_ADMIN_ROLE: (
        "App-wide administrator (users, roles, families, invites)",
        [APP_ADMIN_PERMISSION.value],
    ),
}

# System roles that only downscope API tokens; never assignable to memberships.
TOKEN_ROLE_NAMES = frozenset({"agent_worker", "agent_readonly", "agent_care"})

# System roles assigned on the user (not a family membership).
APP_ROLE_NAMES = frozenset({APP_ADMIN_ROLE})

# Permissions that only apply to signed-in sessions (never via API tokens).
APP_PERMISSION_CODES = frozenset({APP_ADMIN_PERMISSION.value})

DEFAULT_MEMBERSHIP_ROLE = "parent"


def is_token_role(name: str) -> bool:
    return name in TOKEN_ROLE_NAMES


def is_app_role(name: str) -> bool:
    return name in APP_ROLE_NAMES


class RbacSeeder:
    """Idempotent system RBAC seed."""

    def seed(self, session: Session) -> None:
        perm_by_code = self._ensure_permissions(session)
        self._drop_obsolete_permissions(session)
        self._ensure_roles(session, perm_by_code)
        session.commit()

    def _drop_obsolete_permissions(self, session: Session) -> None:
        wanted = set(_ALL_CODES)
        for perm in session.scalars(select(PermissionRow)).all():
            if perm.code in wanted:
                continue
            for link in session.scalars(
                select(RolePermission).where(RolePermission.permission_id == perm.id)
            ).all():
                session.delete(link)
            session.delete(perm)
        session.flush()

    def _ensure_permissions(self, session: Session) -> dict[str, PermissionRow]:
        perm_by_code: dict[str, PermissionRow] = {}
        for code, description in PERMISSIONS:
            existing = session.scalar(
                select(PermissionRow).where(PermissionRow.code == code)
            )
            if existing is None:
                existing = PermissionRow(code=code, description=description)
                session.add(existing)
                session.flush()
            else:
                existing.description = description
            perm_by_code[code] = existing
        return perm_by_code

    def _ensure_roles(
        self, session: Session, perm_by_code: dict[str, PermissionRow]
    ) -> None:
        for name, (description, codes) in ROLES.items():
            role = session.scalar(select(Role).where(Role.name == name))
            if role is None:
                role = Role(name=name, description=description, is_system=True)
                session.add(role)
                session.flush()
            else:
                role.description = description
            self._ensure_role_permissions(session, role, codes, perm_by_code)

    def _ensure_role_permissions(
        self,
        session: Session,
        role: Role,
        codes: list[str],
        perm_by_code: dict[str, PermissionRow],
    ) -> None:
        wanted = set(codes)
        for code in codes:
            perm = perm_by_code[code]
            link = session.scalar(
                select(RolePermission).where(
                    RolePermission.role_id == role.id,
                    RolePermission.permission_id == perm.id,
                )
            )
            if link is None:
                session.add(RolePermission(role_id=role.id, permission_id=perm.id))

        # Drop links that are no longer part of the role definition (e.g. parent
        # must not keep users:admin if it was previously seeded with all codes).
        existing_links = session.scalars(
            select(RolePermission).where(RolePermission.role_id == role.id)
        ).all()
        for link in existing_links:
            perm = session.get(PermissionRow, link.permission_id)
            if perm is None or perm.code not in wanted:
                session.delete(link)


rbac_seeder = RbacSeeder()
