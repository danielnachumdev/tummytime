from sqlalchemy import select

from ..db.models import PumpSession, User
from .base import BaseGateway


class PumpGateway(BaseGateway[PumpSession]):
    model = PumpSession

    def get_user(self, user_id: int) -> User | None:
        return self._db.get(User, user_id)

    def list_for_family(self, family_id: int, *, limit: int = 200) -> list[PumpSession]:
        stmt = (
            select(PumpSession)
            .where(PumpSession.family_id == family_id)
            .order_by(PumpSession.recorded_at.desc(), PumpSession.id.desc())
            .limit(limit)
        )
        return list(self._db.scalars(stmt))

    def family_has_sessions(self, family_id: int) -> bool:
        stmt = select(PumpSession.id).where(PumpSession.family_id == family_id).limit(1)
        return self._db.scalar(stmt) is not None
