from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..auth.deps import AuthContext
from ..db.models import FamilyInvite
from ..gateways.admin import AdminGateway
from ..schemas import FamilyInviteCreate, FamilyInviteCreatedOut, FamilyInviteOut
from ..services.admin.presenter import AdminPresenter
from .invite_issuer import InviteIssuer


class FamilyInvitesService:
    """Parent-managed invites into the signed-in family."""

    def __init__(self, db: Session) -> None:
        self._gateway = AdminGateway(db)
        self._issuer = InviteIssuer(db)

    def list_invites(self, ctx: AuthContext) -> list[FamilyInviteOut]:
        return [self._out(invite) for invite in self._family_invites(ctx.family_id)]

    def create_invite(self, ctx: AuthContext, body: FamilyInviteCreate) -> FamilyInviteCreatedOut:
        email = str(body.email).strip().lower() if body.email else None
        invite, raw = self._issuer.mint(
            family_id=ctx.family_id,
            role="parent",
            email=email,
            created_by_user_id=ctx.user.id,
        )
        self._gateway.commit_refresh(invite)
        base = self._out(invite)
        return FamilyInviteCreatedOut(
            **base.model_dump(), token=raw, accept_path=f"/invite/{raw}"
        )

    def revoke_invite(self, ctx: AuthContext, invite_id: int) -> None:
        invite = self._gateway.get_invite(invite_id)
        if invite is None or invite.family_id != ctx.family_id:
            raise HTTPException(status_code=404, detail="Invite not found")
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        self._gateway.delete(invite)
        self._gateway.commit()

    def _family_invites(self, family_id: int) -> list[FamilyInvite]:
        return [invite for invite in self._gateway.list_invites() if invite.family_id == family_id]

    @staticmethod
    def _out(invite: FamilyInvite) -> FamilyInviteOut:
        return FamilyInviteOut(
            id=invite.id,
            email=invite.email,
            status=AdminPresenter.invite_status(invite),  # type: ignore[arg-type]
            expires_at=invite.expires_at,
            accepted_at=invite.accepted_at,
            created_at=invite.created_at,
        )
