from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from tummytime.models import Milestone, MilestoneMedia, Tip


class MilestoneGateway:
    def __init__(self, db: Session) -> None:
        self._db = db

    def list_for_baby(self, baby_id: int, *, kind: str | None = None) -> list[Milestone]:
        stmt = (
            select(Milestone)
            .options(joinedload(Milestone.media))
            .where(Milestone.baby_id == baby_id)
        )
        if kind is not None:
            stmt = stmt.where(Milestone.kind == kind)
        stmt = stmt.order_by(Milestone.achieved_at.is_(None), Milestone.achieved_at.desc())
        return list(self._db.scalars(stmt).unique().all())

    def get_with_media(self, baby_id: int, milestone_id: int) -> Milestone | None:
        return self._db.scalars(
            select(Milestone)
            .options(joinedload(Milestone.media))
            .where(Milestone.id == milestone_id, Milestone.baby_id == baby_id)
        ).unique().one_or_none()

    def list_media(self, milestone_id: int) -> list[MilestoneMedia]:
        return list(
            self._db.scalars(
                select(MilestoneMedia).where(MilestoneMedia.milestone_id == milestone_id)
            ).all()
        )

    def add_milestone(self, milestone: Milestone) -> Milestone:
        self._db.add(milestone)
        self._db.commit()
        self._db.refresh(milestone)
        return milestone

    def add_media(self, media: MilestoneMedia) -> MilestoneMedia:
        self._db.add(media)
        self._db.flush()
        return media

    def delete_milestone(self, milestone: Milestone) -> None:
        self._db.delete(milestone)
        self._db.commit()

    def delete_media(self, media: MilestoneMedia) -> None:
        self._db.delete(media)
        self._db.commit()

    def commit(self) -> None:
        self._db.commit()

    def commit_refresh(self, obj: object) -> None:
        self._db.commit()
        self._db.refresh(obj)

    def list_tips(self) -> list[Tip]:
        return list(self._db.scalars(select(Tip).order_by(Tip.days_from)).all())

    def tip_for_age(self, age_days: int) -> Tip | None:
        return self._db.scalars(
            select(Tip)
            .where(Tip.days_from <= age_days, Tip.days_to >= age_days)
            .order_by(Tip.days_from.desc())
        ).first()

    def list_achieved_with_media(self, baby_id: int) -> list[Milestone]:
        return list(
            self._db.scalars(
                select(Milestone)
                .options(joinedload(Milestone.media))
                .where(Milestone.baby_id == baby_id, Milestone.achieved_at.is_not(None))
            )
            .unique()
            .all()
        )
