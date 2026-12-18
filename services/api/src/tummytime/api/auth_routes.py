from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from tummytime.auth.service import AuthService
from tummytime.deps import current_user, get_db, resolve_principal
from tummytime.models import User
from tummytime.schemas import (
    AcceptInviteBody,
    CareNudgesOut,
    InvitePreviewOut,
    LoginBody,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
)

router = APIRouter(prefix="/api")


@router.get("/auth/registration-open", response_model=RegistrationOpenOut)
def registration_open(db: Session = Depends(get_db)) -> RegistrationOpenOut:
    return AuthService(db).registration_open()


@router.post("/auth/register", response_model=UserOut)
def register(body: RegisterBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    return AuthService(db).register(body, response)


@router.post("/auth/login", response_model=UserOut)
def login(body: LoginBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    return AuthService(db).login(body, response)


@router.post("/auth/logout")
def logout(response: Response, db: Session = Depends(get_db)) -> dict[str, str]:
    return AuthService(db).logout(response)


@router.get("/auth/me", response_model=UserOut | None)
def me(request: Request, db: Session = Depends(get_db)):
    principal = resolve_principal(request, db)
    return AuthService(db).me(principal)


@router.patch("/me/preferences", response_model=UserOut)
def patch_preferences(
    body: PreferencesPatch,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    return AuthService(db).patch_preferences(user, body)


@router.get("/me/nudges", response_model=CareNudgesOut)
def list_my_nudges(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> CareNudgesOut:
    return AuthService(db).list_nudges(user)


@router.get("/auth/invites/{token}", response_model=InvitePreviewOut)
def preview_invite(token: str, db: Session = Depends(get_db)) -> InvitePreviewOut:
    return AuthService(db).preview_invite(token)


@router.post("/auth/accept-invite", response_model=UserOut)
def accept_invite(
    body: AcceptInviteBody,
    response: Response,
    db: Session = Depends(get_db),
) -> UserOut:
    return AuthService(db).accept_invite(body, response)
