"""GET /babies/{id}/events from/to range, including overnight overlap."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from tests.unit.care.base import CareTestCase
from tummytime.schemas import CareEventOut


class TestEventRangeApi(CareTestCase):
    def test_range_returns_day_events_and_overnight_sleep(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            day = datetime(2026, 3, 15, tzinfo=UTC)
            self.log_care_event(
                baby_id, "pee", recorded_at=(day + timedelta(hours=9)).isoformat()
            )
            self.log_care_event(
                baby_id,
                "sleep",
                recorded_at=(day - timedelta(hours=2)).isoformat(),
                duration_seconds=4 * 3600,
            )
            self.log_care_event(
                baby_id, "poop", recorded_at=(day - timedelta(days=1, hours=1)).isoformat()
            )
            self.log_care_event(
                baby_id, "feed_bottle", recorded_at=(day + timedelta(days=1, hours=1)).isoformat()
            )
            rows = self.http.get(
                f"/api/v1/babies/{baby_id}/events",
                params={"from": day.isoformat(), "to": (day + timedelta(days=1)).isoformat()},
            ).parse_list(CareEventOut)
            kinds = sorted(row.kind for row in rows)
            assert kinds == ["pee", "sleep"]

    def test_range_rejects_inverted_bounds(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            self.http.get(
                f"/api/v1/babies/{baby_id}/events",
                params={
                    "from": "2026-03-16T00:00:00Z",
                    "to": "2026-03-15T00:00:00Z",
                },
                expect_status=400,
            )

    def test_unscoped_list_still_honors_limit(self, tmp_path, monkeypatch) -> None:
        with self.family_session(tmp_path, monkeypatch) as fam:
            baby_id = fam.baby_id
            assert baby_id is not None
            for hour in range(3):
                self.log_care_event(
                    baby_id,
                    "pee",
                    recorded_at=datetime(2026, 3, 15, hour, tzinfo=UTC).isoformat(),
                )
            rows = self.http.get(
                f"/api/v1/babies/{baby_id}/events",
                params={"limit": 1},
            ).parse_list(CareEventOut)
            assert len(rows) == 1
