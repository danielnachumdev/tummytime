from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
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
    InviteCreateBody,
    InviteOut,
    InvitePreviewOut,
    LoginBody,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
)
from tummytime.security import api_token_hasher, hash_password, session_codec, verify_password
from tummytime.seed import rbac_seeder

router = APIRouter(prefix="/api")

INVITE_TTL = timedelta(days=14)


def _normalize_optional_email(email: str | None) -> str | None:
    if email is None:
        return None
    cleaned = str(email).strip().lower()
    return cleaned or None


def _usable_invite(db: Session, raw_token: str) -> FamilyInvite:
    invite = (
        db.query(FamilyInvite)
        .filter(FamilyInvite.token_hash == api_token_hasher.hash(raw_token))
        .one_or_none()
    )
    if invite is None:
        raise HTTPException(status_code=404, detail="Invite not found")
    if invite.accepted_at is not None:
        raise HTTPException(status_code=410, detail="Invite already used")
    expires = invite.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    if expires <= datetime.now(UTC):
        raise HTTPException(status_code=410, detail="Invite expired")
    return invite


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


def _registration_open(db: Session) -> bool:
    """Public family registration is allowed only on an empty install (zero users)."""
    count = db.scalar(select(func.count()).select_from(User)) or 0
    return int(count) == 0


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


@router.get("/auth/registration-open", response_model=RegistrationOpenOut)
def registration_open(db: Session = Depends(get_db)) -> RegistrationOpenOut:
    return RegistrationOpenOut(open=_registration_open(db))


@router.post("/auth/register", response_model=UserOut)
def register(body: RegisterBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    if not _registration_open(db):
        raise HTTPException(
            status_code=403,
            detail="Registration is invite-only. Use an invite link to join.",
        )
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
    if body.activity_updates is not None:
        prefs["activity_updates"] = body.activity_updates
    user.preferences_json = json.dumps(prefs)
    db.commit()
    return _user_out(db, user)


@router.post("/family/invites", response_model=InviteOut)
def create_invite(
    body: InviteCreateBody,
    ctx: AuthContext = Depends(require_perm("family:invite")),
    db: Session = Depends(get_db),
) -> InviteOut:
    email = _normalize_optional_email(body.email)
    raw = secrets.token_urlsafe(32)
    invite = FamilyInvite(
        family_id=ctx.family_id,
        token_hash=api_token_hasher.hash(raw),
        email=email,
        created_by_user_id=ctx.user.id,
        expires_at=datetime.now(UTC) + INVITE_TTL,
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    return InviteOut(
        token=raw,
        email=invite.email,
        expires_at=invite.expires_at,
        accept_path=f"/invite/{raw}",
    )


@router.get("/auth/invites/{token}", response_model=InvitePreviewOut)
def preview_invite(token: str, db: Session = Depends(get_db)) -> InvitePreviewOut:
    invite = _usable_invite(db, token)
    family = db.get(Family, invite.family_id)
    return InvitePreviewOut(
        valid=True,
        email=invite.email,
        email_bound=invite.email is not None,
        expires_at=invite.expires_at,
        family_name=family.name if family else None,
    )


@router.post("/auth/accept-invite", response_model=UserOut)
def accept_invite(
    body: AcceptInviteBody,
    response: Response,
    db: Session = Depends(get_db),
) -> UserOut:
    invite = _usable_invite(db, body.token)
    email = body.email.lower().strip()
    if invite.email is not None and invite.email != email:
        raise HTTPException(status_code=400, detail="Email must match the invitation")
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
