from datetime import UTC, date, datetime

from tests.unit.babies.base import BabiesTestCase
from tummytime.schemas import BabyOut, MeasurementOut


class TestBirthStatsAndRecordedAt(BabiesTestCase):
    def test_create_baby_with_birth_stats_seeds_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123", with_baby=False):
            birth = date(2026, 1, 15)
            payload = self.http.post(
                "/api/babies",
                json={
                    "name": "Demo Baby",
                    "birth_date": birth.isoformat(),
                    "sex": "female",
                    "birth_weight_kg": 3.2,
                    "birth_height_cm": 49.5,
                },
            ).parse(BabyOut)
            assert payload.birth_weight_kg == 3.2
            assert payload.birth_height_cm == 49.5
            baby_id = payload.id
            rows = self.http.get(f"/api/babies/{baby_id}/measurements").parse_list(MeasurementOut)
            assert len(rows) == 1
            row = rows[0]
            assert row.weight_kg == 3.2
            assert row.height_cm == 49.5
            recorded = row.recorded_at
            if recorded.tzinfo is None:
                recorded = recorded.replace(tzinfo=UTC)
            assert recorded.astimezone(UTC) == datetime(2026, 1, 15, 12, 0, 0, tzinfo=UTC)

    def test_create_baby_without_birth_stats_skips_measurement(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123", with_baby=False):
            baby = self.http.post(
                "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
            ).parse(BabyOut)
            baby_id = baby.id
            assert baby.birth_weight_kg is None
            measurements = self.http.get(f"/api/babies/{baby_id}/measurements").parse_list(
                MeasurementOut
            )
            assert measurements == []

    def test_measurement_and_event_accept_explicit_recorded_at(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123") as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            stamped = "2026-02-01T08:30:00Z"
            event = self.log_care_event(baby_id, "pee", recorded_at=stamped)
            assert event.recorded_at.isoformat().startswith("2026-02-01T08:30:00")
            measurement = self.create_measurement(baby_id, weight_kg=4.1, recorded_at=stamped)
            assert measurement.recorded_at.isoformat().startswith("2026-02-01T08:30:00")
