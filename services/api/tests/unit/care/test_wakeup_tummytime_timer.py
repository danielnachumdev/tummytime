"""Wakeup/tummytime care kinds and shared family tummytime timer."""

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.models import TummytimeTimer
from tummytime.schemas import (
    CareEventOut,
    CareEventUpdate,
    CareStatsOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
)


class TestWakeupTummytimeTimer(CareTestCase):
    def test_wakeup_and_tummytime_crud(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="owner@example.com",
            password="password123",
            display_name="Owner Parent",
            family_name="Timer Demo Family",
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            wakeup = self.log_care_event(baby_id, "wakeup")
            wakeup_id = wakeup.id
            assert wakeup.kind == "wakeup"
            tummy = self.log_care_event(baby_id, "tummytime", duration_seconds=120, notes="mat")
            tummy_id = tummy.id
            assert tummy.duration_seconds == 120
            patched = self.http.patch(
                f"/api/babies/{baby_id}/events/{tummy_id}",
                json=CareEventUpdate(duration_seconds=180, notes="mat longer"),
            ).parse(CareEventOut)
            assert patched.duration_seconds == 180
            assert patched.notes == "mat longer"
            body = self.http.get(f"/api/babies/{baby_id}/stats").parse(CareStatsOut)
            assert body.counts["wakeup"] >= 1
            assert body.counts["tummytime"] >= 1
            assert body.last_by_kind["wakeup"] is not None
            assert body.last_by_kind["tummytime"] is not None
            self.http.delete(f"/api/babies/{baby_id}/events/{wakeup_id}")
            self.http.delete(f"/api/babies/{baby_id}/events/{tummy_id}")

    def test_tummytime_timer_start_stop_and_shared(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="owner@example.com",
            password="password123",
            display_name="Owner Parent",
            family_name="Timer Demo Family",
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            assert (
                self.http.get(f"/api/babies/{baby_id}/tummytime-timer")
                .parse(TummytimeTimerStatusOut)
                .timer
                is None
            )
            started = self.http.post(
                f"/api/babies/{baby_id}/tummytime-timer/start",
                json=TummytimeTimerStart(),
            ).parse(TummytimeTimerOut)
            assert started.baby_id == baby_id
            assert started.started_by_display_name == "Owner Parent"
            self.http.post(
                f"/api/babies/{baby_id}/tummytime-timer/start",
                json=TummytimeTimerStart(),
                expect_status=409,
            )
            invite = self.create_invite()
            (coparent, _) = self.accept_invite(
                token=invite.token,
                email="coparent@example.com",
                password="password123",
                display_name="Co Parent",
            )
            coparent_http = self.http_for(coparent)
            seen = coparent_http.get(f"/api/babies/{baby_id}/tummytime-timer").parse(
                TummytimeTimerStatusOut
            )
            timer = seen.timer
            assert timer is not None
            assert timer.started_by_user_id == started.started_by_user_id
            db = self.open_db()
            try:
                row = db.query(TummytimeTimer).filter(TummytimeTimer.baby_id == baby_id).one()
                row.started_at = datetime.now(UTC) - timedelta(seconds=95)
                db.commit()
            finally:
                db.close()
            event = coparent_http.post(f"/api/babies/{baby_id}/tummytime-timer/stop").parse(
                CareEventOut
            )
            assert event.kind == "tummytime"
            assert event.duration_seconds is not None
            assert event.duration_seconds >= 90
            assert event.reporter_display_name == "Co Parent"
            assert (
                self.http.get(f"/api/babies/{baby_id}/tummytime-timer")
                .parse(TummytimeTimerStatusOut)
                .timer
                is None
            )
            self.http.post(f"/api/babies/{baby_id}/tummytime-timer/stop", expect_status=404)
            event_id = event.id
            updated = self.http.patch(
                f"/api/babies/{baby_id}/events/{event_id}",
                json=CareEventUpdate(duration_seconds=100, notes="edited"),
            ).parse(CareEventOut)
            assert updated.duration_seconds == 100
            self.http.delete(f"/api/babies/{baby_id}/events/{event_id}")

    def test_wakeup_csv_import(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="owner@example.com",
            password="password123",
            display_name="Owner Parent",
            family_name="Timer Demo Family",
        ) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            csv_body = "recorded_at,kind,duration_seconds,notes\n2026-03-01T08:00:00Z,wakeup,,morning\n2026-03-01T08:15:00Z,tummytime,300,mat\n"
            result = self.import_events_csv(baby_id, csv_body)
            assert result.created == 2
            assert result.errors == []
            kinds = {
                e.kind
                for e in self.http.get(f"/api/babies/{baby_id}/events").parse_list(CareEventOut)
            }
            assert "wakeup" in kinds
            assert "tummytime" in kinds
