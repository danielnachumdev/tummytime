from pathlib import Path

from ...config import get_settings
from ...utils.media_thumbs import thumb_storage_key_for
from .archive_error import FamilyArchiveError
from .archive_format import MEDIA_PREFIX


class FamilyArchiveMedia:
    """Collect live media files and resolve archive media paths."""

    def __init__(self, media_root: Path | None = None) -> None:
        self._root = media_root or Path(get_settings().media_local_root).resolve()

    def live_file(self, storage_key: str) -> Path | None:
        path = (self._root / storage_key).resolve()
        if self._root not in path.parents:
            return None
        return path if path.is_file() else None

    def collect_baby_avatar(
        self, baby_id: int, storage_key: str | None
    ) -> tuple[str | None, Path | None]:
        if not storage_key:
            return None, None
        path = self.live_file(storage_key)
        if path is None:
            return None, None
        return f"{MEDIA_PREFIX}avatars/{baby_id}", path

    def collect_milestone(
        self, media_id: int, storage_key: str, thumb_key: str | None
    ) -> tuple[str | None, Path | None, str | None, Path | None]:
        original = self.live_file(storage_key)
        media_path = f"{MEDIA_PREFIX}milestones/{media_id}" if original else None
        thumb_file = self._thumb_file(storage_key, thumb_key)
        thumb_path = f"{MEDIA_PREFIX}milestones/{media_id}.thumb.jpg" if thumb_file else None
        return media_path, original, thumb_path, thumb_file

    def collect_track(
        self, track_id: int, storage_key: str | None
    ) -> tuple[str | None, Path | None]:
        if not storage_key:
            return None, None
        path = self.live_file(storage_key)
        if path is None:
            return None, None
        return f"{MEDIA_PREFIX}tracks/{track_id}", path

    def archive_file(self, extracted: Path, relative: str | None) -> Path | None:
        if not relative:
            return None
        name = relative.replace("\\", "/")
        if not name.startswith(MEDIA_PREFIX) or ".." in name.split("/"):
            raise FamilyArchiveError("Family archive media path is not allowed")
        path = (extracted / name).resolve()
        root = extracted.resolve()
        if root not in path.parents and path != root:
            raise FamilyArchiveError("Family archive media path is not allowed")
        if not path.is_file():
            raise FamilyArchiveError(f"Family archive is missing media file {name}")
        return path

    def dest_key(self, family_id: int, kind: str, token: str) -> str:
        return f"{family_id}/{kind}/{token}"

    def write_bytes(self, storage_key: str, data: bytes) -> Path:
        path = (self._root / storage_key).resolve()
        if self._root not in path.parents:
            raise FamilyArchiveError("Could not store restored media")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def _thumb_file(self, storage_key: str, thumb_key: str | None) -> Path | None:
        key = thumb_key or thumb_storage_key_for(storage_key)
        return self.live_file(key)
