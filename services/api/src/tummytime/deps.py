from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.auth.principal import Principal
from tummytime.auth.rbac.rbac_service import RbacService
from tummytime.db import database
from tummytime.models import ApiToken, Baby, FamilyMembership, Role, User
from tummytime.security import api_token_hasher, session_codec
from tummytime.seed import rbac_seeder


def get_db() -> Session:
    yield from database.get_db()


def _ensure_rbac(db: Session) -> None:
    """Seed RBAC if catalog is missing (covers TestClient without lifespan)."""
    if (
        db.scalar(select(Role.id).limit(1)) is None
        or db.scalar(select(Role.id).where(Role.name == "parent").limit(1)) is None
    ):
        rbac_seeder.seed(db)


@dataclass
class AuthContext:
    user: User
    membership: FamilyMembership
    family_id: int
    principal: Principal
    permissions: set[str] = field(default_factory=set)


def _user_from_session(request: Request, db: Session) -> User | None:
    token = request.cookies.get("tummytime_session")
    if not token:
        return None
    claims = session_codec.load(token)
    if claims is None:
        return None
    user_id, epoch = claims
    user = db.get(User, user_id)
    if user is None or user.session_epoch != epoch:
        return None
    return user


def _principal_from_bearer(request: Request, db: Session) -> Principal | None:
    auth = request.headers.get("Authorization")
    if not auth or not auth.lower().startswith("bearer "):
        return None
    raw = auth[7:].strip()
    if not raw:
        return None
    token = db.scalar(
        select(ApiToken).where(
            ApiToken.token_hash == api_token_hasher.hash(raw),
            ApiToken.revoked_at.is_(None),
        )
    )
    if token is None:
        return None
    user = db.get(User, token.user_id)
    if user is None or user.disabled_at is not None:
        return None
    token.last_used_at = datetime.now(UTC)
    db.commit()
    db.refresh(token)
    db.refresh(user)
    return Principal(user=user, token=token)


def resolve_principal(request: Request, db: Session) -> Principal | None:
    """Prefer Bearer token, then session cookie (Waymark order)."""
    bearer = _principal_from_bearer(request, db)
    if bearer is not None:
        return bearer
    user = _user_from_session(request, db)
    if user is None or user.disabled_at is not None:
        return None
    return Principal(user=user, token=None)


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    principal = resolve_principal(request, db)
    if principal is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return principal.user


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    principal = resolve_principal(request, db)
    return principal.user if principal else None


def auth_ctx(
    request: Request, db: Session = Depends(get_db)
) -> AuthContext:
    principal = resolve_principal(request, db)
    if principal is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    membership = (
        db.query(FamilyMembership)
        .filter(FamilyMembership.user_id == principal.user_id)
        .one_or_none()
    )
    if membership is None:
        raise HTTPException(status_code=400, detail="User has no family")
    _ensure_rbac(db)
    permissions = RbacService(db).permissions_for_principal(principal)
    return AuthContext(
        user=principal.user,
        membership=membership,
        family_id=membership.family_id,
        principal=principal,
        permissions=permissions,
    )


def require_perm(permission: str) -> Callable[..., AuthContext]:
    """FastAPI dependency factory: authenticated family member with permission."""

    def _dep(ctx: AuthContext = Depends(auth_ctx)) -> AuthContext:
        if permission not in ctx.permissions:
            raise HTTPException(
                status_code=403,
                detail=f"Missing permission: {permission}",
            )
        return ctx

    return _dep


def require_read(resource: str) -> Callable[..., AuthContext]:
    """Raft-style shorthand: ``Depends(require_read(\"babies\"))`` → ``babies:read``."""
    return require_perm(f"{resource}:read")


def require_write(resource: str) -> Callable[..., AuthContext]:
    """Raft-style shorthand: ``Depends(require_write(\"care\"))`` → ``care:write``."""
    return require_perm(f"{resource}:write")


def require_manage(resource: str) -> Callable[..., AuthContext]:
    """Shorthand for ``*:manage`` codes (reminders, push, tokens)."""
    return require_perm(f"{resource}:manage")


def require_app_admin(request: Request, db: Session = Depends(get_db)) -> User:
    """Signed-in app administrator. API tokens never grant app-admin access."""
    from tummytime.seed.rbac_seeder import APP_ADMIN_PERMISSION

    principal = resolve_principal(request, db)
    if principal is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    if principal.token is not None:
        raise HTTPException(
            status_code=403,
            detail="App admin actions require a signed-in session, not an API token",
        )
    _ensure_rbac(db)
    if not RbacService(db).principal_has_permission(principal, APP_ADMIN_PERMISSION):
        raise HTTPException(status_code=403, detail="App admin only")
    return principal.user


def require_baby(baby_id: int, ctx: AuthContext, db: Session) -> Baby:
    """Family-scope a baby id (body/query). Prefer ``family_baby`` for path params."""
    baby = db.get(Baby, baby_id)
    if baby is None or baby.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Baby not found")
    return baby


def family_baby(
    baby_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> Baby:
    """Path ``baby_id`` scoped to the caller's family (404 if missing/other family)."""
    return require_baby(baby_id, ctx, db)


FamilyBaby = Annotated[Baby, Depends(family_baby)]


def baby_age_days(birth_date: date, on: date | None = None) -> int:
    today = on or date.today()
    return max(0, (today - birth_date).days)
