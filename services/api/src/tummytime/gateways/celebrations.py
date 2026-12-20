from datetime import date

from sqlalchemy import select

from ..db.models import BabyCelebration
from .base import BaseGateway


class CelebrationGateway(BaseGateway[BabyCelebration]):
    model = BabyCelebration

    def get_for_baby(self, baby_id: int, key: str) -> BabyCelebration | None:
        return self._db.scalar(
            select(BabyCelebration).where(
                BabyCelebration.baby_id == baby_id,
                BabyCelebration.key == key,
            )
        )

    def list_pending_push(self) -> list[BabyCelebration]:
        return list(
            self._db.scalars(
                select(BabyCelebration).where(
                    BabyCelebration.notified_at.is_not(None),
                    BabyCelebration.pushed_at.is_(None),
                )
            ).all()
        )

    def banner_rows(self, baby_id: int, *, since: date) -> list[BabyCelebration]:
        return list(
            self._db.scalars(
                select(BabyCelebration)
                .where(
                    BabyCelebration.baby_id == baby_id,
                    BabyCelebration.notified_at.is_not(None),
                    BabyCelebration.reached_on >= since,
                )
                .order_by(BabyCelebration.reached_on.desc(), BabyCelebration.id.desc())
            ).all()
        )
