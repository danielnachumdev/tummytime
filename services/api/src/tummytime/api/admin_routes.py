from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from tummytime.admin import custom_roles
from tummytime.admin.account_access import (
    disable_user,
    enabled_app_admin_count,
    revoke_api_tokens,
    set_user_app_admin,
    user_is_app_admin,
)
from tummytime.admin.backup import BackupError, BackupExporter, BackupImporter
from tummytime.admin.family_purge import purge_family
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.deps import get_db, require_app_admin
from tummytime.models import (
    Baby,
    Family,
    FamilyInvite,
    FamilyMembership,
    Permission,
    Role,
    User,
    UserRole,
)
from tummytime.reminder_engine import ensure_default_rules
from tummytime.schemas import (
    AdminBackupImportOut,
    AdminFamilyCreate,
    AdminFamilyDeleteBody,
    AdminFamilyOut,
    AdminFamilyRename,
    AdminInviteCreate,
    AdminInviteCreatedOut,
    AdminInviteOut,
    AdminRoleCreate,
    AdminRoleOut,
    AdminRoleUpdate,
    AdminUserAppAdminPatch,
    AdminUserMoveBody,
    AdminUserOut,
    AdminUserRolePatch,
    PermissionOut,
)
from tummytime.security import api_token_hasher
from tummytime.seed.rbac_seeder import APP_ADMIN_ROLE, DEFAULT_MEMBERSHIP_ROLE

AppAdmin = Annotated[User, Depends(require_app_admin)]

router = APIRouter(prefix="/api/admin", tags=["admin"])

INVITE_TTL = timedelta(days=14)


# ---------- helpers ----------


def _membership(db: Session, user_id: int) -> FamilyMembership | None:
    return db.scalar(select(FamilyMembership).where(FamilyMembership.user_id == user_id))


def _require_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _require_family(db: Session, family_id: int) -> Family:
    family = db.get(Family, family_id)
    if family is None:
        raise HTTPException(status_code=404, detail="Family not found")
    return family


def _require_membership_role(db: Session, name: str) -> Role:
    role = RbacGateway(db).membership_role_by_name(name.strip().lower())
    if role is None:
        raise HTTPException(status_code=400, detail="Unknown or non-assignable role")
    return role


def _user_out(db: Session, user: User) -> AdminUserOut:
    membership = _membership(db, user.id)
    family = db.get(Family, membership.family_id) if membership else None
    return AdminUserOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        family_id=family.id if family else None,
        family_name=family.name if family else None,
        role=membership.role if membership else None,
        is_app_admin=user_is_app_admin(db, user.id),
        disabled_at=user.disabled_at,
        created_at=user.created_at,
    )


def _guard_last_admin(db: Session, user: User, action: str) -> None:
    if user_is_app_admin(db, user.id) and enabled_app_admin_count(
        db, excluding_user_id=user.id
    ) == 0:
        raise HTTPException(status_code=409, detail=f"Cannot {action} the last app admin")


def _invite_status(invite: FamilyInvite) -> str:
    if invite.accepted_at is not None:
        return "accepted"
    expires = invite.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=UTC)
    return "expired" if expires <= datetime.now(UTC) else "pending"


def _invite_out(invite: FamilyInvite, family_name: str | None) -> AdminInviteOut:
    return AdminInviteOut(
        id=invite.id,
        family_id=invite.family_id,
        family_name=family_name,
        role=invite.role,
        email=invite.email,
        status=_invite_status(invite),
        expires_at=invite.expires_at,
        accepted_at=invite.accepted_at,
        created_at=invite.created_at,
    )


def _role_out(db: Session, role: Role) -> AdminRoleOut:
    return AdminRoleOut(
        id=role.id,
        name=role.name,
        description=role.description,
        is_system=role.is_system,
        scope=custom_roles.role_scope(role),
        permissions=sorted(RbacGateway(db).permission_codes_for_role(role.id)),
        member_count=custom_roles.member_count(db, role.name),
    )


def _family_out(db: Session, family: Family) -> AdminFamilyOut:
    members = db.scalar(
        select(func.count())
        .select_from(FamilyMembership)
        .where(FamilyMembership.family_id == family.id)
    )
    babies = db.scalar(
        select(func.count()).select_from(Baby).where(Baby.family_id == family.id)
    )
    return AdminFamilyOut(
        id=family.id,
        name=family.name,
        created_at=family.created_at,
        member_count=int(members or 0),
        baby_count=int(babies or 0),
    )


# ---------- users ----------


@router.get("/users", response_model=list[AdminUserOut])
def list_users(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminUserOut]:
    users = db.scalars(select(User).order_by(User.created_at.asc(), User.id.asc()))
    return [_user_out(db, user) for user in users]


@router.patch("/users/{user_id}/role", response_model=AdminUserOut)
def change_user_role(
    user_id: int,
    body: AdminUserRolePatch,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    user = _require_user(db, user_id)
    membership = _membership(db, user.id)
    if membership is None:
        raise HTTPException(
            status_code=409, detail="User has no family; move them to a family first"
        )
    membership.role = _require_membership_role(db, body.role).name
    db.commit()
    return _user_out(db, user)


@router.post("/users/{user_id}/move", response_model=AdminUserOut)
def move_user(
    user_id: int,
    body: AdminUserMoveBody,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    user = _require_user(db, user_id)
    family = _require_family(db, body.family_id)
    membership = _membership(db, user.id)
    role_name = body.role or (membership.role if membership else DEFAULT_MEMBERSHIP_ROLE)
    role = _require_membership_role(db, role_name)
    if membership is None:
        db.add(FamilyMembership(family_id=family.id, user_id=user.id, role=role.name))
    else:
        if membership.family_id != family.id:
            # Tokens were minted against the previous family's data.
            revoke_api_tokens(db, user.id)
        membership.family_id = family.id
        membership.role = role.name
    db.commit()
    return _user_out(db, user)


@router.patch("/users/{user_id}/app-admin", response_model=AdminUserOut)
def set_app_admin(
    user_id: int,
    body: AdminUserAppAdminPatch,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminUserOut:
    user = _require_user(db, user_id)
    if body.is_app_admin and user.disabled_at is not None:
        raise HTTPException(status_code=409, detail="Enable the account first")
    if not body.is_app_admin:
        _guard_last_admin(db, user, "demote")
    set_user_app_admin(db, user.id, enabled=body.is_app_admin)
    db.commit()
    return _user_out(db, user)


@router.post("/users/{user_id}/disable", response_model=AdminUserOut)
def disable_account(
    user_id: int, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminUserOut:
    user = _require_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=409, detail="You cannot disable your own account")
    _guard_last_admin(db, user, "disable")
    disable_user(db, user)
    db.commit()
    return _user_out(db, user)


@router.post("/users/{user_id}/enable", response_model=AdminUserOut)
def enable_account(
    user_id: int, _admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminUserOut:
    user = _require_user(db, user_id)
    if _membership(db, user.id) is None:
        raise HTTPException(
            status_code=409, detail="Move the user into a family before enabling"
        )
    user.disabled_at = None
    db.commit()
    return _user_out(db, user)


@router.delete("/users/{user_id}/membership", response_model=AdminUserOut)
def remove_from_family(
    user_id: int, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminUserOut:
    """Remove the user from their family; they stay disabled until moved."""
    user = _require_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=409, detail="You cannot remove yourself")
    membership = _membership(db, user.id)
    if membership is None:
        raise HTTPException(status_code=404, detail="User has no family")
    _guard_last_admin(db, user, "remove")
    db.delete(membership)
    disable_user(db, user)
    db.commit()
    return _user_out(db, user)


# ---------- families ----------


@router.get("/families", response_model=list[AdminFamilyOut])
def list_families(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminFamilyOut]:
    families = db.scalars(select(Family).order_by(Family.name.asc(), Family.id.asc()))
    return [_family_out(db, family) for family in families]


@router.post(
    "/families", response_model=AdminFamilyOut, status_code=status.HTTP_201_CREATED
)
def create_family(
    body: AdminFamilyCreate, _admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminFamilyOut:
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Family name is required")
    family = Family(name=name)
    db.add(family)
    db.commit()
    ensure_default_rules(db, family.id)
    db.refresh(family)
    return _family_out(db, family)


@router.patch("/families/{family_id}", response_model=AdminFamilyOut)
def rename_family(
    family_id: int,
    body: AdminFamilyRename,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminFamilyOut:
    family = _require_family(db, family_id)
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Family name is required")
    family.name = name
    db.commit()
    return _family_out(db, family)


@router.delete("/families/{family_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_family(
    family_id: int,
    body: AdminFamilyDeleteBody,
    admin: AppAdmin,
    db: Session = Depends(get_db),
) -> None:
    family = _require_family(db, family_id)
    if body.confirm_name.strip() != family.name.strip():
        raise HTTPException(status_code=400, detail="Type the family name to confirm")
    own = _membership(db, admin.id)
    if own is not None and own.family_id == family.id:
        raise HTTPException(status_code=409, detail="You cannot delete your own family")
    admin_member = db.scalar(
        select(User.id)
        .join(FamilyMembership, FamilyMembership.user_id == User.id)
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .where(
            FamilyMembership.family_id == family.id,
            Role.name == APP_ADMIN_ROLE,
        )
        .limit(1)
    )
    if admin_member is not None:
        raise HTTPException(
            status_code=409,
            detail="Family includes an app admin; move or demote them first",
        )
    purge_family(db, family)


# ---------- invites ----------


@router.get("/invites", response_model=list[AdminInviteOut])
def list_invites(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminInviteOut]:
    names = dict(db.execute(select(Family.id, Family.name)).all())
    invites = db.scalars(
        select(FamilyInvite).order_by(FamilyInvite.created_at.desc(), FamilyInvite.id.desc())
    )
    return [_invite_out(inv, names.get(inv.family_id)) for inv in invites]


@router.post(
    "/invites", response_model=AdminInviteCreatedOut, status_code=status.HTTP_201_CREATED
)
def create_invite(
    body: AdminInviteCreate, admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminInviteCreatedOut:
    family = _require_family(db, body.family_id)
    role = _require_membership_role(db, body.role)
    email = str(body.email).strip().lower() if body.email else None
    if email and db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(
            status_code=409,
            detail="A user with this email already exists; move them to the family instead",
        )
    raw = secrets.token_urlsafe(32)
    invite = FamilyInvite(
        family_id=family.id,
        token_hash=api_token_hasher.hash(raw),
        email=email,
        role=role.name,
        created_by_user_id=admin.id,
        expires_at=datetime.now(UTC) + INVITE_TTL,
    )
    db.add(invite)
    db.commit()
    db.refresh(invite)
    base = _invite_out(invite, family.name)
    return AdminInviteCreatedOut(
        **base.model_dump(), token=raw, accept_path=f"/invite/{raw}"
    )


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(invite_id: int, _admin: AppAdmin, db: Session = Depends(get_db)) -> None:
    invite = db.get(FamilyInvite, invite_id)
    if invite is None:
        raise HTTPException(status_code=404, detail="Invite not found")
    if invite.accepted_at is not None:
        raise HTTPException(status_code=409, detail="Invite already accepted")
    db.delete(invite)
    db.commit()


# ---------- roles ----------


@router.get("/permissions", response_model=list[PermissionOut])
def list_permissions(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[PermissionOut]:
    perms = db.scalars(select(Permission).order_by(Permission.code.asc()))
    return [PermissionOut(code=p.code, description=p.description) for p in perms]


@router.get("/roles", response_model=list[AdminRoleOut])
def list_roles(_admin: AppAdmin, db: Session = Depends(get_db)) -> list[AdminRoleOut]:
    return [_role_out(db, role) for role in RbacGateway(db).list_roles()]


@router.post("/roles", response_model=AdminRoleOut, status_code=status.HTTP_201_CREATED)
def create_role(
    body: AdminRoleCreate, _admin: AppAdmin, db: Session = Depends(get_db)
) -> AdminRoleOut:
    name = custom_roles.normalize_role_name(db, body.name)
    perms = custom_roles.resolve_permissions(db, body.permissions)
    role = Role(name=name, description=body.description.strip(), is_system=False)
    db.add(role)
    db.flush()
    custom_roles.set_role_permissions(db, role, perms)
    db.commit()
    db.refresh(role)
    return _role_out(db, role)


@router.patch("/roles/{role_id}", response_model=AdminRoleOut)
def update_role(
    role_id: int,
    body: AdminRoleUpdate,
    _admin: AppAdmin,
    db: Session = Depends(get_db),
) -> AdminRoleOut:
    role = db.get(Role, role_id)
    if role is None:
        raise HTTPException(status_code=404, detail="Role not found")
    custom_roles.require_custom(role)
    if body.name is not None:
        name = custom_roles.normalize_role_name(db, body.name, current=role)
        if name != role.name:
            custom_roles.rename_assignments(db, role.name, name)
            role.name = name
    if body.description is not None:
        role.description = body.description.strip()
    if body.permissions is not None:
        custom_roles.set_role_permissions(
            db, role, custom_roles.resolve_permissions(db, body.permissions)
        )
    db.commit()
    db.refresh(role)
    return _role_out(db, role)


@router.delete("/roles/{role_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_role(role_id: int, _admin: AppAdmin, db: Session = Depends(get_db)) -> None:
    role = db.get(Role, role_id)
    if role is None:
        raise HTTPException(status_code=404, detail="Role not found")
    custom_roles.require_custom(role)
    custom_roles.delete_custom_role(db, role)
    db.commit()


# ---------- backup ----------


@router.get("/backup/export")
def export_backup(_admin: AppAdmin, db: Session = Depends(get_db)) -> FileResponse:
    """Download a zip of the full SQLite database plus media tree."""
    db.close()
    try:
        outcome = BackupExporter().export()
    except BackupError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return FileResponse(
        outcome.path,
        media_type=outcome.media_type,
        filename=outcome.filename,
        background=BackgroundTask(outcome.path.unlink, missing_ok=True),
    )


@router.post("/backup/import", response_model=AdminBackupImportOut)
async def import_backup(
    _admin: AppAdmin,
    db: Session = Depends(get_db),
    file: UploadFile = File(...),
) -> AdminBackupImportOut:
    """Replace-all restore from a tummytime backup zip (destructive)."""
    payload = await file.read()
    db.close()
    try:
        result = BackupImporter().import_bytes(payload)
    except BackupError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return AdminBackupImportOut(
        status="ok",
        format_version=result.manifest.format_version,
        created_at=result.manifest.created_at,
        app_version=result.manifest.app_version,
    )
