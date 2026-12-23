from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from ...auth.deps import AuthDeps
from ...db.models import User
from ...db.session import get_db
from ...schemas import (
    AcceptInviteBody,
    BetaAccessRequestCreate,
    BetaAccessRequestReceivedOut,
    BetaWaitlistOut,
    CareNudgesOut,
    EmailConfirmBody,
    InvitePreviewOut,
    LoginBody,
    LoginStrategiesOut,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
)
from ...services.auth import AuthService
from ...services.beta_access import BetaAccessService
from ...services.email_confirmation import EmailConfirmationService

router = APIRouter()


@router.get("/auth/registration-open", response_model=RegistrationOpenOut)
def registration_open(db: Session = Depends(get_db)) -> RegistrationOpenOut:
    return AuthService(db).registration_open()


@router.post("/auth/register", response_model=UserOut)
def register(body: RegisterBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    return AuthService(db).register(body, response)


@router.post("/auth/beta-requests", response_model=BetaAccessRequestReceivedOut)
def submit_beta_request(
    body: BetaAccessRequestCreate, db: Session = Depends(get_db)
) -> BetaAccessRequestReceivedOut:
    return BetaAccessService(db).submit(body)


@router.post("/auth/waitlist/{token}", response_model=BetaWaitlistOut)
def join_waitlist(token: str, db: Session = Depends(get_db)) -> BetaWaitlistOut:
    return BetaAccessService(db).join_waitlist(token)


@router.get("/auth/login-strategies", response_model=LoginStrategiesOut)
def login_strategies(db: Session = Depends(get_db)) -> LoginStrategiesOut:
    return AuthService(db).login_strategies()


@router.post("/auth/login", response_model=UserOut)
def login(body: LoginBody, response: Response, db: Session = Depends(get_db)) -> UserOut:
    return AuthService(db).login(body, response)


@router.post("/auth/logout")
def logout(response: Response, db: Session = Depends(get_db)) -> dict[str, str]:
    return AuthService(db).logout(response)


@router.get("/auth/me", response_model=UserOut | None)
def me(request: Request, db: Session = Depends(get_db)):
    principal = AuthDeps.resolve_principal(request, db)
    return AuthService(db).me(principal)


@router.post("/auth/email/confirm", response_model=UserOut)
def confirm_email(
    body: EmailConfirmBody,
    user: User = Depends(AuthDeps.signed_in_user),
    db: Session = Depends(get_db),
) -> UserOut:
    confirmed = EmailConfirmationService(db).confirm(user, body.code)
    return AuthService(db).user_out(confirmed)


@router.post("/auth/email/resend")
def resend_email(
    user: User = Depends(AuthDeps.signed_in_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    return EmailConfirmationService(db).resend(user)


@router.patch("/me/preferences", response_model=UserOut)
def patch_preferences(
    body: PreferencesPatch,
    user: User = Depends(AuthDeps.current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    return AuthService(db).patch_preferences(user, body)


@router.get("/me/nudges", response_model=CareNudgesOut)
def list_my_nudges(
    user: User = Depends(AuthDeps.current_user),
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
