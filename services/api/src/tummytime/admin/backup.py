"""Full-system backup export/import (SQLite + media) for app admins."""

from __future__ import annotations

import json
import logging
import os
import shutil
import sqlite3
import tempfile
import zipfile
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from tummytime.config import Settings, get_settings
from tummytime.db import database

logger = logging.getLogger(__name__)

FORMAT_NAME = "tummytime-backup"
FORMAT_VERSION = 1
MANIFEST_NAME = "manifest.json"
DATABASE_NAME = "database.sqlite"
MEDIA_PREFIX = "media/"


class BackupError(Exception):
    """Invalid archive or restore failure with a safe user-facing message."""


@dataclass(frozen=True)
class BackupManifest:
    format: str
    format_version: int
    created_at: str
    app_version: str

    def to_json(self) -> str:
        return json.dumps(
            {
                "format": self.format,
                "format_version": self.format_version,
                "created_at": self.created_at,
                "app_version": self.app_version,
            },
            indent=2,
            sort_keys=True,
        )

    @classmethod
    def from_dict(cls, data: object) -> BackupManifest:
        if not isinstance(data, dict):
            raise BackupError("Backup manifest must be a JSON object")
        fmt = data.get("format")
        version = data.get("format_version")
        created_at = data.get("created_at")
        app_version = data.get("app_version")
        if fmt != FORMAT_NAME:
            raise BackupError("Not a tummytime backup archive")
        if version != FORMAT_VERSION:
            raise BackupError(f"Unsupported backup format version: {version!r}")
        if not isinstance(created_at, str) or not created_at.strip():
            raise BackupError("Backup manifest is missing created_at")
        if not isinstance(app_version, str):
            raise BackupError("Backup manifest is missing app_version")
        return cls(
            format=FORMAT_NAME,
            format_version=FORMAT_VERSION,
            created_at=created_at,
            app_version=app_version,
        )


@dataclass(frozen=True)
class BackupExportResult:
    path: Path
    filename: str
    media_type: str = "application/zip"


@dataclass(frozen=True)
class BackupImportResult:
    manifest: BackupManifest


class BackupPaths:
    """Resolve live SQLite + media paths from settings."""

    def __init__(self, settings: Settings | None = None) -> None:
        self._settings = settings or get_settings()

    @property
    def database_path(self) -> Path:
        url = self._settings.database_url
        if not url.startswith("sqlite:///"):
            raise BackupError("Backup is only supported for SQLite databases")
        return Path(url.removeprefix("sqlite:///")).resolve()

    @property
    def media_root(self) -> Path:
        return Path(self._settings.media_local_root).resolve()

    @property
    def app_version(self) -> str:
        return self._settings.running_version


class BackupExporter:
    """Build a zip with manifest, SQLite snapshot, and media tree."""

    def __init__(self, paths: BackupPaths | None = None) -> None:
        self._paths = paths or BackupPaths()

    def export(self) -> BackupExportResult:
        db_path = self._paths.database_path
        media_root = self._paths.media_root
        if not db_path.is_file():
            raise BackupError("Database file is missing")
        media_root.mkdir(parents=True, exist_ok=True)

        stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        filename = f"tummytime-backup-{stamp}.zip"
        fd, tmp_name = tempfile.mkstemp(prefix="tummytime-backup-", suffix=".zip")
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            self._write_zip(tmp_path, db_path=db_path, media_root=media_root)
        except Exception:
            tmp_path.unlink(missing_ok=True)
            raise
        return BackupExportResult(path=tmp_path, filename=filename)

    def _write_zip(self, zip_path: Path, *, db_path: Path, media_root: Path) -> None:
        manifest = BackupManifest(
            format=FORMAT_NAME,
            format_version=FORMAT_VERSION,
            created_at=datetime.now(UTC).isoformat(),
            app_version=self._paths.app_version,
        )
        with tempfile.TemporaryDirectory(prefix="tummytime-backup-snap-") as snap_dir:
            snap_db = Path(snap_dir) / DATABASE_NAME
            self._snapshot_sqlite(db_path, snap_db)
            with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                zf.writestr(MANIFEST_NAME, manifest.to_json())
                zf.write(snap_db, arcname=DATABASE_NAME)
                self._add_media(zf, media_root)

    def _snapshot_sqlite(self, source: Path, dest: Path) -> None:
        src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
        try:
            dst = sqlite3.connect(dest)
            try:
                src.backup(dst)
            finally:
                dst.close()
        finally:
            src.close()

    def _add_media(self, zf: zipfile.ZipFile, media_root: Path) -> None:
        for path in sorted(media_root.rglob("*")):
            if not path.is_file():
                continue
            rel = path.relative_to(media_root).as_posix()
            zf.write(path, arcname=f"{MEDIA_PREFIX}{rel}")


class BackupImporter:
    """Validate and replace-all restore from a backup zip."""

    def __init__(self, paths: BackupPaths | None = None) -> None:
        self._paths = paths or BackupPaths()

    def import_bytes(self, payload: bytes) -> BackupImportResult:
        if not payload:
            raise BackupError("Uploaded backup is empty")
        with tempfile.TemporaryDirectory(prefix="tummytime-backup-import-") as tmp:
            work = Path(tmp)
            archive = work / "upload.zip"
            archive.write_bytes(payload)
            extracted = work / "extracted"
            extracted.mkdir()
            manifest = self._extract_and_validate(archive, extracted)
            self._apply_replace_all(extracted)
            return BackupImportResult(manifest=manifest)

    def _extract_and_validate(self, archive: Path, dest: Path) -> BackupManifest:
        try:
            with zipfile.ZipFile(archive, "r") as zf:
                self._assert_safe_members(zf)
                zf.extractall(dest)
        except zipfile.BadZipFile as exc:
            raise BackupError("Uploaded file is not a valid zip archive") from exc

        manifest_path = dest / MANIFEST_NAME
        db_path = dest / DATABASE_NAME
        media_dir = dest / "media"
        if not manifest_path.is_file():
            raise BackupError("Backup is missing manifest.json")
        if not db_path.is_file():
            raise BackupError("Backup is missing database.sqlite")
        if not media_dir.is_dir():
            raise BackupError("Backup is missing media/")
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise BackupError("Backup manifest is not valid JSON") from exc
        manifest = BackupManifest.from_dict(data)
        self._assert_sqlite_file(db_path)
        return manifest

    def _assert_safe_members(self, zf: zipfile.ZipFile) -> None:
        for info in zf.infolist():
            name = info.filename.replace("\\", "/")
            if name.startswith(("/", "../")) or "/../" in f"/{name}/":
                raise BackupError("Backup archive contains unsafe paths")

    def _assert_sqlite_file(self, path: Path) -> None:
        header = path.read_bytes()[:16]
        if not header.startswith(b"SQLite format 3\x00"):
            raise BackupError("database.sqlite is not a SQLite database")

    def _apply_replace_all(self, extracted: Path) -> None:
        db_path = self._paths.database_path
        media_root = self._paths.media_root
        db_path.parent.mkdir(parents=True, exist_ok=True)
        media_root.mkdir(parents=True, exist_ok=True)

        incoming_db = extracted / DATABASE_NAME
        incoming_media = extracted / "media"
        bak_db = db_path.with_suffix(db_path.suffix + ".bak")
        bak_media = media_root.with_name(media_root.name + ".bak")

        database.engine.dispose()
        try:
            self._swap_file(db_path, incoming_db, bak_db)
            self._swap_dir(media_root, incoming_media, bak_media)
        except Exception:
            self._rollback_swap(db_path, bak_db, media_root, bak_media)
            raise
        finally:
            database.rebind()
            self._cleanup_backup(bak_db, bak_media)

    def _swap_file(self, live: Path, incoming: Path, bak: Path) -> None:
        if bak.exists():
            bak.unlink()
        if live.exists():
            live.replace(bak)
        shutil.copy2(incoming, live)

    def _swap_dir(self, live: Path, incoming: Path, bak: Path) -> None:
        if bak.exists():
            shutil.rmtree(bak)
        if live.exists():
            live.replace(bak)
        shutil.copytree(incoming, live)

    def _rollback_swap(
        self, db_path: Path, bak_db: Path, media_root: Path, bak_media: Path
    ) -> None:
        try:
            if bak_db.is_file():
                db_path.unlink(missing_ok=True)
                bak_db.replace(db_path)
            if bak_media.is_dir():
                if media_root.exists():
                    shutil.rmtree(media_root)
                bak_media.replace(media_root)
        except OSError:
            logger.exception("Failed to roll back backup restore")

    def _cleanup_backup(self, bak_db: Path, bak_media: Path) -> None:
        bak_db.unlink(missing_ok=True)
        if bak_media.exists():
            shutil.rmtree(bak_media, ignore_errors=True)
