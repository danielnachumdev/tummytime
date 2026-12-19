from sqlalchemy import select

from ..db.models import Baby
from .base import BaseGateway


class BabyGateway(BaseGateway[Baby]):
    model = Baby

    def list_for_family(self, family_id: int) -> list[Baby]:
        return list(
            self._db.scalars(
                select(Baby)
                .where(Baby.family_id == family_id)
                .order_by(Baby.active.desc(), Baby.birth_date.desc())
            ).all()
        )
