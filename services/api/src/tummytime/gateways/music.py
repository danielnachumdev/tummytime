from sqlalchemy import select

from ..db.models import Track
from .base import BaseGateway


class MusicGateway(BaseGateway[Track]):
    model = Track

    def list_for_family(self, family_id: int) -> list[Track]:
        return list(
            self._db.scalars(
                select(Track)
                .where(Track.family_id == family_id)
                .order_by(Track.created_at.desc())
            ).all()
        )
