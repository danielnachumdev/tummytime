import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..auth.security import api_token_hasher
from ..config import get_settings
from ..db.models import BetaAccessRequest, FamilyInvite, User
from ..gateways.admin import AdminGateway
from ..gateways.beta import BetaAccessGateway
from ..i18n.beta_access_copy import BetaAccessCopy
from ..schemas import (
    AdminNewFamilyInviteCreate,
    BetaAccessApproveBody,
    BetaAccessApprovedOut,
    BetaAccessRejectedOut,
    BetaAccessRequestCreate,
    BetaAccessRequestOut,
    BetaAccessRequestReceivedOut,
    BetaWaitlistOut,
)
from .admin.invites import AdminInvitesService
from .email.rejection_email_renderer import RejectionEmailRenderer
from .email.transactional_mailer import TransactionalMailer
from .invite_delivery import InviteDelivery

WAITLIST_TTL = timedelta(days=180)
_APPROVABLE = frozenset({"pending", "waitlisted"})


class BetaAccessService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = BetaAccessGateway(db)
        self._admin = AdminGateway(db)

    def submit(self, body: BetaAccessRequestCreate) -> BetaAccessRequestReceivedOut:
        email = str(body.email).strip().lower()
        if self._admin.user_id_by_email(email) is not None:
            raise HTTPException(status_code=409, detail="This email already has an account")
        if self._gateway.pending_by_email(email) is not None:
            return BetaAccessRequestReceivedOut()
        note = body.note.strip() if body.note else None
        row = BetaAccessRequest(
            family_name=body.family_name,
            display_name=body.display_name,
            email=email,
            locale=body.locale,
            note=note or None,
            status="pending",
        )
        self._gateway.add(row)
        self._gateway.commit()
        return BetaAccessRequestReceivedOut()

    def list_requests(self) -> list[BetaAccessRequestOut]:
        return [self._out(row) for row in self._gateway.list_requests()]

    def approve(
        self, request_id: int, body: BetaAccessApproveBody, admin: User
    ) -> BetaAccessApprovedOut:
        row = self._require_status(request_id, _APPROVABLE)
        family_name = (body.family_name or self._requested_family_name(row)).strip()
        created = AdminInvitesService(self._db).create_family_invite(
            AdminNewFamilyInviteCreate(family_name=family_name, email=row.email),
            admin,
            notify=False,
        )
        row.status = "approved"
        row.family_id = created.family_id
        row.invite_id = created.id
        row.reviewed_at = datetime.now(UTC)
        row.waitlist_token_hash = None
        self._gateway.commit_refresh(row)
        invite = self._db.get(FamilyInvite, created.id)
        assert invite is not None
        status = InviteDelivery(self._db).send_approved(invite, created.token, row)
        invite_out = created.model_copy(
            update={"email_status": status, "emailed_at": invite.emailed_at}
        )
        return BetaAccessApprovedOut(request=self._out(row), invite=invite_out)

    def reject(self, request_id: int) -> BetaAccessRejectedOut:
        row = self._require_status(request_id, frozenset({"pending"}))
        raw = secrets.token_urlsafe(32)
        row.status = "rejected"
        row.reviewed_at = datetime.now(UTC)
        row.waitlist_token_hash = api_token_hasher.hash(raw)
        self._gateway.commit_refresh(row)
        message = RejectionEmailRenderer().render(
            to_email=row.email,
            name=row.display_name,
            url=f"{get_settings().public_origin}/waitlist/{raw}",
            locale=row.locale,
        )
        status = TransactionalMailer().deliver(message)
        return BetaAccessRejectedOut(
            request=self._out(row), email_status=status, waitlist_path=f"/waitlist/{raw}"
        )

    def join_waitlist(self, raw_token: str) -> BetaWaitlistOut:
        row = self._gateway.by_waitlist_token_hash(api_token_hasher.hash(raw_token))
        if row is None:
            raise HTTPException(status_code=404, detail="Waitlist link not found")
        if row.status == "waitlisted":
            return BetaWaitlistOut()
        if row.status != "rejected" or self._waitlist_expired(row):
            raise HTTPException(status_code=410, detail="Waitlist link expired")
        row.status = "waitlisted"
        row.waitlisted_at = datetime.now(UTC)
        self._gateway.commit()
        return BetaWaitlistOut()

    def _require_status(self, request_id: int, allowed: frozenset[str]) -> BetaAccessRequest:
        row = self._gateway.get(request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Access request not found")
        if row.status not in allowed:
            raise HTTPException(status_code=409, detail="Access request already reviewed")
        return row

    @staticmethod
    def _requested_family_name(row: BetaAccessRequest) -> str:
        if row.family_name:
            return row.family_name
        return BetaAccessCopy.default_family_name(row.locale, row.display_name or row.email)

    @staticmethod
    def _waitlist_expired(row: BetaAccessRequest) -> bool:
        reviewed = row.reviewed_at
        if reviewed is None:
            return False
        if reviewed.tzinfo is None:
            reviewed = reviewed.replace(tzinfo=UTC)
        return reviewed + WAITLIST_TTL <= datetime.now(UTC)

    @staticmethod
    def _out(row: BetaAccessRequest) -> BetaAccessRequestOut:
        return BetaAccessRequestOut(
            id=row.id,
            family_name=row.family_name,
            display_name=row.display_name,
            email=row.email,
            locale=row.locale,
            note=row.note,
            status=row.status,  # type: ignore[arg-type]
            family_id=row.family_id,
            invite_id=row.invite_id,
            created_at=row.created_at,
            reviewed_at=row.reviewed_at,
            waitlisted_at=row.waitlisted_at,
        )
