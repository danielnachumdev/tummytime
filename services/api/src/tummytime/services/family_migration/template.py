import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

from .csv_codec import MigrationCsvCodec
from .migration_format import (
    BABIES_CSV,
    CARE_CSV,
    MEASUREMENTS_CSV,
    MILESTONES_CSV,
    PUMP_CSV,
    README_NAME,
)
from .migration_samples import FamilyMigrationSamples
from .migration_zip import FamilyMigrationZip


@dataclass(frozen=True)
class FamilyMigrationTemplateResult:
    path: Path
    filename: str
    media_type: str = "application/zip"


class FamilyMigrationTemplate:
    """Build a zip of sample spreadsheets that show the expected columns."""

    def __init__(self) -> None:
        self._zip = FamilyMigrationZip()
        self._csv = MigrationCsvCodec()

    def build(self) -> FamilyMigrationTemplateResult:
        fd, tmp_name = tempfile.mkstemp(prefix="tummytime-migration-", suffix=".zip")
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            self._zip.write(tmp_path, self._files())
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        return FamilyMigrationTemplateResult(
            path=tmp_path, filename="tummytime-migration-template.zip"
        )

    def _files(self) -> dict[str, str]:
        return {
            README_NAME: FamilyMigrationSamples.README,
            BABIES_CSV: self._csv.dump(*FamilyMigrationSamples.BABIES),
            CARE_CSV: self._csv.dump(*FamilyMigrationSamples.CARE),
            MEASUREMENTS_CSV: self._csv.dump(*FamilyMigrationSamples.MEASUREMENTS),
            MILESTONES_CSV: self._csv.dump(*FamilyMigrationSamples.MILESTONES),
            PUMP_CSV: self._csv.dump(*FamilyMigrationSamples.PUMP),
        }
