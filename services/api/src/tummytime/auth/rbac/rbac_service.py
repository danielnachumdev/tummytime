from sqlalchemy.orm import Session

from tummytime.auth.principal import Principal
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.seed.rbac_seeder import APP_PERMISSION_CODES


class RbacService:
    """Permission checks for authenticated principals."""

    def __init__(self, db: Session) -> None:
        self._gateway = RbacGateway(db)

    def permissions_for_principal(self, principal: Principal) -> set[str]:
        user_perms = self._gateway.permission_codes_for_user(principal.user_id)
        if principal.token is not None:
            # App-scoped permissions (e.g. app:admin) are session-only.
            user_perms -= APP_PERMISSION_CODES
            if principal.token.role_id is not None:
                token_perms = self._gateway.permission_codes_for_role(
                    principal.token.role_id
                )
                return user_perms & token_perms
        return user_perms

    def principal_has_permission(self, principal: Principal, code: str) -> bool:
        return code in self.permissions_for_principal(principal)
