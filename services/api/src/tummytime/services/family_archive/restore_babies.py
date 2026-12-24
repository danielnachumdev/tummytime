from sqlalchemy.orm import Session

from ...db.models import Baby
from .archive_codec import ArchiveCodec
from .id_map import ArchiveIdMap
from .payload import FamilyArchivePayload
from .restore_media import FamilyArchiveMediaRestore


class FamilyArchiveBabyRestore:
    """Insert archived babies and their avatars."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def insert(
        self,
        payload: FamilyArchivePayload,
        ids: ArchiveIdMap,
        media: FamilyArchiveMediaRestore,
        family_id: int,
    ) -> None:
        for row in payload.rows("babies"):
            self._db.add(self._baby(row, ids, media, family_id))
        self._db.flush()

    def _baby(
        self,
        row: dict,
        ids: ArchiveIdMap,
        media: FamilyArchiveMediaRestore,
        family_id: int,
    ) -> Baby:
        archive_id = ArchiveCodec.load_int(row.get("id"), field="babies.id")
        avatar_key, avatar_type = media.avatar(row)
        return Baby(
            id=ids.assign("babies", Baby, archive_id),
            family_id=family_id,
            name=ArchiveCodec.load_str(row.get("name"), field="babies.name"),
            name_en=ArchiveCodec.load_optional_str(row.get("name_en"), field="babies.name_en"),
            name_he=ArchiveCodec.load_optional_str(row.get("name_he"), field="babies.name_he"),
            birth_date=ArchiveCodec.load_date(row.get("birth_date"), field="babies.birth_date"),
            sex=ArchiveCodec.load_optional_str(row.get("sex"), field="babies.sex"),
            birth_weight_kg=ArchiveCodec.load_optional_float(
                row.get("birth_weight_kg"), field="babies.birth_weight_kg"
            ),
            birth_height_cm=ArchiveCodec.load_optional_float(
                row.get("birth_height_cm"), field="babies.birth_height_cm"
            ),
            birth_head_cm=ArchiveCodec.load_optional_float(
                row.get("birth_head_cm"), field="babies.birth_head_cm"
            ),
            notes=ArchiveCodec.load_optional_str(row.get("notes"), field="babies.notes"),
            active=self._active(row),
            avatar_storage_key=avatar_key,
            avatar_content_type=avatar_type,
        )

    @staticmethod
    def _active(row: dict) -> bool:
        if "active" not in row:
            return True
        return ArchiveCodec.load_bool(row.get("active"), field="babies.active")
