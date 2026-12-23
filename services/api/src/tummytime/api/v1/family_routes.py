from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.session import get_db
from ...schemas import (
    FamilyArchiveImportOut,
    FamilyArchiveStatusOut,
    FamilyDataDeleteBody,
    FamilyDeleteCodeBody,
    FamilyDeleteCodeOut,
    FamilyInviteCreate,
    FamilyInviteCreatedOut,
    FamilyInviteOut,
    FamilyMigrationImportOut,
    FamilyPreferencesOut,
    FamilyPreferencesPatch,
)
from ...services.family_archive.service import FamilyArchiveService
from ...services.family_data_delete import FamilyDataDeleteService
from ...services.family_invites import FamilyInvitesService
from ...services.family_migration.service import FamilyMigrationService
from ...services.family_preferences import FamilyPreferencesService

router = APIRouter()


@router.get("/family/preferences", response_model=FamilyPreferencesOut)
def get_family_preferences(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> FamilyPreferencesOut:
    return FamilyPreferencesService(db).get(ctx.family_id)


@router.patch("/family/preferences", response_model=FamilyPreferencesOut)
def patch_family_preferences(
    body: FamilyPreferencesPatch,
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FamilyPreferencesOut:
    return FamilyPreferencesService(db).patch(ctx.family_id, body, user=ctx.user)


@router.get("/family/archive", response_model=FamilyArchiveStatusOut)
def family_archive_status(
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FamilyArchiveStatusOut:
    return FamilyArchiveService(db).status(ctx)


@router.get("/family/archive/export")
def export_family_archive(
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FileResponse:
    return FamilyArchiveService(db).export_archive(ctx)


@router.post("/family/archive/import", response_model=FamilyArchiveImportOut)
async def import_family_archive(
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
    confirm_replace: bool = Form(False),
) -> FamilyArchiveImportOut:
    return await FamilyArchiveService(db).import_archive(ctx, file, confirm_replace=confirm_replace)


@router.post("/family/delete-code", response_model=FamilyDeleteCodeOut)
def request_family_delete_code(
    body: FamilyDeleteCodeBody,
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FamilyDeleteCodeOut:
    return FamilyDataDeleteService(db).request_code(ctx, body)


@router.get("/family/migration/template")
def download_family_migration_template(
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
) -> FileResponse:
    return FamilyMigrationService(db).download_template(ctx)


@router.post("/family/migration/import", response_model=FamilyMigrationImportOut)
async def import_family_migration_template(
    ctx: AuthContext = Depends(AuthDeps.require_session_family),
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
) -> FamilyMigrationImportOut:
    return await FamilyMigrationService(db).import_template(ctx, file)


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


@router.post("/family/invites/{invite_id}/resend", response_model=FamilyInviteCreatedOut)
def resend_family_invite(
    invite_id: int,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_INVITE)),
    db: Session = Depends(get_db),
) -> FamilyInviteCreatedOut:
    return FamilyInvitesService(db).resend_invite(ctx, invite_id)


@router.delete("/family/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_family_invite(
    invite_id: int,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_INVITE)),
    db: Session = Depends(get_db),
) -> None:
    FamilyInvitesService(db).revoke_invite(ctx, invite_id)
