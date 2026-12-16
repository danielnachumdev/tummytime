"""Wrapped year-in-review aggregation + API tests (fictional demo data only)."""

from datetime import UTC, date, datetime, timedelta

from fastapi.testclient import TestClient

from tests.helpers import ApiTestCase
from tummytime.wrapped import (
    MIN_EVENTS_FOR_WRAPPED,
    YEAR_FALLBACK_THRESHOLD,
    CareEventRow,
    MeasurementRow,
    MilestoneRow,
    build_wrapped_report,
    local_parts,
)


def _create_baby(client: TestClient) -> int:
    baby = client.post(
        "/api/babies", json={"name": "Demo Baby", "birth_date": "2025-06-01", "sex": "female"}
    )
    assert baby.status_code == 200, baby.text
    return baby.json()["id"]


def _evt(
    kind: str,
    at: datetime,
    *,
    reporter_user_id: int = 1,
    reporter_display_name: str = "Parent One",
    duration_seconds: int | None = None,
) -> CareEventRow:
    return CareEventRow(
        kind=kind,
        recorded_at=at,
        duration_seconds=duration_seconds,
        reporter_user_id=reporter_user_id,
        reporter_display_name=reporter_display_name,
    )


class TestWrapped(ApiTestCase):
    def test_local_parts_applies_js_timezone_offset(self) -> None:
        utc = datetime(2026, 3, 15, 2, 30, tzinfo=UTC)
        (d, hour) = local_parts(utc, -120)
        assert d == date(2026, 3, 15)
        assert hour == 4

    def test_build_wrapped_counts_and_night_share(self) -> None:
        base = datetime(2026, 6, 1, 10, 0, tzinfo=UTC)
        events = [
            _evt("feed_left", base),
            _evt("feed_right", base + timedelta(hours=1)),
            _evt("feed_bottle", base + timedelta(hours=2)),
            _evt("pee", base + timedelta(hours=3)),
            _evt("poop", base + timedelta(hours=4)),
            _evt("sleep", base + timedelta(hours=5), duration_seconds=3600),
            _evt("feed_left", datetime(2026, 6, 2, 2, 0, tzinfo=UTC)),
            _evt("pee", datetime(2026, 6, 2, 3, 0, tzinfo=UTC)),
            _evt("poop", datetime(2026, 6, 3, 10, 0, tzinfo=UTC)),
            _evt("feed_left", datetime(2026, 6, 3, 11, 0, tzinfo=UTC)),
            _evt("feed_left", datetime(2026, 6, 4, 11, 0, tzinfo=UTC)),
            _evt("feed_left", datetime(2026, 6, 5, 11, 0, tzinfo=UTC)),
        ]
        report = build_wrapped_report(
            events, [], [], year=2026, tz_offset_minutes=0, now=datetime(2026, 12, 1, tzinfo=UTC)
        )
        assert report.period_kind == "year"
        assert report.year == 2026
        assert report.total_events == 12
        assert report.feeds_total == 7
        assert report.diapers_total == 4
        assert report.sleep_total == 1
        assert report.sleep_duration_seconds == 3600
        assert report.night_events == 2
        assert report.night_share == round(2 / 12, 4)
        assert report.feed_streak_days >= 3
        assert report.enough_data is True
        assert report.busiest_day is not None

    def test_sparse_year_falls_back_to_all_time(self) -> None:
        events = [
            _evt("feed_left", datetime(2025, 3, 1, 12, 0, tzinfo=UTC)),
            _evt("pee", datetime(2025, 3, 2, 12, 0, tzinfo=UTC)),
            _evt("poop", datetime(2025, 4, 1, 12, 0, tzinfo=UTC)),
            _evt("feed_left", datetime(2026, 1, 15, 12, 0, tzinfo=UTC)),
            _evt("pee", datetime(2026, 2, 1, 12, 0, tzinfo=UTC)),
        ]
        assert YEAR_FALLBACK_THRESHOLD > 2
        report = build_wrapped_report(
            events, [], [], year=2026, now=datetime(2026, 6, 1, tzinfo=UTC)
        )
        assert report.period_kind == "all_time"
        assert report.year is None
        assert report.total_events == 5
        assert report.enough_data is True

    def test_reporters_and_milestones_and_growth(self) -> None:
        events = [
            _evt("feed_left", datetime(2026, 5, 1, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _evt("pee", datetime(2026, 5, 2, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _evt(
                "poop",
                datetime(2026, 5, 3, 12, 0, tzinfo=UTC),
                reporter_user_id=2,
                reporter_display_name="Parent Two",
            ),
            _evt("feed_bottle", datetime(2026, 5, 4, 12, 0, tzinfo=UTC), reporter_user_id=2),
            _evt("sleep", datetime(2026, 5, 5, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _evt("feed_left", datetime(2026, 5, 6, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _evt("pee", datetime(2026, 5, 7, 12, 0, tzinfo=UTC), reporter_user_id=2),
            _evt("poop", datetime(2026, 5, 8, 12, 0, tzinfo=UTC), reporter_user_id=1),
            _evt("feed_right", datetime(2026, 5, 9, 12, 0, tzinfo=UTC), reporter_user_id=2),
            _evt("feed_left", datetime(2026, 5, 10, 12, 0, tzinfo=UTC), reporter_user_id=1),
        ]
        milestones = [
            MilestoneRow(
                id=1,
                title="First smile",
                achieved_at=date(2026, 5, 15),
                media_urls=("/api/babies/1/milestones/1/media/1/content",),
            ),
            MilestoneRow(id=2, title="Rolled over", achieved_at=date(2026, 8, 1), media_urls=()),
        ]
        measurements = [
            MeasurementRow(datetime(2026, 1, 10, 12, 0, tzinfo=UTC), 4.0, 52.0),
            MeasurementRow(datetime(2026, 6, 10, 12, 0, tzinfo=UTC), 6.5, 60.0),
        ]
        report = build_wrapped_report(
            events, milestones, measurements, year=2026, now=datetime(2026, 12, 1, tzinfo=UTC)
        )
        assert len(report.reporters) == 2
        assert report.reporters[0].event_count >= report.reporters[1].event_count
        assert report.milestone_count == 2
        assert report.milestones[0].title == "First smile"
        assert report.milestones[0].image_url is not None
        assert report.growth is not None
        assert report.growth.start_weight_kg == 4.0
        assert report.growth.end_weight_kg == 6.5

    def test_not_enough_data_flag(self) -> None:
        events = [_evt("pee", datetime(2026, 1, 1, 12, 0, tzinfo=UTC))]
        report = build_wrapped_report(
            events, [], [], year=2026, now=datetime(2026, 6, 1, tzinfo=UTC)
        )
        assert report.total_events == 1
        assert report.enough_data is False
        assert MIN_EVENTS_FOR_WRAPPED > 1

    def test_wrapped_api_endpoint(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client)
        baby_id = _create_baby(client)
        for i in range(12):
            kind = ("feed_left", "pee", "poop", "sleep")[i % 4]
            body: dict = {"kind": kind, "recorded_at": f"2026-03-{i % 28 + 1:02d}T12:00:00Z"}
            if kind == "sleep":
                body["duration_seconds"] = 1800
            res = client.post(f"/api/babies/{baby_id}/events", json=body)
            assert res.status_code == 200, res.text
        ms = client.post(
            f"/api/babies/{baby_id}/milestones",
            json={"title": "First smile", "achieved_at": "2026-04-01"},
        )
        assert ms.status_code == 200, ms.text
        client.post(
            f"/api/babies/{baby_id}/measurements",
            json={"weight_kg": 5.0, "height_cm": 55.0, "recorded_at": "2026-02-01"},
        )
        client.post(
            f"/api/babies/{baby_id}/measurements",
            json={"weight_kg": 7.0, "height_cm": 62.0, "recorded_at": "2026-08-01"},
        )
        wrapped = client.get(f"/api/babies/{baby_id}/wrapped?year=2026&tz_offset_minutes=0")
        assert wrapped.status_code == 200, wrapped.text
        data = wrapped.json()
        assert data["baby_name"] == "Demo Baby"
        assert data["period_kind"] == "year"
        assert data["year"] == 2026
        assert data["total_events"] == 12
        assert data["enough_data"] is True
        assert data["milestone_count"] == 1
        assert data["growth"]["start_weight_kg"] == 5.0
        assert data["growth"]["end_weight_kg"] == 7.0

    def test_wrapped_requires_auth(self, tmp_path, monkeypatch) -> None:
        client = self.boot_client(tmp_path, monkeypatch)
        self.register_parent(client)
        baby_id = _create_baby(client)
        client.post("/api/auth/logout")
        res = client.get(f"/api/babies/{baby_id}/wrapped")
        assert res.status_code in (401, 403)
