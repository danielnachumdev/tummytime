from fastapi import HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ...db.models import Baby
from ...gateways.milestones import MilestoneGateway
from ...schemas import AlbumPhotoSummaryOut
from ..album_export.album_export import (
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
    OnlineAlbumExport,
)
from ..album_export.catalog import AlbumExportCatalog
from .lookup import MilestoneLookup


class MilestoneAlbumService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = MilestoneGateway(db)

    def list_album_export_options(self) -> list[dict]:
        return AlbumExportCatalog.default().catalog()

    def export_album_epb(self, *, baby: Baby, user_id: int) -> FileResponse:
        outcome = self._run_export("epb", baby=baby, user_id=user_id)
        if not isinstance(outcome, FileAlbumExport):
            raise HTTPException(status_code=500, detail="Unexpected export outcome")
        return FileResponse(
            outcome.path,
            media_type=outcome.media_type,
            filename=outcome.filename,
            background=BackgroundTask(outcome.path.unlink, missing_ok=True),
        )

    def export_album_lupa_mcp(self, *, baby: Baby, user_id: int) -> dict:
        outcome = self._run_export("lupa_mcp", baby=baby, user_id=user_id)
        if not isinstance(outcome, OnlineAlbumExport):
            raise HTTPException(status_code=500, detail="Unexpected export outcome")
        return outcome.payload

    def album_photo_summary(self, baby_id: int) -> AlbumPhotoSummaryOut:
        rows = self._gateway.list_achieved_with_media(baby_id)
        images = 0
        for milestone in rows:
            for media in milestone.media:
                if media.include_in_album and media.content_type.startswith("image/"):
                    images += 1
        return AlbumPhotoSummaryOut(milestone_count=len(rows), image_count=images)

    def _run_export(self, strategy_id: str, *, baby: Baby, user_id: int):
        strategy = AlbumExportCatalog.default().get(strategy_id)
        if not isinstance(strategy, AlbumExportStrategy):
            raise HTTPException(status_code=400, detail="This option is not a runnable export")
        return strategy.export(
            AlbumExportRequest(
                db=self._db,
                user_id=user_id,
                baby_id=baby.id,
                baby_name=baby.name,
                media_root=MilestoneLookup.media_root(),
                avatar_storage_key=baby.avatar_storage_key,
            )
        )
