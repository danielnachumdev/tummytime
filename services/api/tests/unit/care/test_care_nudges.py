"""Care nudge prefs + in-app listing (fictional demo data)."""

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.care_nudges import collect_active_nudges, nudge_prefs
from tummytime.models import User
from tummytime.schemas import CareNudgesOut, UserOut


class TestCareNudges(CareTestCase):
    def test_nudge_prefs_default_off(self) -> None:
        user = User(
            email="x@example.com", display_name="X", password_hash="x", preferences_json="{}"
        )
        prefs = nudge_prefs(user)
        assert prefs["nudges_enabled"] is False

    def test_me_nudges_respects_prefs_and_gaps(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "feed_left", recorded_at=old)
            assert self.http.get("/api/me/nudges").parse(CareNudgesOut).nudges == []
            patched = self.http.patch(
                "/api/me/preferences",
                json={
                    "nudges_enabled": True,
                    "nudges_in_app": True,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": False,
                    "nudge_measurement_gap": False,
                },
            ).parse(UserOut)
            assert patched.preferences.nudges_enabled is True
            nudges = self.http.get("/api/me/nudges").parse(CareNudgesOut).nudges
            assert len(nudges) == 1
            assert nudges[0].kind == "feed_gap"
            assert "No feed logged" in nudges[0].body

    def test_collect_active_skips_when_master_off(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch, with_baby=False):
            db = self.open_db()
            try:
                prefs = {
                    "nudges_enabled": False,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": True,
                    "nudge_measurement_gap": True,
                }
                assert collect_active_nudges(db, family_id=1, prefs=prefs) == []
            finally:
                db.close()
