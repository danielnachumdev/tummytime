"""Classic Plus desktop `.epb` album export strategy."""

import os
import re
import tempfile
from pathlib import Path

from ....db.models import Milestone, MilestoneMedia
from ....gateways.milestones import MilestoneGateway
from ....integrations.lupa.epb import (
    AlbumExportInput,
    AlbumExportMilestone,
    LupaEpbBuilder,
)
from ..album_export import (
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
)

TYPE_ID = "epb"


class EpbExportStrategy(AlbumExportStrategy):
    """Build a Lupa Classic Plus backup-shaped `.epb` for File → Open."""

    @property
    def type_id(self) -> str:
        return TYPE_ID

    def catalog_entry(self) -> dict:
        return {
            "type_id": TYPE_ID,
            "label": "Lupa desktop (.epb)",
            "kind": "file",
            "requires_lupa_oauth": False,
            "requires_pages": True,
        }

    def export(self, request: AlbumExportRequest) -> FileAlbumExport:
        album = self._load_album(request)
        tmp_path = self._temp_epb_path()
        try:
            LupaEpbBuilder().build(album, tmp_path)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        return FileAlbumExport(
            path=tmp_path,
            filename=f"{self._safe_filename(request.baby_name)}-album.epb",
        )

    def _load_album(self, request: AlbumExportRequest) -> AlbumExportInput:
        rows = MilestoneGateway(request.db).list_achieved_chronological(request.baby_id)
        milestones = [self._milestone(row, request.media_root) for row in rows]
        return AlbumExportInput(
            baby_name=request.baby_name,
            milestones=milestones,
            avatar_path=self._avatar_path(request),
        )

    def _milestone(self, milestone: Milestone, media_root: Path) -> AlbumExportMilestone:
        return AlbumExportMilestone(
            title=milestone.title,
            achieved_at=milestone.achieved_at,
            photo_paths=self._album_photos(milestone, media_root),
            photo_bytes=[],
        )

    def _album_photos(self, milestone: Milestone, media_root: Path) -> list[Path]:
        photos: list[Path] = []
        for media in sorted(milestone.media, key=lambda row: (row.sort_index, row.id)):
            path = self._album_photo_path(media, media_root)
            if path is not None:
                photos.append(path)
        return photos

    @staticmethod
    def _album_photo_path(media: MilestoneMedia, media_root: Path) -> Path | None:
        if not media.include_in_album or not media.content_type.startswith("image/"):
            return None
        path = media_root / media.storage_key
        return path if path.is_file() else None

    @staticmethod
    def _avatar_path(request: AlbumExportRequest) -> Path | None:
        if not request.avatar_storage_key:
            return None
        candidate = request.media_root / request.avatar_storage_key
        return candidate if candidate.is_file() else None

    @staticmethod
    def _temp_epb_path() -> Path:
        fd, tmp_name = tempfile.mkstemp(prefix="tummytime-album-", suffix=".epb")
        os.close(fd)
        return Path(tmp_name)

    @staticmethod
    def _safe_filename(name: str) -> str:
        cleaned = re.sub(r"[^\w\-]+", "-", name.strip(), flags=re.UNICODE).strip("-")
        return (cleaned or "album")[:60]
