from sqlalchemy.orm import Session

from tummytime.auth.principal import Principal
from tummytime.auth.rbac.permissions import Permission, try_parse_permission
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.seed.rbac_seeder import APP_PERMISSION_CODES


class RbacService:
    """Permission checks for authenticated principals."""

    def __init__(self, db: Session) -> None:
        self._gateway = RbacGateway(db)

    def permissions_for_principal(self, principal: Principal) -> set[Permission]:
        user_perms = self._gateway.permission_codes_for_user(principal.user_id)
        if principal.token is not None:
            # App-scoped permissions (e.g. app:admin) are session-only.
            user_perms -= APP_PERMISSION_CODES
            if principal.token.role_id is not None:
                token_perms = self._gateway.permission_codes_for_role(
                    principal.token.role_id
                )
                user_perms = user_perms & token_perms
        return {p for code in user_perms if (p := try_parse_permission(code))}

    def principal_has_permission(
        self, principal: Principal, permission: Permission
    ) -> bool:
        return permission in self.permissions_for_principal(principal)
