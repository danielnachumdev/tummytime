"""Canonical RBAC permission codes (typed call sites + seed catalog)."""

from enum import StrEnum


class Permission(StrEnum):
    """Every grantable permission code. Use at Depends(AuthDeps.require(...)) call sites."""

    FAMILY_READ = "family:read"
    FAMILY_INVITE = "family:invite"
    BABIES_READ = "babies:read"
    BABIES_WRITE = "babies:write"
    CARE_READ = "care:read"
    CARE_WRITE = "care:write"
    GROWTH_READ = "growth:read"
    GROWTH_WRITE = "growth:write"
    MILESTONES_READ = "milestones:read"
    MILESTONES_WRITE = "milestones:write"
    MUSIC_READ = "music:read"
    MUSIC_WRITE = "music:write"
    REMINDERS_MANAGE = "reminders:manage"
    PUSH_MANAGE = "push:manage"
    TOKENS_MANAGE = "tokens:manage"
    APP_ADMIN = "app:admin"


PERMISSION_DESCRIPTIONS: dict[Permission, str] = {
    Permission.FAMILY_READ: "Read family profile and preferences",
    Permission.FAMILY_INVITE: "Invite a co-parent into this family",
    Permission.BABIES_READ: "List and view babies",
    Permission.BABIES_WRITE: "Create and update babies and avatars",
    Permission.CARE_READ: "Read care events and stats",
    Permission.CARE_WRITE: "Create, import, and delete care events",
    Permission.GROWTH_READ: "Read measurements and percentiles",
    Permission.GROWTH_WRITE: "Create and delete measurements",
    Permission.MILESTONES_READ: "Read milestones, media, and tips",
    Permission.MILESTONES_WRITE: "Create and update milestones and media",
    Permission.MUSIC_READ: "List and play family music tracks",
    Permission.MUSIC_WRITE: "Add and delete music tracks",
    Permission.REMINDERS_MANAGE: "Manage reminder rules and notifications",
    Permission.PUSH_MANAGE: "Manage Web Push subscriptions",
    Permission.TOKENS_MANAGE: "Create and revoke API tokens",
    Permission.APP_ADMIN: "Manage users, roles, families, and invites across the app",
}


def permission_codes() -> tuple[str, ...]:
    return tuple(member.value for member in Permission)


def try_parse_permission(code: str) -> Permission | None:
    try:
        return Permission(code)
    except ValueError:
        return None


APP_ADMIN_PERMISSION = Permission.APP_ADMIN

# Permissions that only apply to signed-in sessions (never via API tokens).
APP_PERMISSION_CODES = frozenset({APP_ADMIN_PERMISSION.value})
SESSION_ONLY_PERMISSION_CODES = APP_PERMISSION_CODES | {Permission.FAMILY_INVITE.value}
