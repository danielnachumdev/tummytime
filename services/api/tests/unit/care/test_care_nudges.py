"""Care nudge prefs + in-app listing (fictional demo data)."""

from datetime import UTC, date, datetime, timedelta

from tests.unit.base import ApiTestCase
from tummytime.care_nudges import collect_active_nudges, nudge_prefs
from tummytime.models import User


class TestCareNudges(ApiTestCase):
    def test_nudge_prefs_default_off(self) -> None:
        user = User(
            email="x@example.com", display_name="X", password_hash="x", preferences_json="{}"
        )
        prefs = nudge_prefs(user)
        assert prefs["nudges_enabled"] is False

    def test_me_nudges_respects_prefs_and_gaps(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(self.client)
        baby_id = self.http.post(
            "/api/babies", json={"name": "Demo Baby", "birth_date": date.today().isoformat()}
        ).json()["id"]
        old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
        self.http.post(
            f"/api/babies/{baby_id}/events", json={"kind": "feed_left", "recorded_at": old}
        )
        assert self.http.get("/api/me/nudges").json()["nudges"] == []
        patched = self.http.patch(
            "/api/me/preferences",
            json={
                "nudges_enabled": True,
                "nudges_in_app": True,
                "nudge_feed_gap": True,
                "nudge_diaper_gap": False,
                "nudge_measurement_gap": False,
            },
        ).json()
        assert patched["preferences"]["nudges_enabled"] is True
        nudges = self.http.get("/api/me/nudges").json()["nudges"]
        assert len(nudges) == 1
        assert nudges[0]["kind"] == "feed_gap"
        assert "No feed logged" in nudges[0]["body"]

    def test_collect_active_skips_when_master_off(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.register_parent(self.client)
        from tummytime.db import database

        db = database.session()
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
