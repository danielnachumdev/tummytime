"""System role names and membership defaults."""

APP_ADMIN_ROLE = "app_admin"

# System roles that only downscope API tokens; never assignable to memberships.
TOKEN_ROLE_NAMES = frozenset({"agent_worker", "agent_readonly", "agent_care"})

# System roles assigned on the user (not a family membership).
APP_ROLE_NAMES = frozenset({APP_ADMIN_ROLE})

DEFAULT_MEMBERSHIP_ROLE = "parent"


def is_token_role(name: str) -> bool:
    return name in TOKEN_ROLE_NAMES


def is_app_role(name: str) -> bool:
    return name in APP_ROLE_NAMES
