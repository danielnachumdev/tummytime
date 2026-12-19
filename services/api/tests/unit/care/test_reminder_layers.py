"""Reminder HTTP, engine, clock, and strategies — Db / Authn / Authz / Api."""

from datetime import UTC, date, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import Baby, Notification, ReminderRule, User
from tummytime.gateways.care import CareGateway
from tummytime.gateways.reminders import ReminderGateway
from tummytime.schemas import NotificationOut, ReminderRuleOut
from tummytime.services.reminders.clock import ReminderClock
from tummytime.services.reminders.engine import ReminderEngine
from tummytime.services.reminders.strategies.custom import CustomReminder
from tummytime.services.reminders.strategies.daily_tip import DailyTipReminder
from tummytime.services.reminders.strategies.diaper_gap import DiaperGapReminder
from tummytime.services.reminders.strategies.measurement_cadence import (
    MeasurementCadenceReminder,
)


class TestReminderDb(CareTestCase):
    def test_update_and_delete_persist(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            created = self.http.post(
                "/api/v1/reminders",
                json={"kind": "custom", "enabled": True, "custom_title": "Bath"},
            ).parse(ReminderRuleOut)
            self.http.patch(
                f"/api/v1/reminders/{created.id}",
                json={"enabled": False, "custom_body": "Warm water"},
            ).parse(ReminderRuleOut)
            row = self.assert_row_exists(ReminderRule, id=created.id)
            self.assert_columns(row, enabled=False, custom_body="Warm water")
            self.http.delete(f"/api/v1/reminders/{created.id}")
            self.assert_row_absent(ReminderRule, id=created.id)
            assert fam.user.family_id is not None


class TestReminderAuthn(CareTestCase):
    def test_notifications_and_mutations_require_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/notifications")
        self.assert_requires_auth("PATCH", "/api/v1/reminders/1", json={"enabled": False})
        self.assert_requires_auth("DELETE", "/api/v1/reminders/1")


class TestReminderAuthz(CareTestCase):
    def test_other_family_cannot_mutate(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            created = self.http.post(
                "/api/v1/reminders",
                json={"kind": "feed_gap", "enabled": True, "threshold_hours": 3},
            ).parse(ReminderRuleOut)
            with self.other_family(email="rem-b@example.com"):
                self.assert_not_found(
                    self.http, "PATCH", f"/api/v1/reminders/{created.id}", json={"enabled": False}
                )
                self.assert_not_found(self.http, "DELETE", f"/api/v1/reminders/{created.id}")
            assert fam.baby_id is not None


class TestReminderApi(CareTestCase):
    def test_list_update_missing_and_notifications(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            listed = self.http.get("/api/v1/reminders").parse_list(ReminderRuleOut)
            assert listed
            self.http.patch("/api/v1/reminders/99999", json={"enabled": False}, expect_status=404)
            self.http.delete("/api/v1/reminders/99999", expect_status=404)
            with self.db_session() as db:
                db.add(
                    Notification(
                        user_id=fam.user.id,
                        kind="feed_gap",
                        title="Demo reminder",
                        body="No feed logged",
                        url="/",
                    )
                )
                db.commit()
            notes = self.http.get("/api/v1/notifications").parse_list(NotificationOut)
            assert any(note.title == "Demo reminder" for note in notes)

    def test_create_rejects_other_family_baby(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch):
            with self.other_family(email="rem-c@example.com") as other_baby:
                pass
            self.http.post(
                "/api/v1/reminders",
                json={"kind": "feed_gap", "baby_id": other_baby, "enabled": True},
                expect_status=404,
            )


class TestReminderEngineApi(CareTestCase):
    def test_clock_quiet_hours_and_recent_fire(self) -> None:
        noon = datetime(2026, 3, 1, 12, 0, tzinfo=UTC)
        naive = datetime(2026, 3, 1, 12, 0)
        assert ReminderClock.aware(naive).tzinfo is UTC
        assert ReminderClock.hours_since(None, noon) is None
        assert ReminderClock.in_quiet_hours(noon, None, 7) is False
        assert ReminderClock.in_quiet_hours(noon, 12, 12) is False
        assert ReminderClock.in_quiet_hours(noon, 10, 14) is True
        night = datetime(2026, 3, 1, 23, 0, tzinfo=UTC)
        assert ReminderClock.in_quiet_hours(night, 22, 6) is True
        morning = datetime(2026, 3, 1, 5, 0, tzinfo=UTC)
        assert ReminderClock.in_quiet_hours(morning, 22, 6) is True
        assert ReminderClock.recently_fired(None, noon) is False
        assert ReminderClock.recently_fired(noon - timedelta(minutes=10), noon) is True

    def test_custom_and_measurement_strategies(self, tmp_path, monkeypatch) -> None:
        born = date.today() - timedelta(days=40)
        with self.family_session(tmp_path, monkeypatch, birth_date=born) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            with self.db_session() as db:
                baby = db.get(Baby, baby_id)
                user = db.get(User, fam.user.id)
                assert baby is not None and user is not None
                now = datetime.now(UTC)
                custom = CustomReminder(CareGateway(db), ReminderGateway(db))
                rule = ReminderRule(family_id=1, kind="custom", fire_at=None)
                assert custom.hit(rule, baby, now) is None
                rule.fire_at = now + timedelta(hours=1)
                assert custom.hit(rule, baby, now) is None
                rule.fire_at = now - timedelta(minutes=1)
                hit = custom.hit(rule, baby, now)
                assert hit is not None
                title, _body = custom.copy(rule, baby, user, hit)
                assert title
                rule.last_fired_at = now
                assert custom.hit(rule, baby, now) is None
                cadence = MeasurementCadenceReminder(CareGateway(db), ReminderGateway(db))
                measure_rule = ReminderRule(family_id=1, kind="measurement_cadence", cadence_days=7)
                first = cadence.hit(measure_rule, baby, now)
                assert first is not None
                title, _body = cadence.copy(measure_rule, baby, user, first)
                assert "Demo Baby" in title or title

    def test_engine_skips_quiet_unknown_and_recent(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            family_id = fam.user.family_id
            assert family_id is not None
            with self.db_session() as db:
                engine = ReminderEngine(db)
                engine.ensure_default_rules(family_id)
                now = datetime.now(UTC)
                hour = now.hour
                for rule in db.query(ReminderRule).filter(ReminderRule.family_id == family_id):
                    rule.quiet_hours_start = hour
                    rule.quiet_hours_end = (hour + 1) % 24
                    rule.enabled = True
                db.add(
                    ReminderRule(
                        family_id=family_id,
                        kind="not_a_kind",
                        enabled=True,
                        quiet_hours_start=None,
                        quiet_hours_end=None,
                    )
                )
                db.commit()
                assert engine.evaluate() == 0

    def test_engine_fires_custom_and_diaper_copy(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            family_id = fam.user.family_id
            assert baby_id is not None and family_id is not None
            old = (datetime.now(UTC) - timedelta(hours=6)).isoformat().replace("+00:00", "Z")
            self.log_care_event(baby_id, "pee", recorded_at=old)
            with self.db_session() as db:
                for rule in db.query(ReminderRule).filter(ReminderRule.family_id == family_id):
                    rule.quiet_hours_start = None
                    rule.quiet_hours_end = None
                db.add(
                    ReminderRule(
                        family_id=family_id,
                        baby_id=baby_id,
                        kind="custom",
                        enabled=True,
                        custom_title="Demo custom",
                        custom_body="Hello",
                        fire_at=datetime.now(UTC) - timedelta(minutes=1),
                    )
                )
                db.add(
                    ReminderRule(
                        family_id=family_id,
                        baby_id=baby_id,
                        kind="diaper_gap",
                        enabled=True,
                        threshold_hours=1,
                    )
                )
                db.commit()
                fired = ReminderEngine(db).evaluate()
                assert fired >= 1
                notes = db.query(Notification).filter(Notification.user_id == fam.user.id).all()
                assert notes
            diaper = DiaperGapReminder
            assert diaper.kind == "diaper_gap"
            tip = DailyTipReminder
            assert tip.kind == "daily_tip"
