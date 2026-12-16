"""Core family register + care logging smoke test."""

from tests.unit.base import ApiTestCase


class TestFamilyFlow(ApiTestCase):
    def test_register_baby_and_log_events(self, tmp_path, monkeypatch) -> None:
        _client, res, baby_id = self.boot_registered_with_baby(
            tmp_path, monkeypatch, password="password123"
        )
        assert res["family_name"] == "Example Family"
        self.http.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_left"})
        self.http.post(f"/api/babies/{baby_id}/events", json={"kind": "feed_bottle"})
        self.http.post(
            f"/api/babies/{baby_id}/events", json={"kind": "sleep", "duration_seconds": 3600}
        )
        self.http.post(
            f"/api/babies/{baby_id}/events", json={"kind": "feed_formula"}, expect_status=422
        )

        stats = self.http.get(f"/api/babies/{baby_id}/stats").json()
        assert stats["counts"]["feed_left"] >= 1
        assert stats["counts"]["feed_bottle"] >= 1
        assert stats["counts"]["sleep"] >= 1

        measurement = self.http.post(
            f"/api/babies/{baby_id}/measurements", json={"weight_kg": 3.5, "height_cm": 50.0}
        ).json()
        assert measurement["weight_percentile"] is not None

        reminders = self.http.get("/api/reminders").json()
        kinds = {r["kind"] for r in reminders}
        assert "feed_gap" in kinds
        assert "daily_tip" in kinds

        self.http.post(
            "/api/tracks/external",
            json={
                "title": "Lullaby",
                "external_url": "https://open.spotify.com/track/demo",
            },
        )
        self.http.get("/api/push/vapid-public-key")
