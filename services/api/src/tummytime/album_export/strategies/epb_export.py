"""Classic Plus desktop ``.epb`` album export strategy."""

import os
import re
import tempfile
from pathlib import Path

from sqlalchemy.orm import joinedload

from tummytime.album_export.album_export import (
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
)
from tummytime.lupa.export import AlbumExportInput, AlbumExportMilestone, build_album_epb
from tummytime.models import Milestone

TYPE_ID = "epb"


class EpbExportStrategy(AlbumExportStrategy):
    """Build a Lupa Classic Plus backup-shaped ``.epb`` for File → Open."""

    @property
    def type_id(self) -> str:
        return TYPE_ID

    def catalog_entry(self) -> dict:
        return {
            "type_id": TYPE_ID,
            "label": "Lupa desktop (.epb)",
            "kind": "file",
            "requires_lupa_oauth": False,
        }

    def export(self, request: AlbumExportRequest) -> FileAlbumExport:
        album = self._load_album(request)
        fd, tmp_name = tempfile.mkstemp(prefix="tummytime-album-", suffix=".epb")
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            build_album_epb(album, tmp_path)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        return FileAlbumExport(
            path=tmp_path,
            filename=f"{self._safe_filename(request.baby_name)}-album.epb",
        )

    def _load_album(self, request: AlbumExportRequest) -> AlbumExportInput:
        rows = (
            request.db.query(Milestone)
            .options(joinedload(Milestone.media))
            .filter(
                Milestone.baby_id == request.baby_id,
                Milestone.achieved_at.is_not(None),
            )
            .order_by(Milestone.achieved_at.asc(), Milestone.id.asc())
            .all()
        )
        milestones = [self._milestone(m, request.media_root) for m in rows]
        avatar_path = self._avatar_path(request)
        return AlbumExportInput(
            baby_name=request.baby_name,
            milestones=milestones,
            avatar_path=avatar_path,
        )

    def _milestone(self, milestone: Milestone, media_root: Path) -> AlbumExportMilestone:
        photos: list[Path] = []
        for media in sorted(milestone.media, key=lambda row: (row.sort_index, row.id)):
            if not media.include_in_album:
                continue
            if not media.content_type.startswith("image/"):
                continue
            path = media_root / media.storage_key
            if path.is_file():
                photos.append(path)
        return AlbumExportMilestone(
            title=milestone.title,
            achieved_at=milestone.achieved_at,
            photo_paths=photos,
            photo_bytes=[],
        )

    def _avatar_path(self, request: AlbumExportRequest) -> Path | None:
        if not request.avatar_storage_key:
            return None
        candidate = request.media_root / request.avatar_storage_key
        return candidate if candidate.is_file() else None

    @staticmethod
    def _safe_filename(name: str) -> str:
        cleaned = re.sub(r"[^\w\-]+", "-", name.strip(), flags=re.UNICODE).strip("-")
        return (cleaned or "album")[:60]
