from sqlalchemy import select
from sqlalchemy.orm import Session

from tummytime.models import AlbumShareLink, Baby, Milestone, MilestoneMedia


class AlbumShareGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def get(self, share_id: int) -> AlbumShareLink | None:
        return self._db.get(AlbumShareLink, share_id)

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

    def add(self, link: AlbumShareLink) -> AlbumShareLink:
        self._db.add(link)
        self._db.flush()
        return link

    def get_baby(self, baby_id: int) -> Baby | None:
        return self._db.get(Baby, baby_id)

    def list_milestones(self, baby_id: int) -> list[Milestone]:
        from sqlalchemy.orm import joinedload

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

    def add_entity(self, obj: object) -> None:
        self._db.add(obj)

    def commit(self) -> None:
        self._db.commit()

    def refresh(self, obj: object) -> None:
        self._db.refresh(obj)

    def commit_refresh(self, obj: object) -> None:
        self._db.commit()
        self._db.refresh(obj)
