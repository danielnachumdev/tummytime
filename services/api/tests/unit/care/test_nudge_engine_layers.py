"""Care-nudge prefs, strategies, and push evaluation."""

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import Notification, ReminderRule, User
from tummytime.schemas import CareNudgesOut
from tummytime.services.care_nudges.prefs import CareNudgePrefs
from tummytime.services.care_nudges.service import CareNudgeService


class TestNudgeEngineDb(CareTestCase):
    def test_evaluate_persists_notification_and_cooldown(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            old = (datetime.now(UTC) - timedelta(hours=6)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "feed_left", recorded_at=old)
            self.http.patch(
                "/api/v1/me/preferences",
                json={
                    "nudges_enabled": True,
                    "nudges_push": True,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": False,
                    "nudge_measurement_gap": False,
                },
            )
            with self.db_session() as db:
                for rule in db.query(ReminderRule).filter(
                    ReminderRule.family_id == fam.user.family_id
                ):
                    rule.quiet_hours_start = None
                    rule.quiet_hours_end = None
                db.commit()
                fired = CareNudgeService(db).evaluate()
                assert fired >= 1
                notes = db.query(Notification).filter(Notification.user_id == fam.user.id).all()
                assert any(note.kind == "care_nudge" for note in notes)
                again = CareNudgeService(db).evaluate()
                assert again == 0


class TestNudgeEngineApi(CareTestCase):
    def test_prefs_invalid_json_and_cooldown_edges(self) -> None:
        user = User(
            email="nudge@example.com",
            display_name="Nudge",
            password_hash="x",
            preferences_json="{not-json",
        )
        assert CareNudgePrefs.raw(user) == {}
        user.preferences_json = "[]"
        assert CareNudgePrefs.raw(user) == {}
        now = datetime.now(UTC)
        assert CareNudgePrefs.cooling_down(None, now) is False
        assert CareNudgePrefs.cooling_down("not-a-date", now) is False
        assert CareNudgePrefs.cooling_down(CareNudgePrefs.stamp(now), now) is True
        naive = datetime(2026, 1, 1, 12, 0)
        assert CareNudgePrefs.aware(naive).tzinfo is UTC
        assert CareNudgePrefs.last_map({"nudge_last": "nope"}) == {}
        assert CareNudgePrefs.flag({"nudges_enabled": None}, "nudges_enabled", False) is False

    def test_diaper_and_measurement_nudges(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            old = (datetime.now(UTC) - timedelta(hours=8)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "pee", recorded_at=old)
            stale = (datetime.now(UTC) - timedelta(days=20)).date().isoformat()
            self.http.post(
                f"/api/v1/babies/{baby_id}/measurements",
                json={"weight_kg": 4.2, "recorded_at": stale},
            )
            self.http.patch(
                "/api/v1/me/preferences",
                json={
                    "locale": "en",
                    "nudges_enabled": True,
                    "nudges_in_app": True,
                    "nudge_feed_gap": False,
                    "nudge_diaper_gap": True,
                    "nudge_measurement_gap": True,
                },
            )
            nudges = self.http.get("/api/v1/me/nudges").parse(CareNudgesOut).nudges
            kinds = {row.kind for row in nudges}
            assert "diaper_gap" in kinds
            assert "measurement_gap" in kinds
            with self.db_session() as db:
                user = db.get(User, fam.user.id)
                assert user is not None
                user.preferences_json = (
                    '{"nudges_enabled": true, "nudges_push": false, "nudge_feed_gap": true}'
                )
                db.commit()
                assert CareNudgeService(db).evaluate() == 0
