from datetime import UTC, datetime

from sqlalchemy import select

from ..db.models import OtpChallenge
from .base import BaseGateway


class OtpChallengeGateway(BaseGateway[OtpChallenge]):
    model = OtpChallenge

    def latest_open(self, user_id: int, purpose: str) -> OtpChallenge | None:
        rows = self._db.scalars(
            select(OtpChallenge)
            .where(
                OtpChallenge.user_id == user_id,
                OtpChallenge.purpose == purpose,
                OtpChallenge.consumed_at.is_(None),
            )
            .order_by(OtpChallenge.id.desc())
        )
        return rows.first()

    def close_open(self, user_id: int, purpose: str) -> None:
        now = datetime.now(UTC)
        for row in self._db.scalars(
            select(OtpChallenge).where(
                OtpChallenge.user_id == user_id,
                OtpChallenge.purpose == purpose,
                OtpChallenge.consumed_at.is_(None),
            )
        ):
            row.consumed_at = now
