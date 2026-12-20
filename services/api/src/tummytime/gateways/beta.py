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
