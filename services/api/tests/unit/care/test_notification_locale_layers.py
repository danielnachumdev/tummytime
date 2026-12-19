"""Push and nudge copy follows the recipient locale."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import Notification, ReminderRule, Tip
from tummytime.schemas import CareEventCreate, CareNudgesOut, ReminderRuleOut, UserOut
from tummytime.services.reminders.engine import evaluate_reminders
from tummytime.utils.notification_copy.copy import NotificationCopy
from tummytime.utils.notification_copy.locale import UserLocale


class TestUserLocale(CareTestCase):
    def test_defaults_to_hebrew_when_unset(self) -> None:
        assert UserLocale.from_preferences_json("{}") == "he"
        assert UserLocale.from_preferences_json(None) == "he"
        assert UserLocale.normalize("en-US") == "en"
        assert UserLocale.normalize("he-IL") == "he"
        assert UserLocale.normalize("fr") == "he"

    def test_copy_catalogs_differ_by_locale(self) -> None:
        en_title, en_body = NotificationCopy.feed_gap_reminder(
            baby_name="Demo Baby", hours=3.5, locale="en"
        )
        he_title, he_body = NotificationCopy.feed_gap_reminder(
            baby_name="Demo Baby", hours=3.5, locale="he"
        )
        assert en_title != he_title
        assert "Feeding reminder" in en_title
        assert "תזכורת האכלה" in he_title
        assert "3.5" in en_body and "3.5" in he_body


class TestCareActivityLocaleDb(CareTestCase):
    def test_partner_activity_uses_recipient_locale(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch):
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="poop"),
            )
            with self.db_session() as db:
                note = (
                    db.query(Notification)
                    .filter(Notification.user_id == self.partner.id)
                    .one()
                )
                assert "קקי" in note.title
                assert "רשמו" in note.body
                assert "Parent One" in note.body

            patched = self.partner_http.patch(
                "/api/v1/me/preferences", json={"locale": "en"}
            ).parse(UserOut)
            assert patched.preferences.locale == "en"
            self.owner_http.post(
                f"/api/v1/babies/{self.baby_id}/events",
                json=CareEventCreate(kind="pee"),
            )
            with self.db_session() as db:
                notes = (
                    db.query(Notification)
                    .filter(
                        Notification.user_id == self.partner.id,
                        Notification.kind == "care_event_update",
                    )
                    .order_by(Notification.id.asc())
                    .all()
                )
                assert notes[-1].title.endswith("Pee")
                assert "logged a pee" in notes[-1].body


class TestReminderLocaleDb(CareTestCase):
    def test_feed_gap_and_daily_tip_follow_user_locale(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            monkeypatch.setattr("tummytime.services.push.webpush", lambda **kwargs: None)
            self._silence_quiet_hours_and_keep("daily_tip")
            with self.db_session() as db:
                fired = evaluate_reminders(db)
                assert fired >= 1
                note = (
                    db.query(Notification)
                    .filter(Notification.kind == "daily_tip")
                    .one()
                )
                tip = self._tip_for_newborn(db)
                assert note.title == tip.title_he
                assert note.body == tip.body_he

            self.http.patch("/api/v1/me/preferences", json={"locale": "en"})
            self._reset_rule_cooldown("daily_tip")
            with self.db_session() as db:
                evaluate_reminders(db)
                notes = (
                    db.query(Notification)
                    .filter(Notification.kind == "daily_tip")
                    .order_by(Notification.id.asc())
                    .all()
                )
                tip = self._tip_for_newborn(db)
                assert notes[-1].title == tip.title_en

            old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "feed_left", recorded_at=old)
            self._silence_quiet_hours_and_keep("feed_gap")
            with self.db_session() as db:
                evaluate_reminders(db)
                note = (
                    db.query(Notification)
                    .filter(Notification.kind == "feed_gap")
                    .order_by(Notification.id.desc())
                    .first()
                )
                assert note is not None
                assert "Feeding reminder" in note.title
                assert "Last feed was about" in note.body

            self.http.patch("/api/v1/me/preferences", json={"locale": "he"})
            self._reset_rule_cooldown("feed_gap")
            with self.db_session() as db:
                evaluate_reminders(db)
                note = (
                    db.query(Notification)
                    .filter(Notification.kind == "feed_gap")
                    .order_by(Notification.id.desc())
                    .first()
                )
                assert note is not None
                assert "תזכורת האכלה" in note.title
                assert "ההאכלה האחרונה" in note.body

    def _silence_quiet_hours_and_keep(self, kind: str) -> None:
        rules = self.http.get("/api/v1/reminders").parse_list(ReminderRuleOut)
        for rule in rules:
            self.http.patch(
                f"/api/v1/reminders/{rule.id}",
                json={
                    "enabled": rule.kind == kind,
                    "quiet_hours_start": 0,
                    "quiet_hours_end": 0,
                },
            )

    def _tip_for_newborn(self, db) -> Tip:
        tip = (
            db.query(Tip)
            .filter(Tip.days_from <= 0, Tip.days_to >= 0)
            .order_by(Tip.days_from.desc())
            .first()
        )
        assert tip is not None
        return tip

    def _reset_rule_cooldown(self, kind: str) -> None:
        with self.db_session() as db:
            rule = db.query(ReminderRule).filter(ReminderRule.kind == kind).one()
            rule.last_fired_at = None
            db.commit()


class TestNudgeLocaleApi(CareTestCase):
    def test_in_app_nudges_follow_locale(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            old = (datetime.now(UTC) - timedelta(hours=5)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "feed_left", recorded_at=old)
            self.http.patch(
                "/api/v1/me/preferences",
                json={
                    "nudges_enabled": True,
                    "nudges_in_app": True,
                    "nudge_feed_gap": True,
                    "nudge_diaper_gap": False,
                    "nudge_measurement_gap": False,
                },
            )
            he_nudges = self.http.get("/api/v1/me/nudges").parse(CareNudgesOut).nudges
            assert len(he_nudges) == 1
            assert "פער ברישום האכלה" in he_nudges[0].title
            assert "לא נרשמה האכלה" in he_nudges[0].body

            self.http.patch("/api/v1/me/preferences", json={"locale": "en"})
            en_nudges = self.http.get("/api/v1/me/nudges").parse(CareNudgesOut).nudges
            assert len(en_nudges) == 1
            assert "Feed log gap" in en_nudges[0].title
            assert "No feed logged" in en_nudges[0].body
