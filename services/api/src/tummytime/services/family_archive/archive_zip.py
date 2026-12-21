import json
import zipfile
from pathlib import Path

from .archive_error import FamilyArchiveError
from .archive_format import DATA_NAME, MANIFEST_NAME
from .archive_manifest import FamilyArchiveManifest


class FamilyArchiveZip:
    """Read and write a family archive zip with path-safety checks."""

    def write(
        self,
        zip_path: Path,
        *,
        manifest: FamilyArchiveManifest,
        data: dict,
        media_files: dict[str, Path],
    ) -> None:
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr(MANIFEST_NAME, manifest.to_json())
            zf.writestr(DATA_NAME, json.dumps(data, indent=2, sort_keys=True))
            for arcname, source in sorted(media_files.items()):
                zf.write(source, arcname=arcname)

    def extract(self, archive: Path, dest: Path) -> FamilyArchiveManifest:
        try:
            with zipfile.ZipFile(archive, "r") as zf:
                self._assert_safe_members(zf)
                zf.extractall(dest)
        except zipfile.BadZipFile as exc:
            raise FamilyArchiveError("Uploaded file is not a valid zip archive") from exc
        return self._read_manifest(dest)

    def read_data(self, extracted: Path) -> dict:
        path = extracted / DATA_NAME
        if not path.is_file():
            raise FamilyArchiveError("Family archive is missing data.json")
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise FamilyArchiveError("Family archive data.json is not valid JSON") from exc
        if not isinstance(payload, dict):
            raise FamilyArchiveError("Family archive data.json must be a JSON object")
        return payload

    def _read_manifest(self, extracted: Path) -> FamilyArchiveManifest:
        path = extracted / MANIFEST_NAME
        if not path.is_file():
            raise FamilyArchiveError("Family archive is missing manifest.json")
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise FamilyArchiveError("Family archive manifest is not valid JSON") from exc
        return FamilyArchiveManifest.from_dict(data)

    @staticmethod
    def _assert_safe_members(zf: zipfile.ZipFile) -> None:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if name.startswith(("/", "../")) or "/../" in f"/{name}/":
                raise FamilyArchiveError("Family archive contains unsafe paths")
