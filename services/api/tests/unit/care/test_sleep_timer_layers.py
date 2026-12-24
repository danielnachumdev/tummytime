"""Sleep timer and sleep/awake totals — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent, SleepTimer
from tummytime.schemas import (
    CareEventOut,
    CareStatsOut,
    SleepTimerOut,
    SleepTimerStart,
    SleepTimerStatusOut,
    SleepTimerStop,
    SleepTimerStopOut,
)


class TestSleepTimerDb(CareTestCase):
    def test_start_persists_timer_and_sleep_event(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/start")
            self.assert_row_count(SleepTimer, 1, baby_id=baby_id)
            self.assert_row_count(CareEvent, 1, baby_id=baby_id, kind="sleep")
            self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/stop")
            self.assert_row_count(SleepTimer, 0, baby_id=baby_id)
            self.assert_row_count(CareEvent, 1, baby_id=baby_id, kind="wakeup")


class TestSleepTimerAuthn(CareTestCase):
    def test_sleep_timer_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/sleep-timer")
        self.assert_requires_auth("POST", "/api/v1/babies/1/sleep-timer/start")
        self.assert_requires_auth("POST", "/api/v1/babies/1/sleep-timer/stop")
        self.assert_requires_auth("POST", "/api/v1/babies/1/sleep-timer/cancel")


class TestSleepTimerAuthz(CareTestCase):
    def test_other_family_cannot_start_sleep_timer(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="sleep-a@example.com",
            family_name="Sleep A",
            display_name="Sleep Parent A",
            baby_name="Sleep Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            with self.other_family(email="sleep-b@example.com"):
                self.assert_not_found(
                    self.http, "POST", f"/api/v1/babies/{baby_a}/sleep-timer/start"
                )
            self.assert_row_count(SleepTimer, 0, baby_id=baby_a)


class TestSleepTimerApi(CareTestCase):
    def test_shared_sleep_session_backdate_stop_and_cancel(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            started = datetime.now(UTC) - timedelta(minutes=12)
            timer = self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json=SleepTimerStart(started_at=started),
            ).parse(SleepTimerOut)
            assert timer.sleep_event_id is not None
            seen = self.partner_http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert seen.timer is not None
            running = self.http.get(f"/api/v1/babies/{baby_id}/stats").parse(CareStatsOut)
            assert running.sleep_status == "asleep"
            assert running.sleep_status_since is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                expect_status=409,
            )
            ended = datetime.now(UTC) - timedelta(minutes=2)
            stopped = self.partner_http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/stop",
                json=SleepTimerStop(ended_at=ended),
            ).parse(SleepTimerStopOut)
            assert stopped.sleep.kind == "sleep"
            assert stopped.wakeup.kind == "wakeup"
            assert (stopped.sleep.duration_seconds or 0) >= 9 * 60
            stats = self.http.get(f"/api/v1/babies/{baby_id}/stats").parse(CareStatsOut)
            assert stats.sleep_duration_seconds >= 9 * 60
            assert stats.sleep_status == "awake"
            assert stats.sleep_status_since is not None
            assert stats.awake_seconds >= 0
            self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/start")
            self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/cancel")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None
            events = self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)
            assert all(row.kind != "sleep" or row.duration_seconds for row in events)

    def test_rejects_future_start_and_stop_without_timer(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            future = datetime.now(UTC) + timedelta(hours=2)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": future.isoformat()},
                expect_status=400,
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/stop",
                expect_status=404,
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/cancel",
                expect_status=404,
            )

    def test_deleting_open_sleep_event_clears_timer(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            timer = self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/start").parse(
                SleepTimerOut
            )
            assert timer.sleep_event_id is not None
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{timer.sleep_event_id}")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None

    def test_rejects_stale_start_and_wake_before_sleep(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            stale = datetime.now(UTC) - timedelta(hours=49)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": stale.isoformat()},
                expect_status=400,
            )
            timer = self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/start").parse(
                SleepTimerOut
            )
            too_early = timer.started_at - timedelta(minutes=5)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/stop",
                json={"ended_at": too_early.isoformat()},
                expect_status=400,
            )
            self.http.post(f"/api/v1/babies/{baby_id}/sleep-timer/cancel")
