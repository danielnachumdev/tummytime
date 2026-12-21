import logging
import shutil
from pathlib import Path

from sqlalchemy.orm import Session

from ...config import get_settings
from ...db.models import Family
from ...gateways.family_purge import FamilyPurgeGateway
from .account_access import AccountAccess

logger = logging.getLogger(__name__)


class FamilyPurge:
    """Delete a family with all of its data and media."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = FamilyPurgeGateway(db)
        self._access = AccountAccess(db)

    def purge(
        self,
        family: Family,
        *,
        disable_members: bool = True,
        preserve_user_ids: set[int] | None = None,
    ) -> list[int]:
        """Delete a family with all of its data and media; return former member ids."""
        family_id = family.id
        baby_ids = self._gateway.baby_ids_for_family(family_id)
        milestone_ids = self._gateway.milestone_ids_for_babies(baby_ids)
        storage_keys = self._storage_keys(family_id, milestone_ids)
        member_ids = self._gateway.member_ids(family_id)
        self._gateway.delete_family_rows(family_id, baby_ids, milestone_ids, member_ids)
        if disable_members:
            self._disable_members(member_ids, preserve_user_ids or set())
        self._gateway.commit()
        self._remove_media(family_id, storage_keys)
        return member_ids

    def _storage_keys(self, family_id: int, milestone_ids: list[int]) -> list[str]:
        return (
            self._gateway.media_storage_keys(milestone_ids)
            + self._gateway.avatar_storage_keys(family_id)
            + self._gateway.track_storage_keys(family_id)
        )

    def _disable_members(self, member_ids: list[int], preserve_user_ids: set[int]) -> None:
        for user in self._gateway.users_by_ids(member_ids):
            if user.id in preserve_user_ids:
                continue
            self._access.disable_user(user)

    @staticmethod
    def _remove_media(family_id: int, storage_keys: list[str]) -> None:
        root = Path(get_settings().media_local_root).resolve()
        for key in storage_keys:
            path = (root / key).resolve()
            if root not in path.parents:
                continue
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.warning("Could not delete media file for family %s", family_id)
        family_dir = (root / str(family_id)).resolve()
        if family_dir.parent == root and family_dir.is_dir():
            shutil.rmtree(family_dir, ignore_errors=True)
