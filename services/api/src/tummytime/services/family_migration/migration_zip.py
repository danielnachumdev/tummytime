import zipfile
from pathlib import Path

from .migration_error import FamilyMigrationError
from .migration_format import BABIES_CSV, TEMPLATE_FILES


class FamilyMigrationZip:
    """Write and extract a migration template zip with path-safety checks."""

    def write(self, zip_path: Path, files: dict[str, str]) -> None:
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for name in TEMPLATE_FILES:
                zf.writestr(name, files[name])

    def extract(self, archive: Path, dest: Path) -> Path:
        try:
            with zipfile.ZipFile(archive, "r") as zf:
                self._assert_safe_members(zf)
                zf.extractall(dest)
        except zipfile.BadZipFile as exc:
            raise FamilyMigrationError("Uploaded file is not a valid zip archive") from exc
        return self._data_root(dest)

    @staticmethod
    def _data_root(dest: Path) -> Path:
        if (dest / BABIES_CSV).is_file():
            return dest
        matches = sorted({path.parent for path in dest.rglob(BABIES_CSV) if path.is_file()})
        if len(matches) == 1:
            return matches[0]
        raise FamilyMigrationError("Migration zip is missing babies.csv")

    @staticmethod
    def _assert_safe_members(zf: zipfile.ZipFile) -> None:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if name.startswith(("/", "../")) or "/../" in f"/{name}/":
                raise FamilyMigrationError("Migration zip contains unsafe paths")
