from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..auth.deps import AuthContext
from ..db.models import FamilyInvite
from ..gateways.admin import AdminGateway
from ..schemas import FamilyInviteCreate, FamilyInviteCreatedOut, FamilyInviteOut
from ..schemas.admin import EmailStatus
from ..services.admin.presenter import AdminPresenter
from .invite_delivery import InviteDelivery
from .invite_issuer import InviteIssuer


class FamilyInvitesService:
    """Parent-managed invites into the signed-in family."""

    def __init__(self, db: Session) -> None:
        self._gateway = AdminGateway(db)
        self._issuer = InviteIssuer(db)
        self._delivery = InviteDelivery(db)

    def list_invites(self, ctx: AuthContext) -> list[FamilyInviteOut]:
        return [
            self._out(invite) for invite in self._gateway.list_invites_for_family(ctx.family_id)
        ]

    def create_invite(self, ctx: AuthContext, body: FamilyInviteCreate) -> FamilyInviteCreatedOut:
        email = str(body.email).strip().lower() if body.email else None
        invite, raw = self._issuer.mint(
            family_id=ctx.family_id,
            role="parent",
            email=email,
            created_by_user_id=ctx.user.id,
        )
        self._gateway.commit_refresh(invite)
        return self._created_out(invite, raw, self._delivery.send_from(invite, raw, ctx.user))

    def resend_invite(self, ctx: AuthContext, invite_id: int) -> FamilyInviteCreatedOut:
        invite = self._family_invite(ctx, invite_id)
        raw, status = self._delivery.resend(invite, ctx.user)
        return self._created_out(invite, raw, status)

    def revoke_invite(self, ctx: AuthContext, invite_id: int) -> None:
        invite = self._family_invite(ctx, invite_id)
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        self._gateway.delete(invite)
        self._gateway.commit()

    def _family_invite(self, ctx: AuthContext, invite_id: int) -> FamilyInvite:
        invite = self._gateway.get_invite(invite_id)
        if invite is None or invite.family_id != ctx.family_id:
            raise HTTPException(status_code=404, detail="Invite not found")
        return invite

    def _created_out(
        self, invite: FamilyInvite, raw: str, status: EmailStatus
    ) -> FamilyInviteCreatedOut:
        return FamilyInviteCreatedOut(
            **self._out(invite).model_dump(),
            token=raw,
            accept_path=f"/invite/{raw}",
            email_status=status,
        )

    @staticmethod
    def _out(invite: FamilyInvite) -> FamilyInviteOut:
        return FamilyInviteOut(
            id=invite.id,
            email=invite.email,
            status=AdminPresenter.invite_status(invite),  # type: ignore[arg-type]
            expires_at=invite.expires_at,
            accepted_at=invite.accepted_at,
            created_at=invite.created_at,
            emailed_at=invite.emailed_at,
        )
