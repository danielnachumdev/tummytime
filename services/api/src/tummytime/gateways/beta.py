from sqlalchemy import select

from ..db.models import BetaAccessRequest
from .base import BaseGateway


class BetaAccessGateway(BaseGateway[BetaAccessRequest]):
    model = BetaAccessRequest

    def list_requests(self) -> list[BetaAccessRequest]:
        return list(
            self._db.scalars(
                select(BetaAccessRequest).order_by(
                    BetaAccessRequest.created_at.desc(), BetaAccessRequest.id.desc()
                )
            ).all()
        )

    def pending_by_email(self, email: str) -> BetaAccessRequest | None:
        return self._db.scalar(
            select(BetaAccessRequest).where(
                BetaAccessRequest.email == email,
                BetaAccessRequest.status == "pending",
            )
        )

    def by_invite_id(self, invite_id: int) -> BetaAccessRequest | None:
        return self._db.scalar(
            select(BetaAccessRequest).where(BetaAccessRequest.invite_id == invite_id)
        )

    def by_waitlist_token_hash(self, token_hash: str) -> BetaAccessRequest | None:
        return self._db.scalar(
            select(BetaAccessRequest).where(BetaAccessRequest.waitlist_token_hash == token_hash)
        )
