import logging
from pathlib import Path

from sqlalchemy.orm import Session

from ...config import get_settings
from ...gateways.family_purge import FamilyPurgeGateway

logger = logging.getLogger(__name__)


class FamilyContentWipe:
    """Clear one family's babies, records, and media while keeping memberships."""

    def __init__(self, db: Session) -> None:
        self._gateway = FamilyPurgeGateway(db)

    def collect_keys(self, family_id: int) -> list[str]:
        baby_ids = self._gateway.baby_ids_for_family(family_id)
        milestone_ids = self._gateway.milestone_ids_for_babies(baby_ids)
        return (
            self._gateway.media_storage_keys(milestone_ids)
            + self._gateway.avatar_storage_keys(family_id)
            + self._gateway.track_storage_keys(family_id)
        )

    def clear_rows(self, family_id: int) -> None:
        self._gateway.clear_family_content(family_id)

    def remove_media(self, family_id: int, storage_keys: list[str]) -> None:
        root = Path(get_settings().media_local_root).resolve()
        for key in storage_keys:
            self._unlink(root, key, family_id)

    @staticmethod
    def _unlink(root: Path, key: str, family_id: int) -> None:
        path = (root / key).resolve()
        if root not in path.parents:
            return
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Could not delete media file for family %s", family_id)
