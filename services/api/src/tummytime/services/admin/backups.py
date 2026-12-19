from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ...schemas import AdminBackupImportOut
from .backup import BackupError, BackupExporter, BackupImporter


class AdminBackupService:
    def __init__(self, db: Session) -> None:
        self._db = db

    def export_backup(self) -> FileResponse:
        self._db.close()
        try:
            outcome = BackupExporter().export()
        except BackupError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return FileResponse(
            outcome.path,
            media_type=outcome.media_type,
            filename=outcome.filename,
            background=BackgroundTask(outcome.path.unlink, missing_ok=True),
        )

    async def import_backup(self, file: UploadFile) -> AdminBackupImportOut:
        payload = await file.read()
        self._db.close()
        try:
            result = BackupImporter().import_bytes(payload)
        except BackupError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return AdminBackupImportOut(
            status="ok",
            format_version=result.manifest.format_version,
            created_at=result.manifest.created_at,
            app_version=result.manifest.app_version,
        )
