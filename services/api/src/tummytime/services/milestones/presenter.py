from datetime import UTC, datetime

from ...db.models import Milestone, MilestoneMedia, Tip
from ...i18n.locale import UserLocale
from ...schemas import MilestoneKind, MilestoneMediaOut, MilestoneOut, TipOut


class MilestonePresenter:
    @staticmethod
    def media_out(baby_id: int, media: MilestoneMedia) -> MilestoneMediaOut:
        base = f"/api/v1/babies/{baby_id}/milestones/{media.milestone_id}/media/{media.id}"
        is_image = media.content_type.startswith("image/")
        return MilestoneMediaOut(
            id=media.id,
            milestone_id=media.milestone_id,
            content_type=media.content_type,
            original_filename=media.original_filename,
            content_url=f"{base}/content",
            thumb_url=f"{base}/thumb" if is_image else None,
            taken_at=media.taken_at,
            width=media.width,
            height=media.height,
            sort_index=media.sort_index,
            include_in_album=media.include_in_album,
            created_at=media.created_at,
        )

    @classmethod
    def milestone_out(cls, milestone: Milestone) -> MilestoneOut:
        media_rows = sorted(milestone.media, key=lambda row: (row.sort_index, row.id))
        kind: MilestoneKind = "memory" if milestone.kind == "memory" else "developmental"
        return MilestoneOut(
            id=milestone.id,
            baby_id=milestone.baby_id,
            kind=kind,
            catalog_key=milestone.catalog_key,
            title=milestone.title,
            achieved_at=milestone.achieved_at,
            notes=milestone.notes,
            album_layout=milestone.album_layout,
            media=[cls.media_out(milestone.baby_id, row) for row in media_rows],
        )

    @staticmethod
    def tip_out(tip: Tip, *, locale: str) -> TipOut:
        return TipOut(
            id=tip.id,
            key=tip.key,
            days_from=tip.days_from,
            days_to=tip.days_to,
            title=UserLocale.pick(locale, en=tip.title_en, he=tip.title_he),
            body=UserLocale.pick(locale, en=tip.body_en, he=tip.body_he),
        )

    @staticmethod
    def taken_at_sort_key(value: datetime | None) -> tuple[bool, datetime]:
        if value is None:
            return (True, datetime.min.replace(tzinfo=UTC))
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return (False, value)
