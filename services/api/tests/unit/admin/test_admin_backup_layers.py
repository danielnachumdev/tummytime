"""Admin backup export/import — Db / Authn / Authz / Api layers."""

from __future__ import annotations

import json
import zipfile
from datetime import date
from io import BytesIO
from pathlib import Path

from tests.unit.admin.base import AdminTestCase
from tummytime.config import get_settings
from tummytime.schemas import AdminBackupImportOut, BabyOut, ErrorBody, MilestoneOut
from tummytime.services.admin.backup import DATABASE_NAME, MANIFEST_NAME, MEDIA_PREFIX


class TestAdminBackupAuthn(AdminTestCase):
    def test_export_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/admin/backup/export")

    def test_import_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth(
            "POST",
            "/api/v1/admin/backup/import",
            files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
        )


class TestAdminBackupAuthz(AdminTestCase):
    def test_non_admin_parent_forbidden(self, tmp_path, monkeypatch) -> None:
        with self.admin_with_parent(tmp_path, monkeypatch):
            self.assert_forbidden(self.parent_http, "GET", "/api/v1/admin/backup/export")
            self.assert_forbidden(
                self.parent_http,
                "POST",
                "/api/v1/admin/backup/import",
                files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
            )

    def test_bearer_never_gets_app_admin(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            token = self.mint_admin_token(name="backup-agent")
            bearer = self.bearer_http(token)
            self.assert_forbidden(bearer, "GET", "/api/v1/admin/backup/export")
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/admin/backup/import",
                files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
            )


class TestAdminBackupApi(AdminTestCase):
    def test_round_trip_preserves_data_and_media(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            seeded = self._seed_backup_fixture()
            export = self.admin_http.get("/api/v1/admin/backup/export")
            assert export.raw.headers["content-type"].startswith("application/zip")
            zip_bytes = export.raw.content
            self._assert_archive_shape(zip_bytes, expected_media=seeded["media_keys"])

            self.admin_http.post(
                "/api/v1/babies",
                json={"name": "Should Vanish", "birth_date": date.today().isoformat()},
            )
            media_root = Path(get_settings().media_local_root)
            for key in seeded["media_keys"]:
                (media_root / key).unlink(missing_ok=True)

            restored = self.admin_http.post(
                "/api/v1/admin/backup/import",
                files={"file": ("tummytime-backup.zip", BytesIO(zip_bytes), "application/zip")},
            ).parse(AdminBackupImportOut)
            assert restored.status == "ok"
            assert restored.format_version == 1
            assert restored.app_version

            babies = self.admin_http.get("/api/v1/babies").parse_list(BabyOut)
            names = {b.name for b in babies}
            assert "Backup Baby" in names
            assert "Should Vanish" not in names
            assert any(b.id == seeded["baby_id"] for b in babies)
            for key in seeded["media_keys"]:
                assert (media_root / key).is_file(), f"missing restored media {key}"

    def test_import_rejects_bad_archive(self, tmp_path, monkeypatch) -> None:
        with self.admin_session(tmp_path, monkeypatch):
            err = self.admin_http.post(
                "/api/v1/admin/backup/import",
                files={"file": ("not-a-backup.zip", BytesIO(b"hello"), "application/zip")},
                expect_status=400,
            ).parse(ErrorBody)
            assert "zip" in str(err.detail).lower() or "valid" in str(err.detail).lower()

            incomplete = BytesIO()
            with zipfile.ZipFile(incomplete, "w") as zf:
                zf.writestr("readme.txt", "nope")
            incomplete.seek(0)
            err2 = self.admin_http.post(
                "/api/v1/admin/backup/import",
                files={"file": ("incomplete.zip", incomplete, "application/zip")},
                expect_status=400,
            ).parse(ErrorBody)
            assert "manifest" in str(err2.detail).lower()

    def _seed_backup_fixture(self) -> dict[str, object]:
        baby = self.admin_http.post(
            "/api/v1/babies",
            json={"name": "Backup Baby", "birth_date": date.today().isoformat()},
        ).parse(BabyOut)
        self.upload_baby_avatar(baby.id, client=self.admin, method="POST")
        milestone = self.admin_http.post(
            f"/api/v1/babies/{baby.id}/milestones",
            json={"title": "First smile"},
        ).parse(MilestoneOut)
        self.upload_milestone_media(baby.id, milestone.id, filename="smile.png", client=self.admin)
        media_root = Path(get_settings().media_local_root)
        media_keys = [
            p.relative_to(media_root).as_posix() for p in media_root.rglob("*") if p.is_file()
        ]
        assert media_keys
        return {
            "baby_id": baby.id,
            "media_keys": media_keys,
        }

    def _assert_archive_shape(self, zip_bytes: bytes, *, expected_media: list[str]) -> None:
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            names = set(zf.namelist())
            assert MANIFEST_NAME in names
            assert DATABASE_NAME in names
            manifest = json.loads(zf.read(MANIFEST_NAME))
            assert manifest["format"] == "tummytime-backup"
            assert manifest["format_version"] == 1
            assert zf.read(DATABASE_NAME)[:16].startswith(b"SQLite format 3\x00")
            for key in expected_media:
                assert f"{MEDIA_PREFIX}{key}" in names
