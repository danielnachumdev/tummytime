from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from .admin import AdminInviteCreatedOut, EmailStatus


class BetaAccessRequestCreate(BaseModel):
    family_name: str | None = Field(default=None, max_length=200)
    display_name: str | None = Field(
        default=None,
        max_length=200,
        description="Legacy requester name; send family_name instead.",
    )
    email: EmailStr
    locale: Literal["en", "he"] = "en"
    note: str | None = Field(default=None, max_length=500)

    @field_validator("family_name", "display_name")
    @classmethod
    def blank_to_none(cls, value: str | None) -> str | None:
        stripped = value.strip() if value else ""
        return stripped or None

    @model_validator(mode="after")
    def require_a_name(self) -> "BetaAccessRequestCreate":
        if self.family_name is None and self.display_name is None:
            raise ValueError("Provide family_name")
        return self


class BetaAccessRequestReceivedOut(BaseModel):
    status: Literal["received"] = "received"


class BetaAccessRequestOut(BaseModel):
    id: int
    family_name: str | None
    display_name: str | None
    email: str
    locale: str
    note: str | None
    status: Literal["pending", "approved", "rejected", "waitlisted"]
    family_id: int | None
    invite_id: int | None
    created_at: datetime
    reviewed_at: datetime | None
    waitlisted_at: datetime | None = None


class BetaAccessApproveBody(BaseModel):
    family_name: str | None = Field(default=None, min_length=1, max_length=200)


class BetaAccessApprovedOut(BaseModel):
    request: BetaAccessRequestOut
    invite: AdminInviteCreatedOut


class BetaAccessRejectedOut(BaseModel):
    request: BetaAccessRequestOut
    email_status: EmailStatus
    waitlist_path: str


class BetaWaitlistOut(BaseModel):
    status: Literal["waitlisted"] = "waitlisted"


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
    emailed_at: datetime | None = None


class FamilyInviteCreatedOut(FamilyInviteOut):
    token: str
    accept_path: str
    email_status: EmailStatus = "no_email"
