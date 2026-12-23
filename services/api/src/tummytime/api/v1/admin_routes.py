from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from ...auth.deps import AuthDeps
from ...db.models import User
from ...db.session import get_db
from ...schemas import (
    AdminBackupImportOut,
    AdminFamilyCreate,
    AdminFamilyDeleteBody,
    AdminFamilyOut,
    AdminFamilyRename,
    AdminInviteCreate,
    AdminInviteCreatedOut,
    AdminInviteOut,
    AdminNewFamilyInviteCreate,
    AdminRoleCreate,
    AdminRoleOut,
    AdminRoleUpdate,
    AdminUsageOut,
    AdminUserAppAdminPatch,
    AdminUserMoveBody,
    AdminUserOut,
    AdminUserRolePatch,
    BetaAccessApproveBody,
    BetaAccessApprovedOut,
    BetaAccessRejectedOut,
    BetaAccessRequestOut,
    PermissionOut,
)
from ...services.admin.backups import AdminBackupService
from ...services.admin.families import AdminFamiliesService
from ...services.admin.invites import AdminInvitesService
from ...services.admin.roles import AdminRolesService
from ...services.admin.usage import AdminUsageService
from ...services.admin.users import AdminUsersService
from ...services.beta_access import BetaAccessService

AppAdmin = Annotated[User, Depends(AuthDeps.require_app_admin)]

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/usage", response_model=AdminUsageOut)
def usage_overview(
    _admin: AppAdmin,
    db: Session = Depends(get_db),
    days: int = Query(default=30, description="Window in days; clamped to 1..90"),
) -> AdminUsageOut:
    return AdminUsageService(db).overview(window_days=days)


@router.get("/users", response_model=list[AdminUserOut])
def list_users(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminUserOut]:
    return AdminUsersService(db).list_users()


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
def change_user_role(
    user_id: int,
    body: AdminUserRolePatch,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    return AdminUsersService(db).change_user_role(user_id, body)


@router.post("/users/{user_id}/move", response_model=AdminUserOut)
def move_user(
    user_id: int,
    body: AdminUserMoveBody,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    return AdminUsersService(db).move_user(user_id, body)


@router.patch("/users/{user_id}/app-admin", response_model=AdminUserOut)
def set_app_admin(
    user_id: int,
    body: AdminUserAppAdminPatch,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    return AdminUsersService(db).set_app_admin(user_id, body)


@router.post("/users/{user_id}/disable", response_model=AdminUserOut)
def disable_account(user_id: int, admin: AppAdmin, db: Session = Depends(get_db)) -> AdminUserOut:
    return AdminUsersService(db).disable_account(user_id, admin)


@router.post("/users/{user_id}/enable", response_model=AdminUserOut)
def enable_account(user_id: int, _admin: AppAdmin, db: Session = Depends(get_db)) -> AdminUserOut:
    return AdminUsersService(db).enable_account(user_id)


@router.delete("/users/{user_id}/membership", response_model=AdminUserOut)
def remove_from_family(
    user_id: int, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminUserOut:
    return AdminUsersService(db).remove_from_family(user_id, admin)


@router.get("/families", response_model=list[AdminFamilyOut])
def list_families(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminFamilyOut]:
    return AdminFamiliesService(db).list_families()


@router.post("/families", response_model=AdminFamilyOut, status_code=status.HTTP_201_CREATED)
def create_family(
    body: AdminFamilyCreate, _admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminFamilyOut:
    return AdminFamiliesService(db).create_family(body)


@router.patch("/families/{family_id}", response_model=AdminFamilyOut)
def rename_family(
    family_id: int,
    body: AdminFamilyRename,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminFamilyOut:
    return AdminFamiliesService(db).rename_family(family_id, body)


@router.delete("/families/{family_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_family(
    family_id: int,
    body: AdminFamilyDeleteBody,
    admin: AppAdmin,
    db: Session = Depends(get_db),
) -> None:
    AdminFamiliesService(db).delete_family(family_id, body, admin)


@router.get("/invites", response_model=list[AdminInviteOut])
def list_invites(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminInviteOut]:
    return AdminInvitesService(db).list_invites()


@router.post("/invites", response_model=AdminInviteCreatedOut, status_code=status.HTTP_201_CREATED)
def create_invite(
    body: AdminInviteCreate, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminInviteCreatedOut:
    return AdminInvitesService(db).create_invite(body, admin)


@router.post(
    "/invites/new-family",
    response_model=AdminInviteCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
def create_family_invite(
    body: AdminNewFamilyInviteCreate, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminInviteCreatedOut:
    return AdminInvitesService(db).create_family_invite(body, admin)


@router.get("/beta-requests", response_model=list[BetaAccessRequestOut])
def list_beta_requests(
    _admin: AppAdmin, db: Session = Depends(get_db)
) -> list[BetaAccessRequestOut]:
    return BetaAccessService(db).list_requests()


@router.post("/beta-requests/{request_id}/approve", response_model=BetaAccessApprovedOut)
def approve_beta_request(
    request_id: int,
    body: BetaAccessApproveBody,
    admin: AppAdmin,
    db: Session = Depends(get_db),
) -> BetaAccessApprovedOut:
    return BetaAccessService(db).approve(request_id, body, admin)


@router.post("/beta-requests/{request_id}/reject", response_model=BetaAccessRejectedOut)
def reject_beta_request(
    request_id: int, _admin: AppAdmin, db: Session = Depends(get_db)
) -> BetaAccessRejectedOut:
    return BetaAccessService(db).reject(request_id)


@router.post("/invites/{invite_id}/resend", response_model=AdminInviteCreatedOut)
def resend_invite(
    invite_id: int, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminInviteCreatedOut:
    return AdminInvitesService(db).resend_invite(invite_id, admin)


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(invite_id: int, _admin: AppAdmin, db: Session = Depends(get_db)) -> None:
    AdminInvitesService(db).revoke_invite(invite_id)


@router.get("/permissions", response_model=list[PermissionOut])
def list_permissions(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[PermissionOut]:
    return AdminRolesService(db).list_permissions()


@router.get("/roles", response_model=list[AdminRoleOut])
def list_roles(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminRoleOut]:
    return AdminRolesService(db).list_roles()


@router.post("/roles", response_model=AdminRoleOut, status_code=status.HTTP_201_CREATED)
def create_role(
    body: AdminRoleCreate, _admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminRoleOut:
    return AdminRolesService(db).create_role(body)


@router.patch("/roles/{role_id}", response_model=AdminRoleOut)
def update_role(
    role_id: int,
    body: AdminRoleUpdate,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminRoleOut:
    return AdminRolesService(db).update_role(role_id, body)


@router.delete("/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_role(role_id: int, _admin: AppAdmin, db: Session = Depends(get_db)) -> None:
    AdminRolesService(db).delete_role(role_id)


@router.get("/backup/export")
def export_backup(_admin: AppAdmin, db: Session = Depends(get_db)):
    return AdminBackupService(db).export_backup()


@router.post("/backup/import", response_model=AdminBackupImportOut)
async def import_backup(
    _admin: AppAdmin,
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
) -> AdminBackupImportOut:
    return await AdminBackupService(db).import_backup(file)
