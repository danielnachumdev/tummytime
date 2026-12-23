from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import FamilyInvite, User
from ...schemas import (
    AdminFamilyCreate,
    AdminInviteCreate,
    AdminInviteCreatedOut,
    AdminInviteOut,
    AdminNewFamilyInviteCreate,
)
from ...schemas.admin import EmailStatus
from ..invite_delivery import InviteDelivery
from ..invite_issuer import InviteIssuer
from .families import AdminFamiliesService
from .lookup import AdminLookup
from .presenter import AdminPresenter


class AdminInvitesService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._lookup = AdminLookup(db)
        self._present = AdminPresenter(self._lookup)
        self._issuer = InviteIssuer(db)

    def list_invites(self) -> list[AdminInviteOut]:
        names = self._lookup.gateway.family_names()
        return [
            self._present.invite_out(invite, names.get(invite.family_id))
            for invite in self._lookup.gateway.list_invites()
        ]

    def create_invite(self, body: AdminInviteCreate, admin: User) -> AdminInviteCreatedOut:
        family = self._lookup.require_family(body.family_id)
        role = self._lookup.require_membership_role(body.role)
        email = str(body.email).strip().lower() if body.email else None
        return self._created(family.id, family.name, role.name, email, admin)

    def create_family_invite(
        self, body: AdminNewFamilyInviteCreate, admin: User, *, notify: bool = True
    ) -> AdminInviteCreatedOut:
        email = str(body.email).strip().lower() if body.email else None
        if email and self._lookup.gateway.user_id_by_email(email) is not None:
            raise HTTPException(
                status_code=409,
                detail="A user with this email already exists; move them to the family instead",
            )
        family = AdminFamiliesService(self._db).create_family(
            AdminFamilyCreate(name=body.family_name)
        )
        return self._created(family.id, family.name, "parent", email, admin, notify=notify)

    def resend_invite(self, invite_id: int, admin: User) -> AdminInviteCreatedOut:
        invite = self._lookup.gateway.get_invite(invite_id)
        if invite is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        raw, status = InviteDelivery(self._db).resend(invite, admin)
        family = self._lookup.gateway.get_family(invite.family_id)
        return self._created_out(invite, family.name if family else None, raw, status)

    def revoke_invite(self, invite_id: int) -> None:
        invite = self._lookup.gateway.get_invite(invite_id)
        if invite is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        self._lookup.gateway.delete(invite)
        self._lookup.gateway.commit()

    def _created(
        self,
        family_id: int,
        family_name: str,
        role: str,
        email: str | None,
        admin: User,
        *,
        notify: bool = True,
    ) -> AdminInviteCreatedOut:
        invite, raw = self._issuer.mint(
            family_id=family_id,
            role=role,
            email=email,
            created_by_user_id=admin.id,
        )
        self._lookup.gateway.commit_refresh(invite)
        status = InviteDelivery(self._db).send_from(invite, raw, admin) if notify else "no_email"
        return self._created_out(invite, family_name, raw, status)

    def _created_out(
        self, invite: FamilyInvite, family_name: str | None, raw: str, status: EmailStatus
    ) -> AdminInviteCreatedOut:
        base = self._present.invite_out(invite, family_name)
        return AdminInviteCreatedOut(
            **base.model_dump(),
            token=raw,
            accept_path=f"/invite/{raw}",
            email_status=status,
        )
