from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class AdminBackupImportOut(BaseModel):
    status: str = "ok"
    format_version: int
    created_at: str
    app_version: str
    message: str = "Backup restored. Sign in again if your session no longer works."


class AdminUserOut(BaseModel):
    id: int
    email: str
    display_name: str
    family_id: int | None
    family_name: str | None
    role: str | None
    is_app_admin: bool
    disabled_at: datetime | None
    created_at: datetime


class AdminUserRolePatch(BaseModel):
    role: str = Field(min_length=1, max_length=32)


class AdminUserMoveBody(BaseModel):
    family_id: int
    role: str | None = Field(default=None, min_length=1, max_length=32)


class AdminUserAppAdminPatch(BaseModel):
    is_app_admin: bool


class AdminFamilyOut(BaseModel):
    id: int
    name: str
    created_at: datetime
    member_count: int
    baby_count: int


class AdminFamilyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class AdminFamilyRename(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class AdminFamilyDeleteBody(BaseModel):
    confirm_name: str


class AdminInviteCreate(BaseModel):
    family_id: int
    role: str = Field(default="parent", min_length=1, max_length=32)
    email: EmailStr | None = None


class AdminInviteOut(BaseModel):
    id: int
    family_id: int
    family_name: str | None
    role: str
    email: str | None
    status: Literal["pending", "accepted", "expired"]
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime
    emailed_at: datetime | None = None


EmailStatus = Literal["sent", "failed", "not_configured", "no_email"]


class AdminInviteCreatedOut(AdminInviteOut):
    token: str
    accept_path: str
    email_status: EmailStatus = "no_email"


class PermissionOut(BaseModel):
    code: str
    description: str


class AdminRoleOut(BaseModel):
    id: int
    name: str
    description: str
    is_system: bool
    scope: Literal["membership", "token", "app"]
    permissions: list[str]
    member_count: int


class AdminRoleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=32)
    description: str = Field(default="", max_length=255)
    permissions: list[str] = []


class AdminRoleUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=32)
    description: str | None = Field(default=None, max_length=255)
    permissions: list[str] | None = None
