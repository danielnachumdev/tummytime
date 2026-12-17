from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import ErrorBody, MeasurementOut, StatusOkOut


class TestMeasurementUpdateDelete(BabiesTestCase):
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
                f"/api/babies/{baby_id}/measurements/{mid}",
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
            rows = self.http.get(f"/api/babies/{baby_id}/measurements").parse_list(MeasurementOut)
            assert len(rows) == 1
            assert rows[0].weight_kg == 4.2
            deleted = self.http.delete(f"/api/babies/{baby_id}/measurements/{mid}").parse(
                StatusOkOut
            )
            assert deleted.status == "ok"
            after = self.http.get(f"/api/babies/{baby_id}/measurements").parse_list(MeasurementOut)
            assert after == []
            self.http.delete(f"/api/babies/{baby_id}/measurements/{mid}", expect_status=404)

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
                f"/api/babies/{baby_id}/measurements/{mid}", json={"recorded_at": "2026-04-02"}
            ).parse(MeasurementOut)
            assert date_only.recorded_at.isoformat().startswith("2026-04-02T12:00:00")
            with_time = self.http.patch(
                f"/api/babies/{baby_id}/measurements/{mid}",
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
                f"/api/babies/{baby_id}/measurements/{mid}",
                json={"weight_kg": None, "height_cm": None},
                expect_status=400,
            )
            assert "weight_kg" in str(bad.parse(ErrorBody).detail)

    def test_measurement_update_delete_cross_family_isolation(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="a@example.com",
            family_name="Family A",
            display_name="Parent A",
            baby_name="Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            mid = self.create_measurement(baby_a, weight_kg=3.5, height_cm=50.0).id
            with self.other_family() as baby_b:
                self.http.patch(
                    f"/api/babies/{baby_b}/measurements/{mid}",
                    json={"weight_kg": 9.9},
                    expect_status=404,
                )
                self.http.patch(
                    f"/api/babies/{baby_a}/measurements/{mid}",
                    json={"weight_kg": 9.9},
                    expect_status=404,
                )
                self.http.delete(f"/api/babies/{baby_a}/measurements/{mid}", expect_status=404)
            listed = self.http.get(f"/api/babies/{baby_a}/measurements").parse_list(MeasurementOut)
            assert len(listed) == 1
            assert listed[0].weight_kg == 3.5
