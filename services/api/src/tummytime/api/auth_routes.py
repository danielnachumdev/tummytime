from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.auth.principal import Principal
from tummytime.auth.rbac.rbac_service import RbacService
from tummytime.config import get_settings
from tummytime.deps import (
    AuthContext,
    current_user,
    get_db,
    require_perm,
    resolve_principal,
)
from tummytime.models import Family, FamilyInvite, FamilyMembership, Role, User
from tummytime.reminder_engine import ensure_default_rules
from tummytime.schemas import (
    AcceptInviteBody,
    InviteOut,
    LoginBody,
    PreferencesPatch,
    RegisterBody,
    UserOut,
)
from tummytime.security import hash_password, session_codec, verify_password
from tummytime.seed import rbac_seeder

router = APIRouter(prefix="/api")


def _prefs(user: User) -> dict:
    try:
        data = json.loads(user.preferences_json or "{}")
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def _ensure_rbac(db: Session) -> None:
    if (
        db.scalar(select(Role.id).limit(1)) is None
        or db.scalar(select(Role.id).where(Role.name == "admin").limit(1)) is None
    ):
        rbac_seeder.seed(db)


def _user_out(
    db: Session, user: User, *, principal: Principal | None = None
) -> UserOut:
    membership = (
        db.query(FamilyMembership).filter(FamilyMembership.user_id == user.id).one_or_none()
    )
    family = db.get(Family, membership.family_id) if membership else None
    _ensure_rbac(db)
    auth_principal = principal or Principal(user=user, token=None)
    permissions = sorted(RbacService(db).permissions_for_principal(auth_principal))
    return UserOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        family_id=membership.family_id if membership else None,
        family_name=family.name if family else None,
        role=membership.role if membership else None,
        preferences=_prefs(user),
        permissions=permissions,
    )


def _set_session(response: Response, user_id: int) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie,
        value=session_codec.dump(user_id),
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        max_age=settings.session_max_age_seconds,
        path="/",
    )


def _clear_session(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        settings.session_cookie,
        path="/",
        secure=settings.session_cookie_secure,
    )


@router.post("/auth/register", response_model=UserOut)
def register(body: RegisterBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    email = body.email.lower().strip()
    if db.query(User).filter(User.email == email).one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        email=email,
        display_name=body.display_name.strip(),
        password_hash=hash_password(body.password),
        preferences_json='{"locale":"he","theme":"light"}',
    )
    db.add(user)
    db.flush()
    family = Family(name=body.family_name.strip())
    db.add(family)
    db.flush()
    db.add(
        FamilyMembership(family_id=family.id, user_id=user.id, role="admin")
    )
    db.commit()
    ensure_default_rules(db, family.id)
    _set_session(response, user.id)
    return _user_out(db, user)


@router.post("/auth/login", response_model=UserOut)
def login(body: LoginBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email).one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    _set_session(response, user.id)
    return _user_out(db, user)


@router.post("/auth/logout")
def logout(response: Response) -> dict[str, str]:
    _clear_session(response)
    return {"status": "ok"}


@router.get("/auth/me", response_model=UserOut | None)
def me(request: Request, db: Session = Depends(get_db)):
    principal = resolve_principal(request, db)
    if principal is None:
        return None
    return _user_out(db, principal.user, principal=principal)


@router.patch("/me/preferences", response_model=UserOut)
def patch_preferences(
    body: PreferencesPatch,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    prefs = _prefs(user)
    if body.theme is not None:
        prefs["theme"] = body.theme
    if body.locale is not None:
        prefs["locale"] = body.locale
    user.preferences_json = json.dumps(prefs)
    db.commit()
    return _user_out(db, user)


@router.post("/family/invites", response_model=InviteOut)
def create_invite(
    ctx: AuthContext = Depends(require_perm("family:invite")),
    db: Session = Depends(get_db),
) -> InviteOut:
    token = secrets.token_urlsafe(24)
    invite = FamilyInvite(
        family_id=ctx.family_id,
        token=token,
        created_by_user_id=ctx.user.id,
        expires_at=datetime.now(UTC) + timedelta(days=14),
    )
    db.add(invite)
    db.commit()
    return InviteOut(
        token=token,
        expires_at=invite.expires_at,
        accept_path=f"/invite/{token}",
    )


@router.post("/auth/accept-invite", response_model=UserOut)
def accept_invite(
    body: AcceptInviteBody,
    response: Response,
    db: Session = Depends(get_db),
) -> UserOut:
    invite = (
        db.query(FamilyInvite).filter(FamilyInvite.token == body.token).one_or_none()
    )
    if invite is None or invite.accepted_at is not None:
        raise HTTPException(status_code=400, detail="Invalid invite")
    if invite.expires_at.replace(tzinfo=UTC) < datetime.now(UTC):
        raise HTTPException(status_code=400, detail="Invite expired")
    email = body.email.lower().strip()
    if db.query(User).filter(User.email == email).one_or_none():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        email=email,
        display_name=body.display_name.strip(),
        password_hash=hash_password(body.password),
        preferences_json='{"locale":"he","theme":"light"}',
    )
    db.add(user)
    db.flush()
    db.add(
        FamilyMembership(family_id=invite.family_id, user_id=user.id, role="parent")
    )
    invite.accepted_at = datetime.now(UTC)
    db.commit()
    _set_session(response, user.id)
    return _user_out(db, user)
