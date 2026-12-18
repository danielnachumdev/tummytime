from __future__ import annotations

import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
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
from tummytime.admin.gateway import AdminGateway
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.models import Family, FamilyInvite, FamilyMembership, Role, User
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

INVITE_TTL = timedelta(days=14)


class AdminService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = AdminGateway(db)

    def list_users(self) -> list[AdminUserOut]:
        return [self._user_out(user) for user in self._gateway.list_users()]

    def change_user_role(self, user_id: int, body: AdminUserRolePatch) -> AdminUserOut:
        user = self._require_user(user_id)
        membership = self._gateway.membership_for_user(user.id)
        if membership is None:
            raise HTTPException(
                status_code=409, detail="User has no family; move them to a family first"
            )
        membership.role = self._require_membership_role(body.role).name
        self._gateway.commit()
        return self._user_out(user)

    def move_user(self, user_id: int, body: AdminUserMoveBody) -> AdminUserOut:
        user = self._require_user(user_id)
        family = self._require_family(body.family_id)
        membership = self._gateway.membership_for_user(user.id)
        role_name = body.role or (membership.role if membership else DEFAULT_MEMBERSHIP_ROLE)
        role = self._require_membership_role(role_name)
        if membership is None:
            self._gateway.add(
                FamilyMembership(family_id=family.id, user_id=user.id, role=role.name)
            )
        else:
            if membership.family_id != family.id:
                revoke_api_tokens(self._db, user.id)
            membership.family_id = family.id
            membership.role = role.name
        self._gateway.commit()
        return self._user_out(user)

    def set_app_admin(self, user_id: int, body: AdminUserAppAdminPatch) -> AdminUserOut:
        user = self._require_user(user_id)
        if body.is_app_admin and user.disabled_at is not None:
            raise HTTPException(status_code=409, detail="Enable the account first")
        if not body.is_app_admin:
            self._guard_last_admin(user, "demote")
        set_user_app_admin(self._db, user.id, enabled=body.is_app_admin)
        self._gateway.commit()
        return self._user_out(user)

    def disable_account(self, user_id: int, admin: User) -> AdminUserOut:
        user = self._require_user(user_id)
        if user.id == admin.id:
            raise HTTPException(status_code=409, detail="You cannot disable your own account")
        self._guard_last_admin(user, "disable")
        disable_user(self._db, user)
        self._gateway.commit()
        return self._user_out(user)

    def enable_account(self, user_id: int) -> AdminUserOut:
        user = self._require_user(user_id)
        if self._gateway.membership_for_user(user.id) is None:
            raise HTTPException(
                status_code=409, detail="Move the user into a family before enabling"
            )
        user.disabled_at = None
        self._gateway.commit()
        return self._user_out(user)

    def remove_from_family(self, user_id: int, admin: User) -> AdminUserOut:
        user = self._require_user(user_id)
        if user.id == admin.id:
            raise HTTPException(status_code=409, detail="You cannot remove yourself")
        membership = self._gateway.membership_for_user(user.id)
        if membership is None:
            raise HTTPException(status_code=404, detail="User has no family")
        self._guard_last_admin(user, "remove")
        self._gateway.delete(membership)
        disable_user(self._db, user)
        self._gateway.commit()
        return self._user_out(user)

    def list_families(self) -> list[AdminFamilyOut]:
        return [self._family_out(family) for family in self._gateway.list_families()]

    def create_family(self, body: AdminFamilyCreate) -> AdminFamilyOut:
        name = body.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Family name is required")
        family = Family(name=name)
        self._gateway.add(family)
        self._gateway.commit()
        ensure_default_rules(self._db, family.id)
        self._gateway.refresh(family)
        return self._family_out(family)

    def rename_family(self, family_id: int, body: AdminFamilyRename) -> AdminFamilyOut:
        family = self._require_family(family_id)
        name = body.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Family name is required")
        family.name = name
        self._gateway.commit()
        return self._family_out(family)

    def delete_family(
        self, family_id: int, body: AdminFamilyDeleteBody, admin: User
    ) -> None:
        family = self._require_family(family_id)
        if body.confirm_name.strip() != family.name.strip():
            raise HTTPException(status_code=400, detail="Type the family name to confirm")
        own = self._gateway.membership_for_user(admin.id)
        if own is not None and own.family_id == family.id:
            raise HTTPException(status_code=409, detail="You cannot delete your own family")
        admin_member = self._gateway.app_admin_in_family(family.id, APP_ADMIN_ROLE)
        if admin_member is not None:
            raise HTTPException(
                status_code=409,
                detail="Family includes an app admin; move or demote them first",
            )
        purge_family(self._db, family)

    def list_invites(self) -> list[AdminInviteOut]:
        names = self._gateway.family_names()
        return [
            self._invite_out(inv, names.get(inv.family_id))
            for inv in self._gateway.list_invites()
        ]

    def create_invite(
        self, body: AdminInviteCreate, admin: User
    ) -> AdminInviteCreatedOut:
        family = self._require_family(body.family_id)
        role = self._require_membership_role(body.role)
        email = str(body.email).strip().lower() if body.email else None
        if email and self._gateway.user_id_by_email(email) is not None:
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
        self._gateway.add(invite)
        self._gateway.commit_refresh(invite)
        base = self._invite_out(invite, family.name)
        return AdminInviteCreatedOut(
            **base.model_dump(), token=raw, accept_path=f"/invite/{raw}"
        )

    def revoke_invite(self, invite_id: int) -> None:
        invite = self._gateway.get_invite(invite_id)
        if invite is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        self._gateway.delete(invite)
        self._gateway.commit()

    def list_permissions(self) -> list[PermissionOut]:
        return [
            PermissionOut(code=p.code, description=p.description)
            for p in self._gateway.list_permissions()
        ]

    def list_roles(self) -> list[AdminRoleOut]:
        return [self._role_out(role) for role in RbacGateway(self._db).list_roles()]

    def create_role(self, body: AdminRoleCreate) -> AdminRoleOut:
        name = custom_roles.normalize_role_name(self._db, body.name)
        perms = custom_roles.resolve_permissions(self._db, body.permissions)
        role = Role(name=name, description=body.description.strip(), is_system=False)
        self._gateway.add(role)
        self._gateway.flush()
        custom_roles.set_role_permissions(self._db, role, perms)
        self._gateway.commit_refresh(role)
        return self._role_out(role)

    def update_role(self, role_id: int, body: AdminRoleUpdate) -> AdminRoleOut:
        role = self._gateway.get_role(role_id)
        if role is None:
            raise HTTPException(status_code=404, detail="Role not found")
        custom_roles.require_custom(role)
        if body.name is not None:
            name = custom_roles.normalize_role_name(self._db, body.name, current=role)
            if name != role.name:
                custom_roles.rename_assignments(self._db, role.name, name)
                role.name = name
        if body.description is not None:
            role.description = body.description.strip()
        if body.permissions is not None:
            custom_roles.set_role_permissions(
                self._db, role, custom_roles.resolve_permissions(self._db, body.permissions)
            )
        self._gateway.commit_refresh(role)
        return self._role_out(role)

    def delete_role(self, role_id: int) -> None:
        role = self._gateway.get_role(role_id)
        if role is None:
            raise HTTPException(status_code=404, detail="Role not found")
        custom_roles.require_custom(role)
        custom_roles.delete_custom_role(self._db, role)
        self._gateway.commit()

    def export_backup(self) -> FileResponse:
        self._db.close()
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

    async def import_backup(self, file: UploadFile) -> AdminBackupImportOut:
        payload = await file.read()
        self._db.close()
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

    def _require_user(self, user_id: int) -> User:
        user = self._gateway.get_user(user_id)
        if user is None:
            raise HTTPException(status_code=404, detail="User not found")
        return user

    def _require_family(self, family_id: int) -> Family:
        family = self._gateway.get_family(family_id)
        if family is None:
            raise HTTPException(status_code=404, detail="Family not found")
        return family

    def _require_membership_role(self, name: str) -> Role:
        role = RbacGateway(self._db).membership_role_by_name(name.strip().lower())
        if role is None:
            raise HTTPException(status_code=400, detail="Unknown or non-assignable role")
        return role

    def _user_out(self, user: User) -> AdminUserOut:
        membership = self._gateway.membership_for_user(user.id)
        family = (
            self._gateway.get_family(membership.family_id) if membership else None
        )
        return AdminUserOut(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            family_id=family.id if family else None,
            family_name=family.name if family else None,
            role=membership.role if membership else None,
            is_app_admin=user_is_app_admin(self._db, user.id),
            disabled_at=user.disabled_at,
            created_at=user.created_at,
        )

    def _guard_last_admin(self, user: User, action: str) -> None:
        if user_is_app_admin(self._db, user.id) and enabled_app_admin_count(
            self._db, excluding_user_id=user.id
        ) == 0:
            raise HTTPException(status_code=409, detail=f"Cannot {action} the last app admin")

    @staticmethod
    def _invite_status(invite: FamilyInvite) -> str:
        if invite.accepted_at is not None:
            return "accepted"
        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        return "expired" if expires <= datetime.now(UTC) else "pending"

    def _invite_out(self, invite: FamilyInvite, family_name: str | None) -> AdminInviteOut:
        return AdminInviteOut(
            id=invite.id,
            family_id=invite.family_id,
            family_name=family_name,
            role=invite.role,
            email=invite.email,
            status=self._invite_status(invite),
            expires_at=invite.expires_at,
            accepted_at=invite.accepted_at,
            created_at=invite.created_at,
        )

    def _role_out(self, role: Role) -> AdminRoleOut:
        return AdminRoleOut(
            id=role.id,
            name=role.name,
            description=role.description,
            is_system=role.is_system,
            scope=custom_roles.role_scope(role),
            permissions=sorted(RbacGateway(self._db).permission_codes_for_role(role.id)),
            member_count=custom_roles.member_count(self._db, role.name),
        )

    def _family_out(self, family: Family) -> AdminFamilyOut:
        return AdminFamilyOut(
            id=family.id,
            name=family.name,
            created_at=family.created_at,
            member_count=self._gateway.family_member_count(family.id),
            baby_count=self._gateway.family_baby_count(family.id),
        )
