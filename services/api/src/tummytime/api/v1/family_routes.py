from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.session import get_db
from ...schemas import (
    FamilyDataDeleteBody,
    FamilyDeleteCodeBody,
    FamilyDeleteCodeOut,
    FamilyInviteCreate,
    FamilyInviteCreatedOut,
    FamilyInviteOut,
)
from ...services.family_data_delete import FamilyDataDeleteService
from ...services.family_invites import FamilyInvitesService

router = APIRouter()


@router.post("/family/delete-code", response_model=FamilyDeleteCodeOut)
def request_family_delete_code(
    body: FamilyDeleteCodeBody,
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FamilyDeleteCodeOut:
    return FamilyDataDeleteService(db).request_code(ctx, body)


@router.delete("/family", status_code=status.HTTP_204_NO_CONTENT)
def delete_family_data(
    body: FamilyDataDeleteBody,
    response: Response,
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> None:
    FamilyDataDeleteService(db).delete(ctx, body, response)


@router.get("/family/invites", response_model=list[FamilyInviteOut])
def list_family_invites(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_INVITE)),
    db: Session = Depends(get_db),
) -> list[FamilyInviteOut]:
    return FamilyInvitesService(db).list_invites(ctx)


@router.post(
    "/family/invites",
    response_model=FamilyInviteCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
def create_family_invite(
    body: FamilyInviteCreate,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_INVITE)),
    db: Session = Depends(get_db),
) -> FamilyInviteCreatedOut:
    return FamilyInvitesService(db).create_invite(ctx, body)


@router.delete("/family/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_family_invite(
    invite_id: int,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_INVITE)),
    db: Session = Depends(get_db),
) -> None:
    FamilyInvitesService(db).revoke_invite(ctx, invite_id)
