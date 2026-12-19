from sqlalchemy import select
from sqlalchemy.orm import joinedload

from ..db.models import AlbumShareLink, Baby, Milestone, MilestoneMedia
from .base import BaseGateway


class AlbumShareGateway(BaseGateway[AlbumShareLink]):
    model = AlbumShareLink

    def get_by_token_hash(self, token_hash: str) -> AlbumShareLink | None:
        return self._db.scalar(
            select(AlbumShareLink).where(AlbumShareLink.token_hash == token_hash)
        )

    def list_for_baby(self, baby_id: int, family_id: int) -> list[AlbumShareLink]:
        stmt = (
            select(AlbumShareLink)
            .where(
                AlbumShareLink.baby_id == baby_id,
                AlbumShareLink.family_id == family_id,
            )
            .order_by(AlbumShareLink.created_at.desc(), AlbumShareLink.id.desc())
        )
        return list(self._db.scalars(stmt).all())

    def get_baby(self, baby_id: int) -> Baby | None:
        return self._db.get(Baby, baby_id)

    def list_milestones(self, baby_id: int) -> list[Milestone]:
        return list(
            self._db.scalars(
                select(Milestone)
                .options(joinedload(Milestone.media))
                .where(Milestone.baby_id == baby_id)
                .order_by(Milestone.id.asc())
            )
            .unique()
            .all()
        )

    def get_media_for_baby(self, baby_id: int, media_id: int) -> MilestoneMedia | None:
        return self._db.scalar(
            select(MilestoneMedia)
            .join(Milestone, MilestoneMedia.milestone_id == Milestone.id)
            .where(Milestone.baby_id == baby_id, MilestoneMedia.id == media_id)
        )
