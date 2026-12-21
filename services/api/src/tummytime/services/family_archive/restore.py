from pathlib import Path

from sqlalchemy.orm import Session

from ...db.models import Family
from ...gateways.family_archive import FamilyArchiveGateway
from .id_map import ArchiveIdMap
from .media_paths import FamilyArchiveMedia
from .payload import FamilyArchivePayload
from .restore_babies import FamilyArchiveBabyRestore
from .restore_care import FamilyArchiveCareRestore
from .restore_family import FamilyArchiveFamilyRestore
from .restore_media import FamilyArchiveMediaRestore
from .restore_milestones import FamilyArchiveMilestoneRestore
from .user_remap import ArchiveUserRemap


class FamilyArchiveRestore:
    """Insert archive rows into the signed-in family, remapping ids as needed."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = FamilyArchiveGateway(db)
        self._babies = FamilyArchiveBabyRestore(db)
        self._care = FamilyArchiveCareRestore(db)
        self._milestones = FamilyArchiveMilestoneRestore(db)
        self._family_rows = FamilyArchiveFamilyRestore(db)

    def apply(
        self,
        *,
        family: Family,
        importer_id: int,
        payload: FamilyArchivePayload,
        extracted: Path,
    ) -> None:
        ids = ArchiveIdMap(self._gateway)
        users = ArchiveUserRemap(
            self._gateway,
            family_id=family.id,
            importer_id=importer_id,
            members=payload.data.get("members") or [],
        )
        media = FamilyArchiveMediaRestore(FamilyArchiveMedia(), extracted, family.id)
        family.name = payload.family_name
        self._babies.insert(payload, ids, media, family.id)
        self._care.insert(payload, ids, users)
        self._milestones.insert(payload, ids, users, media)
        self._family_rows.insert(payload, ids, users, media, family.id)
        self._db.flush()
