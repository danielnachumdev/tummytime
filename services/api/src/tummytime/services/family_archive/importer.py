import tempfile
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy.orm import Session

from ...db.models import Family
from ...gateways.auth import AuthGateway
from ...gateways.family_archive import FamilyArchiveGateway
from .archive_error import FamilyArchiveError
from .archive_manifest import FamilyArchiveManifest
from .archive_zip import FamilyArchiveZip
from .content_wipe import FamilyContentWipe
from .payload import FamilyArchivePayload
from .restore import FamilyArchiveRestore


class FamilyArchiveConflict(FamilyArchiveError):
    """Destination family already has records and replace was not confirmed."""


@dataclass(frozen=True)
class FamilyArchiveImportResult:
    manifest: FamilyArchiveManifest
    replaced: bool


class FamilyArchiveImporter:
    """Validate a family zip and restore it into the signed-in family."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._auth = AuthGateway(db)
        self._gateway = FamilyArchiveGateway(db)
        self._zip = FamilyArchiveZip()
        self._wipe = FamilyContentWipe(db)
        self._restore = FamilyArchiveRestore(db)

    def import_bytes(
        self,
        payload: bytes,
        *,
        family_id: int,
        importer_id: int,
        confirm_replace: bool,
    ) -> FamilyArchiveImportResult:
        if not payload:
            raise FamilyArchiveError("Uploaded family archive is empty")
        family = self._auth.get_family(family_id)
        if family is None:
            raise FamilyArchiveError("Family not found")
        with tempfile.TemporaryDirectory(prefix="tummytime-family-import-") as tmp:
            return self._import_extracted(
                Path(tmp),
                payload,
                family=family,
                importer_id=importer_id,
                confirm_replace=confirm_replace,
            )

    def _import_extracted(
        self,
        work: Path,
        payload: bytes,
        *,
        family: Family,
        importer_id: int,
        confirm_replace: bool,
    ) -> FamilyArchiveImportResult:
        extracted, manifest, data = self._open_archive(work, payload)
        replaced = self._prepare_destination(family.id, confirm_replace=confirm_replace)
        family_id = family.id
        old_keys = self._wipe.collect_keys(family_id)
        live = self._reset_destination(family_id)
        self._restore.apply(family=live, importer_id=importer_id, payload=data, extracted=extracted)
        self._db.commit()
        self._wipe.remove_media(family_id, old_keys)
        return FamilyArchiveImportResult(manifest=manifest, replaced=replaced)

    def _open_archive(
        self, work: Path, payload: bytes
    ) -> tuple[Path, FamilyArchiveManifest, FamilyArchivePayload]:
        archive = work / "upload.zip"
        archive.write_bytes(payload)
        extracted = work / "extracted"
        extracted.mkdir()
        manifest = self._zip.extract(archive, extracted)
        data = FamilyArchivePayload(self._zip.read_data(extracted))
        return extracted, manifest, data

    def _reset_destination(self, family_id: int) -> Family:
        self._wipe.clear_rows(family_id)
        self._db.flush()
        self._db.expire_all()
        family = self._auth.get_family(family_id)
        if family is None:
            raise FamilyArchiveError("Family not found")
        return family

    def _prepare_destination(self, family_id: int, *, confirm_replace: bool) -> bool:
        has_records = self._gateway.has_records(family_id)
        if has_records and not confirm_replace:
            raise FamilyArchiveConflict(
                "This family already has data. Confirm replace to restore the zip."
            )
        return has_records
