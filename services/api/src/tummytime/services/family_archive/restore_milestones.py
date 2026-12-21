from sqlalchemy.orm import Session

from ...db.models import Milestone, MilestoneMedia
from .archive_codec import ArchiveCodec
from .id_map import ArchiveIdMap
from .payload import FamilyArchivePayload
from .restore_media import FamilyArchiveMediaRestore
from .user_remap import ArchiveUserRemap


class FamilyArchiveMilestoneRestore:
    """Insert archived milestones and album media rows."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def insert(
        self,
        payload: FamilyArchivePayload,
        ids: ArchiveIdMap,
        users: ArchiveUserRemap,
        media: FamilyArchiveMediaRestore,
    ) -> None:
        for row in payload.rows("milestones"):
            self._db.add(self._milestone(row, ids, users))
        self._db.flush()
        for row in payload.rows("milestone_media"):
            self._db.add(self._media_row(row, ids, users, media))

    def _milestone(self, row: dict, ids: ArchiveIdMap, users: ArchiveUserRemap) -> Milestone:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="milestones.id")
        creator = ArchiveCodec.load_int(row.get("created_by_user_id"), field="created_by_user_id")
        kind = row.get("kind", "developmental")
        return Milestone(
            id=ids.assign("milestones", Milestone, archive_id),
            baby_id=ids.lookup(
                "babies", ArchiveCodec.load_int(row.get("baby_id"), field="baby_id")
            ),
            kind=ArchiveCodec.load_str(kind, field="milestones.kind"),
            catalog_key=ArchiveCodec.load_optional_str(row.get("catalog_key"), field="catalog_key"),
            title=ArchiveCodec.load_str(row.get("title"), field="milestones.title"),
            achieved_at=ArchiveCodec.load_optional_date(
                row.get("achieved_at"), field="achieved_at"
            ),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="milestones.notes"),
            album_layout=ArchiveCodec.load_optional_str(
                row.get("album_layout"), field="album_layout"
            ),
            created_by_user_id=users.resolve(creator),
        )

    def _media_row(
        self,
        row: dict,
        ids: ArchiveIdMap,
        users: ArchiveUserRemap,
        media: FamilyArchiveMediaRestore,
    ) -> MilestoneMedia:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="milestone_media.id")
        creator = ArchiveCodec.load_int(row.get("created_by_user_id"), field="created_by_user_id")
        storage_key, thumb_key = media.milestone(row)
        return MilestoneMedia(
            id=ids.assign("milestone_media", MilestoneMedia, archive_id),
            milestone_id=ids.lookup(
                "milestones",
                ArchiveCodec.load_int(row.get("milestone_id"), field="milestone_id"),
            ),
            storage_key=storage_key,
            thumb_storage_key=thumb_key,
            content_type=ArchiveCodec.load_str(row.get("content_type"), field="content_type"),
            original_filename=ArchiveCodec.load_optional_str(
                row.get("original_filename"), field="original_filename"
            ),
            taken_at=ArchiveCodec.load_optional_dt(row.get("taken_at"), field="taken_at"),
            width=ArchiveCodec.load_optional_int(row.get("width"), field="width"),
            height=ArchiveCodec.load_optional_int(row.get("height"), field="height"),
            sort_index=self._sort_index(row),
            include_in_album=self._include_in_album(row),
            created_by_user_id=users.resolve(creator),
        )

    @staticmethod
    def _sort_index(row: dict) -> int:
        if "sort_index" not in row:
            return 0
        return ArchiveCodec.load_int(row.get("sort_index"), field="sort_index")

    @staticmethod
    def _include_in_album(row: dict) -> bool:
        if "include_in_album" not in row:
            return True
        return ArchiveCodec.load_bool(row.get("include_in_album"), field="include_in_album")
