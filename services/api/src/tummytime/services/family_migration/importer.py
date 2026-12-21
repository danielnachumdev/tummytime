import tempfile
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy.orm import Session

from .baby_import import FamilyMigrationBabyImport
from .csv_codec import MigrationCsvCodec
from .migration_error import FamilyMigrationError
from .migration_format import (
    BABIES_CSV,
    BABY_COLUMNS,
    CARE_COLUMNS,
    CARE_CSV,
    MEASUREMENT_COLUMNS,
    MEASUREMENTS_CSV,
    MILESTONE_COLUMNS,
    MILESTONES_CSV,
    PUMP_COLUMNS,
    PUMP_CSV,
)
from .migration_zip import FamilyMigrationZip
from .record_import import FamilyMigrationRecordImport


@dataclass(frozen=True)
class FamilyMigrationImportResult:
    babies_created: int
    care_events_created: int
    measurements_created: int
    milestones_created: int
    pump_sessions_created: int


class FamilyMigrationImporter:
    """Import a filled migration zip into the signed-in family."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._zip = FamilyMigrationZip()
        self._csv = MigrationCsvCodec()
        self._babies = FamilyMigrationBabyImport(db)
        self._records = FamilyMigrationRecordImport(db)

    def import_bytes(
        self, payload: bytes, *, family_id: int, importer_id: int
    ) -> FamilyMigrationImportResult:
        if not payload:
            raise FamilyMigrationError("Uploaded migration zip is empty")
        with tempfile.TemporaryDirectory(prefix="tummytime-migration-import-") as tmp:
            return self._import_extracted(Path(tmp), payload, family_id, importer_id)

    def _import_extracted(
        self, work: Path, payload: bytes, family_id: int, importer_id: int
    ) -> FamilyMigrationImportResult:
        root = self._unpack(work, payload)
        keys, babies_created = self._import_babies(root, family_id, importer_id)
        result = self._import_records(root, keys, family_id, importer_id, babies_created)
        self._db.commit()
        return result

    def _unpack(self, work: Path, payload: bytes) -> Path:
        archive = work / "upload.zip"
        archive.write_bytes(payload)
        extracted = work / "extracted"
        extracted.mkdir()
        return self._zip.extract(archive, extracted)

    def _import_babies(
        self, root: Path, family_id: int, importer_id: int
    ) -> tuple[dict[str, int], int]:
        rows = self._table(root, BABIES_CSV, BABY_COLUMNS, ("baby_key", "name", "birth_date"))
        return self._babies.apply(family_id, rows, importer_id)

    def _import_records(
        self,
        root: Path,
        keys: dict[str, int],
        family_id: int,
        importer_id: int,
        babies_created: int,
    ) -> FamilyMigrationImportResult:
        return FamilyMigrationImportResult(
            babies_created=babies_created,
            care_events_created=self._records.care(
                self._optional(root, CARE_CSV, CARE_COLUMNS, ("baby_key", "recorded_at", "kind")),
                keys,
                importer_id,
            ),
            measurements_created=self._records.measurements(
                self._optional(
                    root, MEASUREMENTS_CSV, MEASUREMENT_COLUMNS, ("baby_key", "recorded_at")
                ),
                keys,
                importer_id,
            ),
            milestones_created=self._records.milestones(
                self._optional(root, MILESTONES_CSV, MILESTONE_COLUMNS, ("baby_key", "title")),
                keys,
                importer_id,
            ),
            pump_sessions_created=self._records.pumps(
                self._optional(root, PUMP_CSV, PUMP_COLUMNS, ("recorded_at",)),
                family_id,
                importer_id,
            ),
        )

    def _table(
        self,
        extracted: Path,
        filename: str,
        columns: tuple[str, ...],
        required: tuple[str, ...],
    ) -> list[dict[str, str]]:
        path = extracted / filename
        return self._csv.load(
            path.read_bytes(), filename=filename, required=required, columns=columns
        )

    def _optional(
        self,
        extracted: Path,
        filename: str,
        columns: tuple[str, ...],
        required: tuple[str, ...],
    ) -> list[dict[str, str]]:
        path = extracted / filename
        if not path.is_file():
            return []
        return self._csv.load(
            path.read_bytes(), filename=filename, required=required, columns=columns
        )
