"""Feed timer — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent, FeedTimer
from tummytime.schemas import CareEventOut, FeedTimerOut, FeedTimerStatusOut


def _enable_timer(http) -> None:
    http.patch("/api/v1/family/preferences", json={"feed_logging": "timer"})


class TestFeedTimerDb(CareTestCase):
    def test_start_requires_timer_mode_and_stop_writes_duration(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_left"},
                expect_status=409,
            )
            _enable_timer(self.http)
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_left"},
            )
            self.assert_row_count(FeedTimer, 1, baby_id=baby_id)
            self.assert_row_count(CareEvent, 1, baby_id=baby_id, kind="feed_left")
            stopped = self.http.post(f"/api/v1/babies/{baby_id}/feed-timer/stop").parse(
                CareEventOut
            )
            assert stopped.kind == "feed_left"
            assert stopped.duration_seconds is not None
            self.assert_row_count(FeedTimer, 0, baby_id=baby_id)


class TestFeedTimerAuthn(CareTestCase):
    def test_feed_timer_requires_auth(self, tmp_path, monkeypatch) -> None:
        self.boot_client(tmp_path, monkeypatch)
        self.assert_requires_auth("GET", "/api/v1/babies/1/feed-timer")
        self.assert_requires_auth(
            "POST", "/api/v1/babies/1/feed-timer/start", json={"kind": "feed_left"}
        )
        self.assert_requires_auth("POST", "/api/v1/babies/1/feed-timer/stop")
        self.assert_requires_auth("POST", "/api/v1/babies/1/feed-timer/cancel")


class TestFeedTimerAuthz(CareTestCase):
    def test_other_family_cannot_start_feed_timer(self, tmp_path, monkeypatch) -> None:
        with self.family_session(
            tmp_path,
            monkeypatch,
            email="feed-a@example.com",
            family_name="Feed A",
            display_name="Feed Parent A",
            baby_name="Feed Baby A",
        ) as fam:
            baby_a = fam.baby_id
            assert baby_a is not None
            _enable_timer(self.http)
            with self.other_family(email="feed-b@example.com"):
                self.assert_not_found(
                    self.http,
                    "POST",
                    f"/api/v1/babies/{baby_a}/feed-timer/start",
                    json={"kind": "feed_left"},
                )
            self.assert_row_count(FeedTimer, 0, baby_id=baby_a)


class TestFeedTimerApi(CareTestCase):
    def test_shared_feed_session_switch_stop_and_cancel(self, tmp_path, monkeypatch) -> None:
        with self.family_with_partner(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            _enable_timer(self.http)
            started = datetime.now(UTC) - timedelta(minutes=8)
            timer = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_left", "started_at": started.isoformat()},
            ).parse(FeedTimerOut)
            assert timer.kind == "feed_left"
            seen = self.partner_http.get(f"/api/v1/babies/{baby_id}/feed-timer").parse(
                FeedTimerStatusOut
            )
            assert seen.timer is not None
            switched = self.partner_http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_right"},
            ).parse(FeedTimerOut)
            assert switched.kind == "feed_right"
            left = next(
                row
                for row in self.http.get(f"/api/v1/babies/{baby_id}/events").parse_list(
                    CareEventOut
                )
                if row.kind == "feed_left"
            )
            assert (left.duration_seconds or 0) >= 7 * 60
            bottle = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_bottle"},
            ).parse(FeedTimerOut)
            assert bottle.kind == "feed_bottle"
            stopped = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/stop",
                json={"amount": 90, "amount_unit": "ml"},
            ).parse(CareEventOut)
            assert stopped.kind == "feed_bottle"
            assert stopped.amount == 90
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_left"},
            )
            self.http.post(f"/api/v1/babies/{baby_id}/feed-timer/cancel")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/feed-timer").parse(FeedTimerStatusOut)
            assert empty.timer is None

    def test_deleting_open_feed_event_clears_timer(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            _enable_timer(self.http)
            timer = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_bottle"},
            ).parse(FeedTimerOut)
            assert timer.feed_event_id is not None
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{timer.feed_event_id}")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/feed-timer").parse(FeedTimerStatusOut)
            assert empty.timer is None
