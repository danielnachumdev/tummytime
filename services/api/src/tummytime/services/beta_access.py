from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import BetaAccessRequest, User
from ..gateways.admin import AdminGateway
from ..gateways.beta import BetaAccessGateway
from ..schemas import (
    AdminNewFamilyInviteCreate,
    BetaAccessApproveBody,
    BetaAccessApprovedOut,
    BetaAccessRequestCreate,
    BetaAccessRequestOut,
    BetaAccessRequestReceivedOut,
)
from .admin.invites import AdminInvitesService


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
            display_name=body.display_name.strip(),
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
        row = self._require_pending(request_id)
        family_name = (body.family_name or f"{row.display_name}'s family").strip()
        invite = AdminInvitesService(self._db).create_family_invite(
            AdminNewFamilyInviteCreate(family_name=family_name, email=row.email),
            admin,
        )
        row.status = "approved"
        row.family_id = invite.family_id
        row.invite_id = invite.id
        row.reviewed_at = datetime.now(UTC)
        self._gateway.commit_refresh(row)
        return BetaAccessApprovedOut(request=self._out(row), invite=invite)

    def reject(self, request_id: int) -> BetaAccessRequestOut:
        row = self._require_pending(request_id)
        row.status = "rejected"
        row.reviewed_at = datetime.now(UTC)
        self._gateway.commit_refresh(row)
        return self._out(row)

    def _require_pending(self, request_id: int) -> BetaAccessRequest:
        row = self._gateway.get(request_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Access request not found")
        if row.status != "pending":
            raise HTTPException(status_code=409, detail="Access request already reviewed")
        return row

    @staticmethod
    def _out(row: BetaAccessRequest) -> BetaAccessRequestOut:
        return BetaAccessRequestOut(
            id=row.id,
            display_name=row.display_name,
            email=row.email,
            locale=row.locale,
            note=row.note,
            status=row.status,  # type: ignore[arg-type]
            family_id=row.family_id,
            invite_id=row.invite_id,
            created_at=row.created_at,
            reviewed_at=row.reviewed_at,
        )
