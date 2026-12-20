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

    def list_all_active(self) -> list[Baby]:
        return list(
            self._db.scalars(select(Baby).where(Baby.active.is_(True)).order_by(Baby.id)).all()
        )

    def list_active(
        self, family_id: int, *, baby_id: int | None = None, order_by_id: bool = False
    ) -> list[Baby]:
        stmt = select(Baby).where(Baby.family_id == family_id, Baby.active.is_(True))
        if baby_id is not None:
            stmt = stmt.where(Baby.id == baby_id)
        if order_by_id:
            stmt = stmt.order_by(Baby.id)
        return list(self._db.scalars(stmt).all())
