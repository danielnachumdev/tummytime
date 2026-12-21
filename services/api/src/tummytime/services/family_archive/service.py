from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ...auth.deps import AuthContext
from ...gateways.family_archive import FamilyArchiveGateway
from ...schemas import FamilyArchiveImportOut, FamilyArchiveStatusOut
from .archive_error import FamilyArchiveError
from .exporter import FamilyArchiveExporter
from .importer import FamilyArchiveConflict, FamilyArchiveImporter


class FamilyArchiveService:
    """Session-only family zip export and import."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = FamilyArchiveGateway(db)

    def status(self, ctx: AuthContext) -> FamilyArchiveStatusOut:
        return FamilyArchiveStatusOut(has_records=self._gateway.has_records(ctx.family_id))

    def export_archive(self, ctx: AuthContext) -> FileResponse:
        try:
            outcome = FamilyArchiveExporter(self._db).export(ctx.family_id)
        except FamilyArchiveError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return FileResponse(
            outcome.path,
            media_type=outcome.media_type,
            filename=outcome.filename,
            background=BackgroundTask(outcome.path.unlink, missing_ok=True),
        )

    async def import_archive(
        self,
        ctx: AuthContext,
        file: UploadFile,
        *,
        confirm_replace: bool,
    ) -> FamilyArchiveImportOut:
        payload = await file.read()
        try:
            result = FamilyArchiveImporter(self._db).import_bytes(
                payload,
                family_id=ctx.family_id,
                importer_id=ctx.user.id,
                confirm_replace=confirm_replace,
            )
        except FamilyArchiveConflict as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except FamilyArchiveError as exc:
            self._db.rollback()
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return FamilyArchiveImportOut(
            status="ok",
            format_version=result.manifest.format_version,
            created_at=result.manifest.created_at,
            app_version=result.manifest.app_version,
            family_name=result.manifest.family_name,
            replaced=result.replaced,
        )
