from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ...auth.deps import AuthContext
from ...schemas import FamilyMigrationImportOut
from .importer import FamilyMigrationImporter
from .migration_error import FamilyMigrationError
from .template import FamilyMigrationTemplate


class FamilyMigrationService:
    """Session-only migration template download and spreadsheet import."""

    def __init__(self, db: Session) -> None:
        self._db = db

    def download_template(self, _ctx: AuthContext) -> FileResponse:
        outcome = FamilyMigrationTemplate().build()
        return FileResponse(
            outcome.path,
            media_type=outcome.media_type,
            filename=outcome.filename,
            background=BackgroundTask(outcome.path.unlink, missing_ok=True),
        )

    async def import_template(self, ctx: AuthContext, file: UploadFile) -> FamilyMigrationImportOut:
        payload = await file.read()
        try:
            result = FamilyMigrationImporter(self._db).import_bytes(
                payload, family_id=ctx.family_id, importer_id=ctx.user.id
            )
        except FamilyMigrationError as exc:
            self._db.rollback()
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return FamilyMigrationImportOut(
            status="ok",
            babies_created=result.babies_created,
            care_events_created=result.care_events_created,
            measurements_created=result.measurements_created,
            milestones_created=result.milestones_created,
            pump_sessions_created=result.pump_sessions_created,
        )
