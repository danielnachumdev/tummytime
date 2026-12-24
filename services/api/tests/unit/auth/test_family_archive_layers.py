"""Family zip export/import — Authn / Authz / Api layers."""

from __future__ import annotations

import json
import zipfile
from datetime import date
from io import BytesIO
from pathlib import Path

from tests.unit.auth.base import AuthTestCase
from tests.unit.base.additional_family_seeder import AdditionalFamilySeeder
from tummytime.config import get_settings
from tummytime.db.models import AuthIdentity, Baby, MilestoneMedia
from tummytime.schemas import (
    BabyOut,
    ErrorBody,
    FamilyArchiveImportOut,
    FamilyArchiveStatusOut,
    FamilyPreferencesOut,
    MeasurementOut,
    UserOut,
)
from tummytime.services.family_archive.archive_format import DATA_NAME, FORMAT_NAME, MANIFEST_NAME


class FamilyArchiveCase(AuthTestCase):
    def _seed_family_content(self, baby_id: int) -> dict[str, object]:
        self.log_care_event(
            baby_id,
            "feed_bottle",
            notes="Evening bottle",
            amount=90,
            amount_unit="ml",
            milk_kind="formula",
        )
        self.http.post(
            f"/api/v1/babies/{baby_id}/measurements",
            json={"weight_kg": 4.2, "height_cm": 52.0, "head_cm": 38.0},
        ).parse(MeasurementOut)
        self.http.post(
            "/api/v1/pump-sessions",
            json={
                "recorded_at": "2026-03-01T10:00:00Z",
                "start_side": "left",
                "left_amount_ml": 70,
                "notes": "Evening pump",
            },
        )
        self.upload_baby_avatar(baby_id, method="POST")
        milestone_id, media_id = self.create_milestone_with_media(baby_id, title="First smile")
        media_root = Path(get_settings().media_local_root)
        media_keys = [
            path.relative_to(media_root).as_posix()
            for path in media_root.rglob("*")
            if path.is_file()
        ]
        return {
            "milestone_id": milestone_id,
            "media_id": media_id,
            "media_keys": media_keys,
        }

    def _export_zip(self) -> bytes:
        export = self.http.get("/api/v1/family/archive/export")
        assert export.raw.headers["content-type"].startswith("application/zip")
        return export.raw.content

    def _import_zip(self, zip_bytes: bytes, *, confirm_replace: bool, expect_status: int = 200):
        data = {"confirm_replace": "true" if confirm_replace else "false"}
        return self.http.post(
            "/api/v1/family/archive/import",
            data=data,
            files={"file": ("family.zip", BytesIO(zip_bytes), "application/zip")},
            expect_status=expect_status,
        )


class TestFamilyArchiveAuthn(AuthTestCase):
    def test_archive_routes_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/family/archive")
        self.assert_requires_auth("GET", "/api/v1/family/archive/export")
        self.assert_requires_auth(
            "POST",
            "/api/v1/family/archive/import",
            files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
        )


class TestFamilyArchiveAuthz(FamilyArchiveCase):
    def test_bearer_token_cannot_export_or_import(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            assert fam.baby_id is not None
            self._seed_family_content(fam.baby_id)
            token = self.mint_api_token()
            bearer = self.bearer_http(token)
            self.assert_forbidden(bearer, "GET", "/api/v1/family/archive")
            self.assert_forbidden(bearer, "GET", "/api/v1/family/archive/export")
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/family/archive/import",
                files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
            )


class TestFamilyArchiveApi(FamilyArchiveCase):
    def test_export_contains_this_family_and_excludes_others_and_secrets(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_registered_with_baby(tmp_path, monkeypatch)
        me = self.http.get("/api/v1/auth/me").parse(UserOut)
        baby_id = self.http.get("/api/v1/babies").parse_list(BabyOut)[0].id
        self._seed_family_content(baby_id)
        other_baby = self.seed_other_family_with_baby()
        self.login()
        zip_bytes = self._export_zip()
        self._assert_export_scope(zip_bytes, baby_id=baby_id, other_baby=other_baby, user_id=me.id)

    def test_round_trip_restore_and_transfer(self, tmp_path, monkeypatch) -> None:
        self.boot_registered_with_baby(tmp_path, monkeypatch, baby_name="Demo Baby")
        source = self.http.get("/api/v1/auth/me").parse(UserOut)
        baby_id = self.http.get("/api/v1/babies").parse_list(BabyOut)[0].id
        self.http.patch(f"/api/v1/babies/{baby_id}", json={"birth_head_cm": 34.5}).parse(BabyOut)
        seeded = self._seed_family_content(baby_id)
        zip_bytes = self._export_zip()

        self.http.post(
            "/api/v1/babies",
            json={"name": "Should Vanish", "birth_date": date.today().isoformat()},
        )
        denied = self._import_zip(zip_bytes, confirm_replace=False, expect_status=409).parse(
            ErrorBody
        )
        assert "confirm" in str(denied.detail).lower() or "already" in str(denied.detail).lower()

        restored = self._import_zip(zip_bytes, confirm_replace=True).parse(FamilyArchiveImportOut)
        assert restored.status == "ok"
        assert restored.replaced is True
        names = {baby.name for baby in self.http.get("/api/v1/babies").parse_list(BabyOut)}
        assert names == {"Demo Baby"}
        restored_baby = self.http.get("/api/v1/babies").parse_list(BabyOut)[0]
        restored_id = restored_baby.id
        assert restored_baby.birth_head_cm == 34.5
        events = self.http.get(f"/api/v1/babies/{restored_id}/events").json()
        assert any(
            row["notes"] == "Evening bottle" and row["amount"] == 90 for row in events
        )
        measurements = self.http.get(f"/api/v1/babies/{restored_id}/measurements").json()
        assert any(row["head_cm"] == 38 for row in measurements)
        pumps = self.http.get("/api/v1/pump-sessions").json()
        assert any(row["notes"] == "Evening pump" and row["left_amount_ml"] == 70 for row in pumps)
        avatar = self.http.get(f"/api/v1/babies/{restored_id}/avatar")
        assert avatar.status == 200
        media_root = Path(get_settings().media_local_root)
        assert any(path.is_file() for path in media_root.rglob("*"))
        assert seeded["media_id"]

        self._transfer_into_empty_family(zip_bytes, source_family_id=source.family_id)

    def test_bad_zip_and_admin_backup_are_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            err = self._import_zip(b"hello", confirm_replace=False, expect_status=400).parse(
                ErrorBody
            )
            assert "zip" in str(err.detail).lower() or "valid" in str(err.detail).lower()

            incomplete = BytesIO()
            with zipfile.ZipFile(incomplete, "w") as zf:
                zf.writestr("readme.txt", "nope")
            err2 = self._import_zip(
                incomplete.getvalue(), confirm_replace=False, expect_status=400
            ).parse(ErrorBody)
            assert "manifest" in str(err2.detail).lower() or "archive" in str(err2.detail).lower()

            backup = BytesIO()
            with zipfile.ZipFile(backup, "w") as zf:
                zf.writestr(
                    MANIFEST_NAME,
                    json.dumps(
                        {
                            "format": "tummytime-backup",
                            "format_version": 1,
                            "created_at": "2026-01-01T00:00:00Z",
                            "app_version": "0.1.15",
                        }
                    ),
                )
                zf.writestr("database.sqlite", b"SQLite format 3\x00")
            err3 = self._import_zip(
                backup.getvalue(), confirm_replace=False, expect_status=400
            ).parse(ErrorBody)
            assert "family archive" in str(err3.detail).lower()

    def _transfer_into_empty_family(
        self, zip_bytes: bytes, *, source_family_id: int | None
    ) -> None:
        self.http.post("/api/v1/auth/logout")
        self.client.cookies.clear()
        AdditionalFamilySeeder().seed(
            email="transfer@example.com",
            password=self.default_password,
            display_name="Parent Transfer",
            family_name="Transfer Family",
        )
        self.login(email="transfer@example.com")
        status = self.http.get("/api/v1/family/archive").parse(FamilyArchiveStatusOut)
        assert status.has_records is False
        imported = self._import_zip(zip_bytes, confirm_replace=False).parse(FamilyArchiveImportOut)
        assert imported.replaced is False
        babies = self.http.get("/api/v1/babies").parse_list(BabyOut)
        assert [baby.name for baby in babies] == ["Demo Baby"]
        dest = self.http.get("/api/v1/auth/me").parse(UserOut)
        assert dest.family_id != source_family_id
        avatar = self.http.get(f"/api/v1/babies/{babies[0].id}/avatar")
        assert avatar.status == 200
        self.login()
        source_names = {baby.name for baby in self.http.get("/api/v1/babies").parse_list(BabyOut)}
        assert "Demo Baby" in source_names

    def _assert_export_scope(
        self, zip_bytes: bytes, *, baby_id: int, other_baby: int, user_id: int
    ) -> None:
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            names = set(zf.namelist())
            assert MANIFEST_NAME in names
            assert DATA_NAME in names
            manifest = json.loads(zf.read(MANIFEST_NAME))
            assert manifest["format"] == FORMAT_NAME
            assert manifest["format_version"] == 1
            data = json.loads(zf.read(DATA_NAME))
            baby_ids = {row["id"] for row in data["babies"]}
            assert baby_id in baby_ids
            assert other_baby not in baby_ids
            assert all(row["name"] != "Baby B" for row in data["babies"])
            blob = zip_bytes
            assert b"Baby B" not in blob
            assert b"password_hash" not in blob
            assert b"secret_hash" not in blob
            assert b"token_hash" not in blob
            with self.db_session() as db:
                identity = db.query(AuthIdentity).filter(AuthIdentity.user_id == user_id).one()
                if identity.secret_hash:
                    assert identity.secret_hash.encode() not in blob
            assert any(name.startswith("media/") for name in names)
        assert db_has_media(self)

    def test_restore_keeps_setup_state_and_finishes_old_archives(
        self, tmp_path, monkeypatch
    ) -> None:
        self.boot_registered_with_baby(tmp_path, monkeypatch)
        zip_bytes = self._export_zip()
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            data = json.loads(zf.read(DATA_NAME))
        assert data["family"]["preferences"]["onboarding_complete"] is False

        unfinished = self._rewrite_preferences(zip_bytes, onboarding_complete=False)
        self._import_zip(unfinished, confirm_replace=True).parse(FamilyArchiveImportOut)
        kept = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
        assert kept.onboarding_complete is False

        finished = self._rewrite_preferences(zip_bytes, onboarding_complete=None)
        self._import_zip(finished, confirm_replace=True).parse(FamilyArchiveImportOut)
        done = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
        assert done.onboarding_complete is True

        no_kinds = self._rewrite_preferences(
            zip_bytes, onboarding_complete=False, drop_quick_actions=True
        )
        self._import_zip(no_kinds, confirm_replace=True).parse(FamilyArchiveImportOut)
        partial = self.http.get("/api/v1/family/preferences").parse(FamilyPreferencesOut)
        assert partial.onboarding_complete is False

    def _rewrite_preferences(
        self,
        zip_bytes: bytes,
        *,
        onboarding_complete: bool | None,
        drop_quick_actions: bool = False,
    ) -> bytes:
        source = zipfile.ZipFile(BytesIO(zip_bytes))
        out = BytesIO()
        with source, zipfile.ZipFile(out, "w") as dest:
            for info in source.infolist():
                payload = source.read(info.filename)
                if info.filename == DATA_NAME:
                    data = json.loads(payload)
                    prefs = data["family"]["preferences"]
                    if drop_quick_actions:
                        prefs.pop("quick_actions", None)
                    if onboarding_complete is None:
                        prefs.pop("onboarding_complete", None)
                    else:
                        prefs["onboarding_complete"] = onboarding_complete
                    payload = json.dumps(data).encode()
                dest.writestr(info, payload)
        return out.getvalue()

    def test_status_reports_records(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            empty = self.http.get("/api/v1/family/archive").parse(FamilyArchiveStatusOut)
            assert empty.has_records is False
            self.create_baby()
            filled = self.http.get("/api/v1/family/archive").parse(FamilyArchiveStatusOut)
            assert filled.has_records is True


def db_has_media(case: FamilyArchiveCase) -> bool:
    with case.db_session() as db:
        return db.query(MilestoneMedia).count() >= 1 and db.query(Baby).count() >= 1
