from datetime import UTC, date, datetime

from tests.unit.base import ApiTestCase


class TestBirthStatsAndRecordedAt(ApiTestCase):
    def boot_registered(self, tmp_path, monkeypatch):
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client, password="password123")
        return client

    def test_create_baby_with_birth_stats_seeds_measurement(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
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
        ).json()
        assert payload["birth_weight_kg"] == 3.2
        assert payload["birth_height_cm"] == 49.5
        baby_id = payload["id"]
        rows = self.http.get(f"/api/babies/{baby_id}/measurements").json()
        assert len(rows) == 1
        row = rows[0]
        assert row["weight_kg"] == 3.2
        assert row["height_cm"] == 49.5
        recorded = datetime.fromisoformat(row["recorded_at"])
        if recorded.tzinfo is None:
            recorded = recorded.replace(tzinfo=UTC)
        assert recorded.astimezone(UTC) == datetime(2026, 1, 15, 12, 0, 0, tzinfo=UTC)

    def test_create_baby_without_birth_stats_skips_measurement(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        baby = self.http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()
        baby_id = baby["id"]
        assert baby["birth_weight_kg"] is None
        measurements = self.http.get(f"/api/babies/{baby_id}/measurements").json()
        assert measurements == []

    def test_measurement_and_event_accept_explicit_recorded_at(self, tmp_path, monkeypatch) -> None:
        self.boot_registered(tmp_path, monkeypatch)
        baby_id = self.http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()["id"]
        stamped = "2026-02-01T08:30:00Z"
        event = self.http.post(
            f"/api/babies/{baby_id}/events", json={"kind": "pee", "recorded_at": stamped}
        ).json()
        assert event["recorded_at"].startswith("2026-02-01T08:30:00")
        measurement = self.http.post(
            f"/api/babies/{baby_id}/measurements", json={"weight_kg": 4.1, "recorded_at": stamped}
        ).json()
        assert measurement["recorded_at"].startswith("2026-02-01T08:30:00")
