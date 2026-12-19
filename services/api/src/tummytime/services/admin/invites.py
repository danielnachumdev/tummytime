import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...auth.security import api_token_hasher
from ...db.models import FamilyInvite, User
from ...schemas import AdminInviteCreate, AdminInviteCreatedOut, AdminInviteOut
from .lookup import AdminLookup
from .presenter import AdminPresenter

INVITE_TTL = timedelta(days=14)


class AdminInvitesService:
    def __init__(self, db: Session) -> None:
        self._lookup = AdminLookup(db)
        self._present = AdminPresenter(self._lookup)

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
        if email and self._lookup.gateway.user_id_by_email(email) is not None:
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
        self._lookup.gateway.add(invite)
        self._lookup.gateway.commit_refresh(invite)
        base = self._present.invite_out(invite, family.name)
        return AdminInviteCreatedOut(**base.model_dump(), token=raw, accept_path=f"/invite/{raw}")

    def revoke_invite(self, invite_id: int) -> None:
        invite = self._lookup.gateway.get_invite(invite_id)
        if invite is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        self._lookup.gateway.delete(invite)
        self._lookup.gateway.commit()
