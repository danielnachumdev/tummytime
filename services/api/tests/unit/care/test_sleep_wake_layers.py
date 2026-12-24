"""Bath and feeding end sleep, and paired diapers count as one change."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent, SleepTimer
from tummytime.schemas import CareEventOut, CareStatsOut, SleepTimerOut, SleepTimerStatusOut
from tummytime.services.care.sleep_totals import window_start_at


class TestSleepWakeApi(CareTestCase):
    def test_feed_stops_sleep_timer_and_delete_restores_it(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            started = datetime.now(UTC) - timedelta(minutes=12)
            timer = self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": started.isoformat()},
            ).parse(SleepTimerOut)
            assert timer.sleep_event_id is not None
            feed = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={
                    "kind": "feed_left",
                    "recorded_at": (started + timedelta(minutes=8)).isoformat(),
                },
            ).parse(CareEventOut)
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None
            events = self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)
            sleep = next(row for row in events if row.id == timer.sleep_event_id)
            assert sleep.duration_seconds is not None
            assert 7 * 60 <= sleep.duration_seconds <= 9 * 60
            stats = self.http.get(f"/api/v1/babies/{baby_id}/stats", params={"window": "7d"}).parse(
                CareStatsOut
            )
            assert stats.sleep_duration_seconds < 11 * 60
            assert stats.awake_seconds > 0
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{feed.id}")
            restored = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert restored.timer is not None
            events = self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(CareEventOut)
            reopened = next(row for row in events if row.id == timer.sleep_event_id)
            assert reopened.duration_seconds is None
            self.assert_row_count(SleepTimer, 1, baby_id=baby_id)

    def test_bath_before_sleep_leaves_the_timer_running(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            started = datetime.now(UTC) - timedelta(minutes=6)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": started.isoformat()},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={
                    "kind": "bath",
                    "recorded_at": (started - timedelta(minutes=2)).isoformat(),
                },
            )
            status = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert status.timer is not None

    def test_feed_timer_start_and_cancel_restore_sleep(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.patch("/api/v1/family/preferences", json={"feed_logging": "timer"})
            started = datetime.now(UTC) - timedelta(minutes=9)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": started.isoformat()},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_bottle"},
            )
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None
            self.http.post(f"/api/v1/babies/{baby_id}/feed-timer/cancel")
            restored = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert restored.timer is not None

    def test_csv_import_stops_a_running_sleep(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            started = datetime.now(UTC) - timedelta(minutes=10)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": started.isoformat()},
            )
            feed_at = (started + timedelta(minutes=4)).isoformat().replace("+00:00", "Z")
            result = self.import_events_csv(
                baby_id,
                f"recorded_at,kind\n{feed_at},solids\n",
            )
            assert result.created == 1
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None
            self.assert_row_count(CareEvent, 1, baby_id=baby_id, kind="solids")
            self.assert_row_count(CareEvent, 0, baby_id=baby_id, kind="wakeup")

    def test_explicit_wakeup_stays_closed_after_feed_delete(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            started = datetime.now(UTC) - timedelta(minutes=8)
            ended = started + timedelta(minutes=5)
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/start",
                json={"started_at": started.isoformat()},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/sleep-timer/stop",
                json={"ended_at": ended.isoformat()},
            )
            feed = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_right", "recorded_at": ended.isoformat()},
            ).parse(CareEventOut)
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{feed.id}")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/sleep-timer").parse(
                SleepTimerStatusOut
            )
            assert empty.timer is None

    def test_paired_diapers_and_unchanged_kind_counts(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            now = datetime.now(UTC)
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "pee", "recorded_at": (now - timedelta(minutes=4)).isoformat()},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "poop", "recorded_at": (now - timedelta(minutes=2)).isoformat()},
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "pee", "recorded_at": (now - timedelta(hours=2)).isoformat()},
            )
            stats = self.http.get(f"/api/v1/babies/{baby_id}/stats", params={"window": "7d"}).parse(
                CareStatsOut
            )
            assert stats.counts["pee"] == 2
            assert stats.counts["poop"] == 1
            assert stats.diaper_changes == 2

    def test_today_stats_clip_overnight_sleep_to_local_midnight(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            offset = -120
            now = datetime.now(UTC)
            _name, start = window_start_at("today", now, offset)
            span = (now - start).total_seconds()
            assert span > 5
            sleep_start = start - timedelta(hours=2)
            wake = start + timedelta(seconds=max(1, int(span // 2)))
            duration = int((wake - sleep_start).total_seconds())
            self.log_care_event(
                baby_id,
                "sleep",
                recorded_at=sleep_start.isoformat(),
                duration_seconds=duration,
            )
            self.log_care_event(baby_id, "wakeup", recorded_at=wake.isoformat())
            stats = self.http.get(
                f"/api/v1/babies/{baby_id}/stats",
                params={"window": "today", "tz_offset_minutes": offset},
            ).parse(CareStatsOut)
            expected_sleep = int((wake - start).total_seconds())
            assert abs(stats.sleep_duration_seconds - expected_sleep) <= 2
            elapsed = int((datetime.now(UTC) - start).total_seconds())
            assert abs(stats.awake_seconds - (elapsed - stats.sleep_duration_seconds)) <= 2
            utc_stats = self.http.get(
                f"/api/v1/babies/{baby_id}/stats",
                params={"window": "today", "tz_offset_minutes": 0},
            ).parse(CareStatsOut)
            utc_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
            if start < utc_start:
                assert stats.sleep_duration_seconds > utc_stats.sleep_duration_seconds
