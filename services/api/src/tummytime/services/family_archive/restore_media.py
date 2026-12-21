import uuid
from pathlib import Path

from ...utils.media_thumbs import thumb_storage_key_for
from .archive_codec import ArchiveCodec
from .archive_error import FamilyArchiveError
from .media_paths import FamilyArchiveMedia


class FamilyArchiveMediaRestore:
    """Copy archive media into destination-family storage keys."""

    def __init__(self, media: FamilyArchiveMedia, extracted: Path, family_id: int) -> None:
        self._media = media
        self._extracted = extracted
        self._family_id = family_id

    def avatar(self, row: dict) -> tuple[str | None, str | None]:
        source = self._archive(row.get("avatar_path"), "avatar_path")
        if source is None:
            return None, None
        key = self._media.dest_key(self._family_id, "avatars", uuid.uuid4().hex)
        self._media.write_bytes(key, source.read_bytes())
        content_type = ArchiveCodec.load_optional_str(
            row.get("avatar_content_type"), field="avatar_content_type"
        )
        return key, content_type

    def milestone(self, row: dict) -> tuple[str, str | None]:
        source = self._archive(row.get("media_path"), "media_path")
        if source is None:
            raise FamilyArchiveError("Milestone media is missing its file")
        key = self._media.dest_key(self._family_id, "milestones", uuid.uuid4().hex)
        self._media.write_bytes(key, source.read_bytes())
        thumb_path = ArchiveCodec.load_optional_str(row.get("thumb_path"), field="thumb_path")
        return key, self._write_thumb(key, thumb_path)

    def track(self, row: dict) -> str | None:
        source = self._archive(row.get("media_path"), "media_path")
        if source is None:
            return None
        key = self._media.dest_key(self._family_id, "tracks", uuid.uuid4().hex)
        self._media.write_bytes(key, source.read_bytes())
        return key

    def _archive(self, value: object, field: str) -> Path | None:
        relative = ArchiveCodec.load_optional_str(value, field=field)
        return self._media.archive_file(self._extracted, relative)

    def _write_thumb(self, storage_key: str, thumb_path: str | None) -> str | None:
        source = self._media.archive_file(self._extracted, thumb_path)
        if source is None:
            return None
        thumb_key = thumb_storage_key_for(storage_key)
        self._media.write_bytes(thumb_key, source.read_bytes())
        return thumb_key
