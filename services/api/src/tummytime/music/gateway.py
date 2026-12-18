from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import Track


class MusicGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def list_for_family(self, family_id: int) -> list[Track]:
        return list(
            self._db.scalars(
                select(Track)
                .where(Track.family_id == family_id)
                .order_by(Track.created_at.desc())
            ).all()
        )

    def get(self, track_id: int) -> Track | None:
        return self._db.get(Track, track_id)

    def add(self, track: Track) -> Track:
        self._db.add(track)
        self._db.commit()
        self._db.refresh(track)
        return track

    def delete(self, track: Track) -> None:
        self._db.delete(track)
        self._db.commit()
