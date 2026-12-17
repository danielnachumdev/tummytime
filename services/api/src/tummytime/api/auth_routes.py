from __future__ import annotations

import json
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from tummytime.admin.account_access import set_user_app_admin
from tummytime.auth.principal import Principal
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.auth.rbac.rbac_service import RbacService
from tummytime.care_nudges import collect_active_nudges, nudge_prefs
from tummytime.config import get_settings
from tummytime.deps import current_user, get_db, resolve_principal
from tummytime.models import Family, FamilyInvite, FamilyMembership, Role, User
from tummytime.reminder_engine import ensure_default_rules
from tummytime.schemas import (
    AcceptInviteBody,
    CareNudgeOut,
    CareNudgesOut,
    InvitePreviewOut,
    LoginBody,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
    UserPreferences,
)
from tummytime.security import api_token_hasher, hash_password, session_codec, verify_password
from tummytime.seed import rbac_seeder
from tummytime.seed.rbac_seeder import APP_ADMIN_PERMISSION, DEFAULT_MEMBERSHIP_ROLE

router = APIRouter(prefix="/api")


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


def _prefs(user: User) -> UserPreferences:
    try:
        data = json.loads(user.preferences_json or "{}")
        raw = data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        raw = {}
    return UserPreferences.model_validate(raw)


def _ensure_rbac(db: Session) -> None:
    if (
        db.scalar(select(Role.id).limit(1)) is None
        or db.scalar(select(Role.id).where(Role.name == "parent").limit(1)) is None
    ):
        rbac_seeder.seed(db)


def _registration_open(db: Session) -> bool:
    """Public family registration is allowed only on an empty install (zero users)."""
    count = db.scalar(select(func.count()).select_from(User)) or 0
    return int(count) == 0


def _user_out(db: Session, user: User, *, principal: Principal | None = None) -> UserOut:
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
        is_app_admin=APP_ADMIN_PERMISSION in permissions,
    )


def _set_session(response: Response, user: User) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.session_cookie,
        value=session_codec.dump(user.id, user.session_epoch),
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
    db.add(FamilyMembership(family_id=family.id, user_id=user.id, role=DEFAULT_MEMBERSHIP_ROLE))
    _ensure_rbac(db)
    set_user_app_admin(db, user.id, enabled=True)
    db.commit()
    ensure_default_rules(db, family.id)
    _set_session(response, user)
    return _user_out(db, user)


@router.post("/auth/login", response_model=UserOut)
def login(body: LoginBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email).one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if user.disabled_at is not None:
        raise HTTPException(status_code=403, detail="Account disabled")
    _set_session(response, user)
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
    prefs = _prefs(user).model_dump()
    if body.theme is not None:
        prefs["theme"] = body.theme
    if body.locale is not None:
        prefs["locale"] = body.locale
    if body.activity_updates is not None:
        prefs["activity_updates"] = body.activity_updates
    for key in (
        "nudges_enabled",
        "nudges_push",
        "nudges_in_app",
        "nudge_feed_gap",
        "nudge_diaper_gap",
        "nudge_measurement_gap",
    ):
        value = getattr(body, key)
        if value is not None:
            prefs[key] = value
    user.preferences_json = json.dumps(prefs)
    db.commit()
    return _user_out(db, user)


@router.get("/me/nudges", response_model=CareNudgesOut)
def list_my_nudges(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> CareNudgesOut:
    prefs = nudge_prefs(user)
    if not prefs["nudges_enabled"] or not prefs["nudges_in_app"]:
        return CareNudgesOut(nudges=[])
    membership = (
        db.query(FamilyMembership).filter(FamilyMembership.user_id == user.id).one_or_none()
    )
    if membership is None:
        return CareNudgesOut(nudges=[])
    active = collect_active_nudges(db, family_id=membership.family_id, prefs=prefs)
    return CareNudgesOut(
        nudges=[
            CareNudgeOut(
                key=n.key,
                kind=n.kind,
                baby_id=n.baby_id,
                baby_name=n.baby_name,
                title=n.title,
                body=n.body,
                url=n.url,
            )
            for n in active
        ]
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
    _ensure_rbac(db)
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
    role = RbacGateway(db).membership_role_by_name(invite.role)
    db.add(
        FamilyMembership(
            family_id=invite.family_id,
            user_id=user.id,
            role=role.name if role else DEFAULT_MEMBERSHIP_ROLE,
        )
    )
    invite.accepted_at = datetime.now(UTC)
    db.commit()
    _set_session(response, user)
    return _user_out(db, user)
