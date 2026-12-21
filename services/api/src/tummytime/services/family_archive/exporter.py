import os
import tempfile
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy.orm import Session

from ...config import get_settings
from ...db.models import Family
from ...gateways.auth import AuthGateway
from ...gateways.family_archive import FamilyArchiveGateway
from .archive_error import FamilyArchiveError
from .archive_manifest import FamilyArchiveManifest
from .archive_zip import FamilyArchiveZip
from .media_paths import FamilyArchiveMedia
from .snapshot import FamilyArchiveSnapshot


@dataclass(frozen=True)
class FamilyArchiveExportResult:
    path: Path
    filename: str
    media_type: str = "application/zip"


class FamilyArchiveExporter:
    """Build a zip of one family's records and media."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._auth = AuthGateway(db)
        self._gateway = FamilyArchiveGateway(db)
        self._media = FamilyArchiveMedia()
        self._zip = FamilyArchiveZip()

    def export(self, family_id: int) -> FamilyArchiveExportResult:
        family = self._auth.get_family(family_id)
        if family is None:
            raise FamilyArchiveError("Family not found")
        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        filename = f"tummytime-family-{stamp}.zip"
        fd, tmp_name = tempfile.mkstemp(prefix="tummytime-family-", suffix=".zip")
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            self._write(tmp_path, family)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        return FamilyArchiveExportResult(path=tmp_path, filename=filename)

    def _write(self, zip_path: Path, family: Family) -> None:
        payload, files = FamilyArchiveSnapshot(self._gateway, self._media).build(family)
        manifest = FamilyArchiveManifest.build(
            app_version=get_settings().running_version,
            family_name=family.name,
        )
        self._zip.write(zip_path, manifest=manifest, data=payload, media_files=files)
