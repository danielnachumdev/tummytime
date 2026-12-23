"""Email invite links and track whether the current token was delivered."""

import math
import secrets
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..auth.security import api_token_hasher
from ..config import get_settings
from ..db.models import BetaAccessRequest, FamilyInvite, User
from ..gateways.admin import AdminGateway
from ..gateways.beta import BetaAccessGateway
from ..i18n.locale import UserLocale
from ..schemas.admin import EmailStatus
from .email.invite_email_renderer import InviteEmailContent, InviteEmailRenderer
from .email.transactional_mailer import TransactionalMailer


class InviteDelivery:
    """Send invite emails; resending rotates the token so only the newest link works."""

    def __init__(self, db: Session, mailer: TransactionalMailer | None = None) -> None:
        self._gateway = AdminGateway(db)
        self._beta = BetaAccessGateway(db)
        self._mailer = mailer or TransactionalMailer()
        self._renderer = InviteEmailRenderer()

    def send_from(self, invite: FamilyInvite, raw: str, inviter: User) -> EmailStatus:
        approved_request = self._beta.by_invite_id(invite.id)
        if approved_request is not None:
            return self.send_approved(invite, raw, approved_request)
        return self._send(
            invite,
            raw,
            locale=UserLocale.for_user(inviter),
            inviter_name=inviter.display_name,
        )

    def send_approved(
        self, invite: FamilyInvite, raw: str, request: BetaAccessRequest
    ) -> EmailStatus:
        return self._send(
            invite,
            raw,
            locale=request.locale,
            recipient_name=request.display_name,
            approved=True,
        )

    def resend(self, invite: FamilyInvite, actor: User) -> tuple[str, EmailStatus]:
        self._require_resendable(invite)
        raw = secrets.token_urlsafe(32)
        invite.token_hash = api_token_hasher.hash(raw)
        invite.emailed_at = None
        self._gateway.commit_refresh(invite)
        return raw, self.send_from(invite, raw, actor)

    def _send(
        self,
        invite: FamilyInvite,
        raw: str,
        *,
        locale: str,
        inviter_name: str | None = None,
        recipient_name: str | None = None,
        approved: bool = False,
    ) -> EmailStatus:
        if not invite.email:
            return "no_email"
        content = InviteEmailContent(
            to_email=invite.email,
            url=f"{get_settings().public_origin}/invite/{raw}",
            family_name=self._family_name(invite),
            days_left=self._days_left(invite),
            locale=locale,
            inviter_name=inviter_name,
            recipient_name=recipient_name,
            approved=approved,
        )
        status = self._mailer.deliver(self._renderer.render(content))
        invite.emailed_at = datetime.now(UTC) if status == "sent" else None
        self._gateway.commit_refresh(invite)
        return status

    def _require_resendable(self, invite: FamilyInvite) -> None:
        if invite.accepted_at is not None:
            raise HTTPException(status_code=409, detail="Invite already accepted")
        if self._days_left(invite) <= 0:
            raise HTTPException(status_code=410, detail="Invite expired")
        if not invite.email:
            raise HTTPException(status_code=400, detail="This invite has no email address")
        if not self._mailer.configured():
            raise HTTPException(status_code=409, detail="Email is not configured")

    def _family_name(self, invite: FamilyInvite) -> str:
        family = self._gateway.get_family(invite.family_id)
        return family.name if family else "Tummytime"

    @staticmethod
    def _days_left(invite: FamilyInvite) -> int:
        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        seconds = (expires - datetime.now(UTC)).total_seconds()
        return max(0, math.ceil(seconds / 86400))
