"""Feed timer — Db / Authn / Authz / Api layers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.db.models import CareEvent, FeedTimer
from tummytime.schemas import CareEventOut, FeedTimerOut, FeedTimerStatusOut


class TestFeedTimerDb(CareTestCase):
    def test_nursing_starts_without_a_family_mode_and_bottle_stays_a_timestamp(
        self, tmp_path, monkeypatch
    ) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_bottle"},
                expect_status=409,
            )
            self.assert_row_count(FeedTimer, 0, baby_id=baby_id)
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
            stopped = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/stop",
            ).parse(CareEventOut)
            assert stopped.kind == "feed_right"
            assert stopped.duration_seconds is not None
            self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_bottle"},
                expect_status=409,
            )
            self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_bottle"},
                expect_status=400,
            )
            bottle = self.http.post(
                f"/api/v1/babies/{baby_id}/events",
                json={"kind": "feed_bottle", "amount": 120, "amount_unit": "ml"},
            ).parse(CareEventOut)
            assert bottle.amount == 120
            assert bottle.duration_seconds is None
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
            timer = self.http.post(
                f"/api/v1/babies/{baby_id}/feed-timer/start",
                json={"kind": "feed_left"},
            ).parse(FeedTimerOut)
            assert timer.feed_event_id is not None
            self.http.delete(f"/api/v1/babies/{baby_id}/events/{timer.feed_event_id}")
            empty = self.http.get(f"/api/v1/babies/{baby_id}/feed-timer").parse(FeedTimerStatusOut)
            assert empty.timer is None
