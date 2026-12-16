"""Core family register + care logging smoke test."""

from tests.helpers import ApiTestCase


class TestFamilyFlow(ApiTestCase):
    def test_register_baby_and_log_events(self, tmp_path, monkeypatch) -> None:
        client, res, baby_id = self.boot_registered_with_baby(
            tmp_path, monkeypatch, password="password123"
        )
        assert res["family_name"] == "Example Family"
        event = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_left"})
        assert event.status_code == 200, event.text
        bottle = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_bottle"})
        assert bottle.status_code == 200, bottle.text
        sleep = client.post(
            f"/api/babies/{baby_id}/events",
            json={"kind": "sleep", "duration_seconds": 3600},
        )
        assert sleep.status_code == 200, sleep.text
        bad = client.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_formula"})
        assert bad.status_code == 422

        stats = client.get(f"/api/babies/{baby_id}/stats")
        assert stats.status_code == 200
        assert stats.json()["counts"]["feed_left"] >= 1
        assert stats.json()["counts"]["feed_bottle"] >= 1
        assert stats.json()["counts"]["sleep"] >= 1

        measurement = client.post(
            f"/api/babies/{baby_id}/measurements",
            json={"weight_kg": 3.5, "height_cm": 50.0},
        )
        assert measurement.status_code == 200
        assert measurement.json()["weight_percentile"] is not None

        reminders = client.get("/api/reminders")
        assert reminders.status_code == 200
        kinds = {r["kind"] for r in reminders.json()}
        assert "feed_gap" in kinds
        assert "daily_tip" in kinds

        track = client.post(
            "/api/tracks/external",
            json={
                "title": "Lullaby",
                "external_url": "https://open.spotify.com/track/demo",
            },
        )
        assert track.status_code == 200
        vapid = client.get("/api/push/vapid-public-key")
        assert vapid.status_code == 200
