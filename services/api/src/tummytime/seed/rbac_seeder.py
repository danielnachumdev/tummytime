from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import Permission, Role, RolePermission

PERMISSIONS: list[tuple[str, str]] = [
    ("family:read", "Read family profile and preferences"),
    ("babies:read", "List and view babies"),
    ("babies:write", "Create and update babies and avatars"),
    ("care:read", "Read care events and stats"),
    ("care:write", "Create, import, and delete care events"),
    ("growth:read", "Read measurements and percentiles"),
    ("growth:write", "Create and delete measurements"),
    ("milestones:read", "Read milestones, media, and tips"),
    ("milestones:write", "Create and update milestones and media"),
    ("music:read", "List and play family music tracks"),
    ("music:write", "Add and delete music tracks"),
    ("reminders:manage", "Manage reminder rules and notifications"),
    ("push:manage", "Manage Web Push subscriptions"),
    ("tokens:manage", "Create and revoke API tokens"),
    ("app:admin", "Manage users, roles, families, and invites across the app"),
]

_ALL_CODES = [code for code, _ in PERMISSIONS]

_PARENT_CODES = [code for code in _ALL_CODES if not code.startswith("app:")]

_AGENT_CORE = [
    "family:read",
    "babies:read",
    "babies:write",
    "care:read",
    "care:write",
    "growth:read",
    "growth:write",
    "milestones:read",
    "milestones:write",
    "music:read",
    "music:write",
]

_AGENT_READONLY = [
    "family:read",
    "babies:read",
    "care:read",
    "growth:read",
    "milestones:read",
    "music:read",
]

_AGENT_CARE = [
    "family:read",
    "babies:read",
    "care:read",
    "care:write",
]

APP_ADMIN_ROLE = "app_admin"
APP_ADMIN_PERMISSION = "app:admin"

ROLES: dict[str, tuple[str, list[str]]] = {
    "parent": (
        "Full family access (babies, care, growth, milestones, music, reminders, push, tokens)",
        _PARENT_CODES,
    ),
    "agent_worker": (
        "Read/write babies, care, growth, milestones, and music; no reminders, push, or tokens",
        _AGENT_CORE,
    ),
    "agent_readonly": (
        "Read-only family, babies, care, growth, milestones, and music",
        _AGENT_READONLY,
    ),
    "agent_care": (
        "Read family/babies and read/write care events only",
        _AGENT_CARE,
    ),
    APP_ADMIN_ROLE: (
        "App-wide administrator (users, roles, families, invites)",
        [APP_ADMIN_PERMISSION],
    ),
}

# System roles that only downscope API tokens; never assignable to memberships.
TOKEN_ROLE_NAMES = frozenset({"agent_worker", "agent_readonly", "agent_care"})

# System roles assigned on the user (not a family membership).
APP_ROLE_NAMES = frozenset({APP_ADMIN_ROLE})

# Permissions that only apply to signed-in sessions (never via API tokens).
APP_PERMISSION_CODES = frozenset({APP_ADMIN_PERMISSION})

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
        for perm in session.scalars(select(Permission)).all():
            if perm.code in wanted:
                continue
            for link in session.scalars(
                select(RolePermission).where(RolePermission.permission_id == perm.id)
            ).all():
                session.delete(link)
            session.delete(perm)
        session.flush()

    def _ensure_permissions(self, session: Session) -> dict[str, Permission]:
        perm_by_code: dict[str, Permission] = {}
        for code, description in PERMISSIONS:
            existing = session.scalar(select(Permission).where(Permission.code == code))
            if existing is None:
                existing = Permission(code=code, description=description)
                session.add(existing)
                session.flush()
            else:
                existing.description = description
            perm_by_code[code] = existing
        return perm_by_code

    def _ensure_roles(
        self, session: Session, perm_by_code: dict[str, Permission]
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
        perm_by_code: dict[str, Permission],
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
            perm = session.get(Permission, link.permission_id)
            if perm is None or perm.code not in wanted:
                session.delete(link)


rbac_seeder = RbacSeeder()
