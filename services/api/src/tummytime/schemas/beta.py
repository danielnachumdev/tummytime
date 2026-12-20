from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from .admin import AdminInviteCreatedOut


class BetaAccessRequestCreate(BaseModel):
    display_name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    locale: Literal["en", "he"] = "en"
    note: str | None = Field(default=None, max_length=500)


class BetaAccessRequestReceivedOut(BaseModel):
    status: Literal["received"] = "received"


class BetaAccessRequestOut(BaseModel):
    id: int
    display_name: str
    email: str
    locale: str
    note: str | None
    status: Literal["pending", "approved", "rejected"]
    family_id: int | None
    invite_id: int | None
    created_at: datetime
    reviewed_at: datetime | None


class BetaAccessApproveBody(BaseModel):
    family_name: str | None = Field(default=None, min_length=1, max_length=200)


class BetaAccessApprovedOut(BaseModel):
    request: BetaAccessRequestOut
    invite: AdminInviteCreatedOut


class AdminNewFamilyInviteCreate(BaseModel):
    family_name: str = Field(min_length=1, max_length=200)
    email: EmailStr | None = None


class FamilyInviteCreate(BaseModel):
    email: EmailStr | None = None


class FamilyInviteOut(BaseModel):
    id: int
    email: str | None
    status: Literal["pending", "accepted", "expired"]
    expires_at: datetime
    accepted_at: datetime | None
    created_at: datetime


class FamilyInviteCreatedOut(FamilyInviteOut):
    token: str
    accept_path: str
