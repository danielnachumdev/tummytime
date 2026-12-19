from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Milestone
from ...schemas import MilestoneCreate, MilestoneKind, MilestoneOut, MilestoneUpdate
from .catalog import MilestoneCatalog
from .lookup import MilestoneLookup
from .media import MilestoneMediaService
from .presenter import MilestonePresenter

_ALBUM_LAYOUT_IDS = frozenset(
    {
        "empty",
        "hero",
        "heroBleed",
        "pairH",
        "pairV",
        "heroLeft2",
        "heroTop2",
        "row3",
        "grid2x2",
        "heroLeft3",
        "heroTop3",
        "heroPlus4",
        "twoThree",
        "grid2x3",
        "heroPlus5",
    }
)


class MilestoneService:
    def __init__(self, db: Session) -> None:
        self._lookup = MilestoneLookup(db)
        self._gateway = self._lookup.gateway
        self._media = MilestoneMediaService(db)

    def list_milestones(
        self, baby_id: int, *, kind: MilestoneKind | None = None
    ) -> list[MilestoneOut]:
        return [
            MilestonePresenter.milestone_out(row)
            for row in self._gateway.list_for_baby(baby_id, kind=kind)
        ]

    def create_milestone(
        self, *, baby_id: int, user_id: int, body: MilestoneCreate
    ) -> MilestoneOut:
        title = body.title.strip()
        cat, catalog_kind = MilestoneCatalog.resolve_row(body.catalog_key)
        if cat is not None:
            title = cat["title_en"]
        kind = MilestoneCatalog.resolve_kind(body.kind, body.catalog_key)
        self._assert_catalog_kind(body, catalog_kind)
        created = self._gateway.add(
            Milestone(
                baby_id=baby_id,
                kind=kind,
                catalog_key=body.catalog_key,
                title=title,
                achieved_at=body.achieved_at,
                notes=body.notes,
                created_by_user_id=user_id,
            )
        )
        self._gateway.commit()
        return MilestonePresenter.milestone_out(self._lookup.require(baby_id, created.id))

    def update_milestone(
        self, *, baby_id: int, milestone_id: int, body: MilestoneUpdate
    ) -> MilestoneOut:
        milestone = self._lookup.require(baby_id, milestone_id)
        data = body.model_dump(exclude_unset=True)
        if "title" in data:
            milestone.title = self._title(data["title"])
        if "achieved_at" in data:
            milestone.achieved_at = data["achieved_at"]
        if "notes" in data:
            milestone.notes = data["notes"]
        if "album_layout" in data:
            milestone.album_layout = self._album_layout(data["album_layout"])
        self._gateway.commit()
        return MilestonePresenter.milestone_out(self._lookup.require(baby_id, milestone_id))

    def delete_milestone(self, *, baby_id: int, milestone_id: int) -> None:
        milestone = self._lookup.require(baby_id, milestone_id)
        self._media.unlink_all(milestone)
        self._gateway.delete(milestone)
        self._gateway.commit()

    @staticmethod
    def _assert_catalog_kind(body: MilestoneCreate, catalog_kind: MilestoneKind | None) -> None:
        if (
            body.kind is not None
            and body.catalog_key
            and catalog_kind is not None
            and body.kind != catalog_kind
        ):
            raise HTTPException(
                status_code=400,
                detail=f"catalog_key {body.catalog_key!r} belongs to kind {catalog_kind!r}",
            )

    @staticmethod
    def _title(raw: str | None) -> str:
        title = (raw or "").strip()
        if not title:
            raise HTTPException(status_code=400, detail="Title is required")
        return title

    @staticmethod
    def _album_layout(raw: object) -> str | None:
        layout = str(raw).strip() or None if raw is not None else None
        if layout is not None and layout not in _ALBUM_LAYOUT_IDS:
            raise HTTPException(status_code=400, detail="Unknown album layout")
        return layout
