from sqlalchemy import select
from sqlalchemy.orm import joinedload

from ..db.models import Baby, Milestone, MilestoneMedia, ShareLink
from .base import BaseGateway


class ShareLinkGateway(BaseGateway[ShareLink]):
    model = ShareLink

    def get_by_token_hash(self, token_hash: str) -> ShareLink | None:
        return self._db.scalar(select(ShareLink).where(ShareLink.token_hash == token_hash))

    def list_for_scope(
        self,
        *,
        baby_id: int,
        family_id: int,
        kind: str,
        resource_key: str | None,
    ) -> list[ShareLink]:
        stmt = (
            select(ShareLink)
            .where(
                ShareLink.baby_id == baby_id,
                ShareLink.family_id == family_id,
                ShareLink.kind == kind,
                ShareLink.resource_key == resource_key
                if resource_key is not None
                else ShareLink.resource_key.is_(None),
            )
            .order_by(ShareLink.created_at.desc(), ShareLink.id.desc())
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

    def get_milestone_media(
        self, baby_id: int, milestone_id: int, media_id: int
    ) -> MilestoneMedia | None:
        return self._db.scalar(
            select(MilestoneMedia)
            .join(Milestone, MilestoneMedia.milestone_id == Milestone.id)
            .where(
                Milestone.baby_id == baby_id,
                Milestone.id == milestone_id,
                MilestoneMedia.id == media_id,
            )
        )
