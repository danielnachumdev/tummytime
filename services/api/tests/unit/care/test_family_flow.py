"""Core family register + care logging smoke test."""

from tests.unit.care.base import CareTestCase
from tummytime.schemas import CareStatsOut, MeasurementOut, ReminderRuleOut


class TestFamilyFlow(CareTestCase):
    def test_register_baby_and_log_events(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, password="password123") as fam:
            assert fam.user.family_name == "Example Family"
            baby_id = fam.baby_id
            assert baby_id is not None
            self.log_care_event(baby_id, "feed_left")
            self.log_care_event(baby_id, "feed_bottle")
            self.log_care_event(baby_id, "sleep", duration_seconds=3600)
            self.http.post(
                f"/api/babies/{baby_id}/events",
                json={"kind": "feed_formula"},
                expect_status=422,
            )

            stats = self.http.get(f"/api/babies/{baby_id}/stats").parse(CareStatsOut)
            assert stats.counts["feed_left"] >= 1
            assert stats.counts["feed_bottle"] >= 1
            assert stats.counts["sleep"] >= 1

            measurement = self.http.post(
                f"/api/babies/{baby_id}/measurements",
                json={"weight_kg": 3.5, "height_cm": 50.0},
            ).parse(MeasurementOut)
            assert measurement.weight_percentile is not None

            reminders = self.http.get("/api/reminders").parse_list(ReminderRuleOut)
            kinds = {r.kind for r in reminders}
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
