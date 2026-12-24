"""Family migration template download/import — Authn / Authz / Api layers."""

from __future__ import annotations

import csv
import zipfile
from io import BytesIO, StringIO

from tests.unit.auth.base import AuthTestCase
from tummytime.schemas import BabyOut, ErrorBody, FamilyMigrationImportOut
from tummytime.services.family_migration.csv_codec import MigrationCsvCodec
from tummytime.services.family_migration.migration_format import (
    BABIES_CSV,
    BABY_COLUMNS,
    CARE_COLUMNS,
    CARE_CSV,
    MEASUREMENTS_CSV,
    MILESTONES_CSV,
    PUMP_COLUMNS,
    PUMP_CSV,
    README_NAME,
    TEMPLATE_FILES,
)


class FamilyMigrationCase(AuthTestCase):
    def _download_template(self) -> bytes:
        export = self.http.get("/api/v1/family/migration/template")
        assert export.raw.headers["content-type"].startswith("application/zip")
        return export.raw.content

    def _import_zip(self, zip_bytes: bytes, *, expect_status: int = 200):
        return self.http.post(
            "/api/v1/family/migration/import",
            files={"file": ("migration.zip", BytesIO(zip_bytes), "application/zip")},
            expect_status=expect_status,
        )

    def _replace_csv(
        self,
        zip_bytes: bytes,
        filename: str,
        columns: tuple[str, ...],
        rows: list[dict[str, str]],
    ) -> bytes:
        out = BytesIO()
        with zipfile.ZipFile(BytesIO(zip_bytes)) as src, zipfile.ZipFile(out, "w") as dest:
            for name in src.namelist():
                if name == filename:
                    dest.writestr(name, MigrationCsvCodec.dump(columns, rows))
                else:
                    dest.writestr(name, src.read(name))
        return out.getvalue()

    def _assert_template(self, zip_bytes: bytes) -> None:
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            names = set(zf.namelist())
            assert names == set(TEMPLATE_FILES)
            readme = zf.read(README_NAME).decode()
            assert "baby_key" in readme
            assert "feed_bottle" in readme
            babies = list(csv.DictReader(StringIO(zf.read(BABIES_CSV).decode())))
            assert list(babies[0].keys()) == list(BABY_COLUMNS)
            assert babies[0]["name"] == "Demo Baby"
            assert babies[0]["baby_key"] == "demo-1"
            assert "Sample bottle" in zf.read(CARE_CSV).decode()
            assert "4.2" in zf.read(MEASUREMENTS_CSV).decode()
            assert "First smile" in zf.read(MILESTONES_CSV).decode()
            assert "Sample pump" in zf.read(PUMP_CSV).decode()
            assert "head_cm" in zf.read(MEASUREMENTS_CSV).decode()
        assert b"password_hash" not in zip_bytes
        assert b"secret_hash" not in zip_bytes
        assert b"token_hash" not in zip_bytes


class TestFamilyMigrationAuthn(AuthTestCase):
    def test_migration_routes_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/family/migration/template")
        self.assert_requires_auth(
            "POST",
            "/api/v1/family/migration/import",
            files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
        )


class TestFamilyMigrationAuthz(FamilyMigrationCase):
    def test_bearer_token_cannot_download_or_import(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            token = self.mint_api_token()
            bearer = self.bearer_http(token)
            self.assert_forbidden(bearer, "GET", "/api/v1/family/migration/template")
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/family/migration/import",
                files={"file": ("bad.zip", BytesIO(b"nope"), "application/zip")},
            )


class TestFamilyMigrationApi(FamilyMigrationCase):
    def test_template_shows_expected_columns_and_sample_rows(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            self._assert_template(self._download_template())

    def test_import_creates_babies_care_measurements_and_milestones(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            imported = self._import_zip(self._download_template()).parse(FamilyMigrationImportOut)
            assert imported.status == "ok"
            assert imported.babies_created == 1
            assert imported.care_events_created == 1
            assert imported.measurements_created == 1
            assert imported.milestones_created == 1
            assert imported.pump_sessions_created == 1
            babies = self.http.get("/api/v1/babies").parse_list(BabyOut)
            assert [baby.name for baby in babies] == ["Demo Baby"]
            baby_id = babies[0].id
            events = self.http.get(f"/api/v1/babies/{baby_id}/events").json()
            assert any(
                row["notes"] == "Sample bottle"
                and row["kind"] == "feed_bottle"
                and row["amount"] == 120
                for row in events
            )
            measurements = self.http.get(f"/api/v1/babies/{baby_id}/measurements").json()
            assert any(
                row["weight_kg"] == 3.4 and row["height_cm"] == 50 and row["head_cm"] == 34.5
                for row in measurements
            )
            assert babies[0].birth_head_cm == 34.5
            assert any(
                row["weight_kg"] == 4.2 and row["height_cm"] == 52 and row["head_cm"] == 38
                for row in measurements
            )
            pumps = self.http.get("/api/v1/pump-sessions").json()
            assert any(row["notes"] == "Sample pump" and row["left_amount_ml"] == 80 for row in pumps)
            milestones = self.http.get(f"/api/v1/babies/{baby_id}/milestones").json()
            assert any(row["title"] == "First smile" for row in milestones)

    def test_import_appends_and_reuses_baby_by_name(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, baby_name="Demo Baby"):
            first = self._import_zip(self._download_template()).parse(FamilyMigrationImportOut)
            assert first.babies_created == 0
            second = self._import_zip(self._download_template()).parse(FamilyMigrationImportOut)
            assert second.babies_created == 0
            babies = self.http.get("/api/v1/babies").parse_list(BabyOut)
            assert [baby.name for baby in babies] == ["Demo Baby"]
            events = self.http.get(f"/api/v1/babies/{babies[0].id}/events").json()
            assert sum(1 for row in events if row["notes"] == "Sample bottle") == 2

    def test_import_stays_in_this_family(self, tmp_path, monkeypatch) -> None:
        self.boot_registered_with_baby(tmp_path, monkeypatch, baby_name="Home Baby")
        other_baby = self.seed_other_family_with_baby()
        self.login()
        self._import_zip(self._download_template())
        names = {baby.name for baby in self.http.get("/api/v1/babies").parse_list(BabyOut)}
        assert names == {"Home Baby", "Demo Baby"}
        self.login(email="b@example.com")
        other = self.http.get("/api/v1/babies").parse_list(BabyOut)
        assert [baby.id for baby in other] == [other_baby]
        assert [baby.name for baby in other] == ["Baby B"]

    def test_bad_zip_is_rejected(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            err = self._import_zip(b"hello", expect_status=400).parse(ErrorBody)
            assert "zip" in str(err.detail).lower() or "valid" in str(err.detail).lower()
            incomplete = BytesIO()
            with zipfile.ZipFile(incomplete, "w") as zf:
                zf.writestr("readme.txt", "nope")
            err2 = self._import_zip(incomplete.getvalue(), expect_status=400).parse(ErrorBody)
            assert "babies.csv" in str(err2.detail).lower()

    def test_import_rejects_invalid_care_and_pump_rows(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            template = self._download_template()
            solids = self._replace_csv(
                template,
                CARE_CSV,
                CARE_COLUMNS,
                [
                    {
                        "baby_key": "demo-1",
                        "recorded_at": "2026-03-01T08:00:00Z",
                        "kind": "solids",
                    }
                ],
            )
            err = self._import_zip(solids, expect_status=400).parse(ErrorBody)
            assert "label" in str(err.detail).lower()
            pumps = self._replace_csv(
                template,
                PUMP_CSV,
                PUMP_COLUMNS,
                [{"recorded_at": "2026-03-01T10:00:00Z", "left_amount_ml": "-4"}],
            )
            err2 = self._import_zip(pumps, expect_status=400).parse(ErrorBody)
            assert "amount" in str(err2.detail).lower()
            babies = self._replace_csv(
                template,
                BABIES_CSV,
                BABY_COLUMNS,
                [
                    {
                        "baby_key": "demo-1",
                        "name": "Demo Baby",
                        "birth_date": "2026-01-15",
                        "birth_weight_kg": "0",
                    }
                ],
            )
            err3 = self._import_zip(babies, expect_status=400).parse(ErrorBody)
            assert "birth_weight_kg" in str(err3.detail)
