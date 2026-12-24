"""Babies, measurements, avatars — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, date, datetime
from io import BytesIO

from tests.shared.media import PNG_1X1
from tests.unit.babies.base import BabiesTestCase
from tummytime.db.models import Baby, Measurement
from tummytime.schemas import BabyOut, ErrorBody, MeasurementOut, StatusOkOut


class TestBabyDb(BabiesTestCase):
    def test_create_persists_name(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            baby_id = self.create_baby(name="Layer Baby")
            row = self.assert_row_exists(Baby, id=baby_id)
            self.assert_columns(row, name="Layer Baby", family_id=fam.user.family_id)

    def test_update_persists_name(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.patch(f"/api/v1/babies/{baby_id}", json={"name": "Renamed"})
            self.assert_columns(self.assert_row_exists(Baby, id=baby_id), name="Renamed")

    def test_localized_names_round_trip(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            created = self.http.post(
                "/api/v1/babies",
                json={
                    "name": "Demo Baby",
                    "name_en": "Demo Baby",
                    "name_he": "תינוק הדגמה",
                    "birth_date": "2026-01-15",
                },
            ).parse(BabyOut)
            assert created.name_en == "Demo Baby"
            assert created.name_he == "תינוק הדגמה"
            updated = self.http.patch(
                f"/api/v1/babies/{created.id}",
                json={"name_en": "Demo Baby", "name_he": "תִּינוֹקֶת הַדְגָּמָה"},
            ).parse(BabyOut)
            assert updated.name_he == "תִּינוֹקֶת הַדְגָּמָה"
            row = self.assert_row_exists(Baby, id=created.id)
            self.assert_columns(row, name_en="Demo Baby", name_he="תִּינוֹקֶת הַדְגָּמָה")
            assert fam.user.family_id == created.family_id


class TestBabyAuthn(BabiesTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth(
            "POST",
            "/api/v1/babies",
            json={"name": "x", "birth_date": "2026-01-01", "sex": "female"},
        )


class TestBabyAuthz(BabiesTestCase):
    def test_other_family_baby_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="baby-a@example.com",
            family_name="Baby A Fam",
            display_name="Baby Parent A",
            baby_name="Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="baby-b@example.com"):
                self.assert_not_found(self.http, "GET", f"/api/v1/babies/{baby_a}")
                self.assert_not_found(
                    self.http, "PATCH", f"/api/v1/babies/{baby_a}", json={"name": "Nope"}
                )
            self.assert_columns(self.assert_row_exists(Baby, id=baby_a), name="Baby A")

    def test_agent_readonly_cannot_create(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False) as fam:
            assert fam.user.family_id is not None
            self.assert_row_count(Baby, 0, family_id=fam.user.family_id)
            bearer = self.as_bearer_role("agent_readonly")
            self.assert_forbidden(
                bearer,
                "POST",
                "/api/v1/babies",
                json={"name": "Nope", "birth_date": "2026-01-01", "sex": "female"},
            )
            self.assert_row_count(Baby, 0, family_id=fam.user.family_id)


class TestMeasurementDb(BabiesTestCase):
    def test_create_update_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_measurement(baby_id, weight_kg=4.0, height_cm=52.0).id
            row = self.assert_row_exists(Measurement, id=mid)
            self.assert_columns(row, baby_id=baby_id, weight_kg=4.0)
            self.http.patch(
                f"/api/v1/babies/{baby_id}/measurements/{mid}",
                json={"weight_kg": 4.2},
            )
            self.assert_columns(self.assert_row_exists(Measurement, id=mid), weight_kg=4.2)
            self.http.delete(f"/api/v1/babies/{baby_id}/measurements/{mid}")
            self.assert_row_absent(Measurement, id=mid)


class TestMeasurementAuthn(BabiesTestCase):
    def test_list_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/measurements")

    def test_create_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("POST", "/api/v1/babies/1/measurements", json={"weight_kg": 4.0})

    def test_update_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth(
            "PATCH", "/api/v1/babies/1/measurements/1", json={"weight_kg": 4.0}
        )

    def test_delete_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("DELETE", "/api/v1/babies/1/measurements/1")


class TestMeasurementAuthz(BabiesTestCase):
    def test_other_family_not_found(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="meas-a@example.com",
            family_name="Meas A",
            display_name="Meas Parent A",
            baby_name="Meas Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            mid = self.create_measurement(baby_a, weight_kg=4.0).id
            with self.other_family(email="meas-b@example.com"):
                self.assert_not_found(
                    self.http,
                    "PATCH",
                    f"/api/v1/babies/{baby_a}/measurements/{mid}",
                    json={"weight_kg": 9.0},
                )
                self.assert_not_found(
                    self.http, "DELETE", f"/api/v1/babies/{baby_a}/measurements/{mid}"
                )
            self.assert_columns(self.assert_row_exists(Measurement, id=mid), weight_kg=4.0)

    def test_agent_care_cannot_write_growth(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_care")
            self.assert_forbidden(
                bearer,
                "POST",
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 4.0},
            )


class TestAvatarDb(BabiesTestCase):
    def test_upload_sets_storage_key(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.upload_baby_avatar(baby_id, content=PNG_1X1)
            row = self.assert_row_exists(Baby, id=baby_id)
            assert row.avatar_storage_key is not None
            self.http.delete(f"/api/v1/babies/{baby_id}/avatar")
            cleared = self.assert_row_exists(Baby, id=baby_id)
            assert cleared.avatar_storage_key is None


class TestAvatarAuthn(BabiesTestCase):
    def test_upload_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("PUT", "/api/v1/babies/1/avatar")

    def test_delete_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("DELETE", "/api/v1/babies/1/avatar")


class TestAvatarAuthz(BabiesTestCase):
    def test_agent_readonly_cannot_upload(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            bearer = self.as_bearer_role("agent_readonly")
            bearer.put(
                f"/api/v1/babies/{baby_id}/avatar",
                files={"file": ("a.png", BytesIO(PNG_1X1), "image/png")},
                expect_status=403,
            )


class TestBabyApi(BabiesTestCase):
    def test_create_baby_with_birth_stats_seeds_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123", with_baby=False):
            birth = date(2026, 1, 15)
            payload = self.http.post(
                "/api/v1/babies",
                json={
                    "name": "Demo Baby",
                    "birth_date": birth.isoformat(),
                    "sex": "female",
                    "birth_weight_kg": 3.2,
                    "birth_height_cm": 49.5,
                    "birth_head_cm": 34.5,
                },
            ).parse(BabyOut)
            assert payload.birth_weight_kg == 3.2
            assert payload.birth_height_cm == 49.5
            assert payload.birth_head_cm == 34.5
            baby_id = payload.id
            rows = self.http.get(f"/api/v1/babies/{baby_id}/measurements").parse_list(
                MeasurementOut
            )
            assert len(rows) == 1
            row = rows[0]
            assert row.weight_kg == 3.2
            assert row.height_cm == 49.5
            assert row.head_cm == 34.5
            recorded = row.recorded_at
            if recorded.tzinfo is None:
                recorded = recorded.replace(tzinfo=UTC)
            assert recorded.astimezone(UTC) == datetime(2026, 1, 15, 12, 0, 0, tzinfo=UTC)

    def test_create_baby_without_birth_stats_skips_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123", with_baby=False):
            baby = self.http.post(
                "/api/v1/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
            ).parse(BabyOut)
            baby_id = baby.id
            assert baby.birth_weight_kg is None
            assert baby.birth_head_cm is None
            measurements = self.http.get(f"/api/v1/babies/{baby_id}/measurements").parse_list(
                MeasurementOut
            )
            assert measurements == []

    def test_create_baby_with_birth_head_only_seeds_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123", with_baby=False):
            payload = self.http.post(
                "/api/v1/babies",
                json={
                    "name": "Demo Baby",
                    "birth_date": "2026-01-15",
                    "birth_head_cm": 34.5,
                },
            ).parse(BabyOut)
            assert payload.birth_head_cm == 34.5
            assert payload.birth_weight_kg is None
            rows = self.http.get(f"/api/v1/babies/{payload.id}/measurements").parse_list(
                MeasurementOut
            )
            assert len(rows) == 1
            assert rows[0].head_cm == 34.5
            assert rows[0].weight_kg is None
            assert rows[0].height_cm is None

    def test_update_baby_birth_head_and_rejects_non_positive(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            before = self.http.get(f"/api/v1/babies/{baby_id}").parse(BabyOut)
            assert before.birth_head_cm is None
            updated = self.http.patch(
                f"/api/v1/babies/{baby_id}", json={"birth_head_cm": 35.0}
            ).parse(BabyOut)
            assert updated.birth_head_cm == 35.0
            self.assert_columns(self.assert_row_exists(Baby, id=baby_id), birth_head_cm=35.0)
            unchanged = self.http.patch(
                f"/api/v1/babies/{baby_id}", json={"notes": "Demo notes"}
            ).parse(BabyOut)
            assert unchanged.birth_head_cm == 35.0
            self.http.post(
                "/api/v1/babies",
                json={"name": "Demo Baby", "birth_date": "2026-01-15", "birth_head_cm": 0},
                expect_status=422,
            )
            self.http.patch(
                f"/api/v1/babies/{baby_id}",
                json={"birth_head_cm": -1},
                expect_status=422,
            )
            self.assert_columns(self.assert_row_exists(Baby, id=baby_id), birth_head_cm=35.0)


class TestMeasurementApi(BabiesTestCase):
    def test_update_and_delete_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_measurement(
                baby_id,
                weight_kg=4.0,
                height_cm=52.0,
                recorded_at="2026-03-01T10:00:00Z",
                notes="checkup",
            ).id
            body = self.http.patch(
                f"/api/v1/babies/{baby_id}/measurements/{mid}",
                json={
                    "weight_kg": 4.2,
                    "height_cm": 53.0,
                    "recorded_at": "2026-03-02T11:15:00Z",
                    "notes": "follow-up",
                },
            ).parse(MeasurementOut)
            assert body.weight_kg == 4.2
            assert body.height_cm == 53.0
            assert body.notes == "follow-up"
            assert body.recorded_at.isoformat().startswith("2026-03-02T11:15:00")
            assert body.weight_percentile is not None
            rows = self.http.get(f"/api/v1/babies/{baby_id}/measurements").parse_list(
                MeasurementOut
            )
            assert len(rows) == 1
            assert rows[0].weight_kg == 4.2
            deleted = self.http.delete(f"/api/v1/babies/{baby_id}/measurements/{mid}").parse(
                StatusOkOut
            )
            assert deleted.status == "ok"
            after = self.http.get(f"/api/v1/babies/{baby_id}/measurements").parse_list(
                MeasurementOut
            )
            assert after == []
            self.http.delete(f"/api/v1/babies/{baby_id}/measurements/{mid}", expect_status=404)

    def test_create_measurement_date_only_stores_noon_utc(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            created = self.create_measurement(baby_id, weight_kg=4.0, recorded_at="2026-03-15")
            assert created.recorded_at.isoformat().startswith("2026-03-15T12:00:00")

    def test_update_measurement_date_only_and_explicit_time(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_measurement(
                baby_id, weight_kg=4.0, recorded_at="2026-03-01T10:00:00Z"
            ).id
            date_only = self.http.patch(
                f"/api/v1/babies/{baby_id}/measurements/{mid}", json={"recorded_at": "2026-04-02"}
            ).parse(MeasurementOut)
            assert date_only.recorded_at.isoformat().startswith("2026-04-02T12:00:00")
            with_time = self.http.patch(
                f"/api/v1/babies/{baby_id}/measurements/{mid}",
                json={"recorded_at": "2026-04-02T18:45:00Z"},
            ).parse(MeasurementOut)
            assert with_time.recorded_at.isoformat().startswith("2026-04-02T18:45:00")

    def test_update_measurement_rejects_empty_weight_and_height(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            mid = self.create_measurement(baby_id, weight_kg=3.8).id
            bad = self.http.patch(
                f"/api/v1/babies/{baby_id}/measurements/{mid}",
                json={"weight_kg": None, "height_cm": None},
                expect_status=400,
            )
            assert "weight_kg" in str(bad.parse(ErrorBody).detail)

    def test_measurement_and_event_accept_explicit_recorded_at(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123") as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            stamped = "2026-02-01T08:30:00Z"
            event = self.log_care_event(baby_id, "pee", recorded_at=stamped)
            assert event.recorded_at.isoformat().startswith("2026-02-01T08:30:00")
            measurement = self.create_measurement(baby_id, weight_kg=4.1, recorded_at=stamped)
            assert measurement.recorded_at.isoformat().startswith("2026-02-01T08:30:00")


class TestAvatarApi(BabiesTestCase):
    def test_baby_without_avatar(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            listed = self.http.get("/api/v1/babies").parse_list(BabyOut)
            assert listed[0].avatar_url is None
            self.http.get(f"/api/v1/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_upload_get_replace_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            body = self.upload_baby_avatar(baby_id)
            assert body.avatar_url is not None
            assert body.avatar_url.startswith(f"/api/v1/babies/{baby_id}/avatar?v=")
            content = self.http.get(body.avatar_url)
            assert content.raw.content == PNG_1X1
            assert "image/png" in content.headers.get("content-type", "")
            disposition = content.headers.get("content-disposition", "")
            assert disposition.startswith("inline")
            rejected = self.http.put(
                f"/api/v1/babies/{baby_id}/avatar",
                files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
                expect_status=400,
            )
            assert "JPEG" in str(rejected.parse(ErrorBody).detail)
            empty = self.http.post(
                f"/api/v1/babies/{baby_id}/avatar",
                files={"file": ("empty.png", BytesIO(b""), "image/png")},
                expect_status=400,
            )
            assert "Empty" in str(empty.parse(ErrorBody).detail)
            self.http.put(
                f"/api/v1/babies/{baby_id}/avatar",
                files={
                    "file": (
                        "huge.png",
                        BytesIO(b"x" * (5 * 1024 * 1024 + 1)),
                        "image/png",
                    )
                },
                expect_status=413,
            )
            replace = self.upload_baby_avatar(baby_id, filename="avatar2.png", method="POST")
            assert replace.avatar_url is not None
            assert replace.avatar_url.startswith(f"/api/v1/babies/{baby_id}/avatar?v=")
            deleted = self.http.delete(f"/api/v1/babies/{baby_id}/avatar").parse(BabyOut)
            assert deleted.avatar_url is None
            self.http.get(f"/api/v1/babies/{baby_id}/avatar", expect_status=404)

    def test_baby_avatar_accepts_jpg_alias_and_sniffs_missing_type(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            jpg_alias = self.upload_baby_avatar(
                baby_id, filename="avatar.jpg", content_type="image/jpg", method="POST"
            )
            assert jpg_alias.avatar_url is not None
            assert jpg_alias.avatar_url.startswith(f"/api/v1/babies/{baby_id}/avatar?v=")
            sniffed = self.http.post(
                f"/api/v1/babies/{baby_id}/avatar",
                files={"file": ("avatar.png", BytesIO(PNG_1X1), "")},
            ).parse(BabyOut)
            assert sniffed.avatar_url is not None
            content = self.http.get(sniffed.avatar_url)
            assert content.raw.content == PNG_1X1
            assert "image/png" in content.headers.get("content-type", "")
