from sqlalchemy import select

from ..db.models import Measurement
from .base import BaseGateway


class GrowthGateway(BaseGateway[Measurement]):
    model = Measurement

    def list_for_baby(self, baby_id: int) -> list[Measurement]:
        return list(
            self._db.scalars(
                select(Measurement)
                .where(Measurement.baby_id == baby_id)
                .order_by(Measurement.recorded_at.desc())
            ).all()
        )
