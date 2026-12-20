from sqlalchemy.orm import Session

from ...gateways.rbac import RbacGateway
from ..principal import Principal
from .permissions import SESSION_ONLY_PERMISSION_CODES, Permission, try_parse_permission


class RbacService:
    """Permission checks for authenticated principals."""

    def __init__(self, db: Session) -> None:
        self._gateway = RbacGateway(db)

    def permissions_for_principal(self, principal: Principal) -> set[Permission]:
        user_perms = self._gateway.permission_codes_for_user(principal.user_id)
        if principal.token is not None:
            # Session-only permissions (app admin, family invites) never ride on tokens.
            user_perms -= SESSION_ONLY_PERMISSION_CODES
            if principal.token.role_id is not None:
                token_perms = self._gateway.permission_codes_for_role(principal.token.role_id)
                user_perms = user_perms & token_perms
        return {p for code in user_perms if (p := try_parse_permission(code))}

    def principal_has_permission(self, principal: Principal, permission: Permission) -> bool:
        return permission in self.permissions_for_principal(principal)
