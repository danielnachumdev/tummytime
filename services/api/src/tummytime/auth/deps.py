from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..db.models import Baby, FamilyMembership, User
from ..db.session import get_db
from ..gateways.auth import AuthGateway
from .principal import Principal
from .rbac.permissions import Permission
from .rbac.rbac_service import RbacService
from .resolver import AuthResolver


@dataclass
class AuthContext:
    user: User
    membership: FamilyMembership
    family_id: int
    principal: Principal
    permissions: set[Permission] = field(default_factory=set)


class AuthDeps:
    """FastAPI auth dependencies."""

    @staticmethod
    def resolve_principal(request: Request, db: Session) -> Principal | None:
        return AuthResolver(db).resolve(request)

    @staticmethod
    def current_user(request: Request, db: Session = Depends(get_db)) -> User:
        principal = AuthDeps.resolve_principal(request, db)
        if principal is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        AuthDeps._require_completed(principal.user)
        return principal.user

    @staticmethod
    def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
        principal = AuthDeps.resolve_principal(request, db)
        return principal.user if principal else None

    @staticmethod
    def signed_in_user(request: Request, db: Session = Depends(get_db)) -> User:
        principal = AuthDeps.resolve_principal(request, db)
        if principal is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        return principal.user

    @staticmethod
    def auth_ctx(request: Request, db: Session = Depends(get_db)) -> AuthContext:
        principal = AuthDeps.resolve_principal(request, db)
        if principal is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        AuthDeps._require_completed(principal.user)
        membership = AuthGateway(db).membership_for_user(principal.user_id)
        if membership is None:
            raise HTTPException(status_code=400, detail="User has no family")
        AuthResolver(db).ensure_rbac()
        permissions = RbacService(db).permissions_for_principal(principal)
        return AuthContext(
            user=principal.user,
            membership=membership,
            family_id=membership.family_id,
            principal=principal,
            permissions=permissions,
        )

    @staticmethod
    def require(permission: Permission) -> Callable[..., AuthContext]:
        def _dep(ctx: AuthContext = Depends(AuthDeps.auth_ctx)) -> AuthContext:
            if permission not in ctx.permissions:
                raise HTTPException(
                    status_code=403,
                    detail=f"Missing permission: {permission}",
                )
            return ctx

        return _dep

    @staticmethod
    def require_session_family(request: Request, db: Session = Depends(get_db)) -> AuthContext:
        principal = AuthDeps.resolve_principal(request, db)
        if principal is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        if principal.token is not None:
            raise HTTPException(
                status_code=403,
                detail="This action requires a signed-in session, not an API token",
            )
        return AuthDeps.auth_ctx(request, db)

    @staticmethod
    def require_app_admin(request: Request, db: Session = Depends(get_db)) -> User:
        principal = AuthDeps.resolve_principal(request, db)
        if principal is None:
            raise HTTPException(status_code=401, detail="Not authenticated")
        if principal.token is not None:
            raise HTTPException(
                status_code=403,
                detail="App admin actions require a signed-in session, not an API token",
            )
        AuthDeps._require_completed(principal.user)
        AuthResolver(db).ensure_rbac()
        if not RbacService(db).principal_has_permission(principal, Permission.APP_ADMIN):
            raise HTTPException(status_code=403, detail="App admin only")
        return principal.user

    @staticmethod
    def _require_completed(user: User) -> None:
        if user.registration_status != "completed":
            raise HTTPException(status_code=403, detail="Confirm your email to continue")

    @staticmethod
    def require_baby(baby_id: int, ctx: AuthContext, db: Session) -> Baby:
        baby = AuthGateway(db).get_baby(baby_id)
        if baby is None or baby.family_id != ctx.family_id:
            raise HTTPException(status_code=404, detail="Baby not found")
        return baby


def family_baby(
    baby_id: int,
    ctx: AuthContext = Depends(AuthDeps.auth_ctx),
    db: Session = Depends(get_db),
) -> Baby:
    return AuthDeps.require_baby(baby_id, ctx, db)


AuthDeps.family_baby = staticmethod(family_baby)
FamilyBaby = Annotated[Baby, Depends(AuthDeps.family_baby)]
