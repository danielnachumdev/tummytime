from datetime import UTC, datetime, timedelta

from tummytime.db.models import CareEvent
from tummytime.services.care.sleep_totals import (
    current_sleep_status,
    sleep_and_awake_seconds,
    window_start_at,
)


def _event(
    kind: str, recorded_at: datetime, duration: int | None = None, ident: int = 1
) -> CareEvent:
    return CareEvent(
        id=ident,
        baby_id=1,
        kind=kind,
        recorded_at=recorded_at,
        duration_seconds=duration,
        reporter_user_id=1,
    )


def test_pairs_sleep_and_wakeup_and_clips_to_window() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 0, 0, tzinfo=UTC)
    events = [
        _event("sleep", datetime(2026, 3, 14, 22, 0, tzinfo=UTC), ident=1),
        _event("wakeup", datetime(2026, 3, 15, 6, 0, tzinfo=UTC), ident=2),
        _event("sleep", datetime(2026, 3, 15, 8, 0, tzinfo=UTC), duration=3600, ident=3),
    ]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 7 * 3600
    assert awake == 3 * 3600


def test_active_timer_counts_without_double_counting_open_sleep() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    started = datetime(2026, 3, 15, 9, 0, tzinfo=UTC)
    events = [_event("sleep", started, ident=1)]
    sleep, awake = sleep_and_awake_seconds(
        events, window_start=start, now=now, active_started_at=started
    )
    assert sleep == 3600
    assert awake == 3600


def test_open_sleep_without_timer_counts_until_now() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [_event("sleep", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=1)]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 3600
    assert awake == 3600


def test_bath_and_feed_end_sleep_without_wakeup() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _event("sleep", datetime(2026, 3, 15, 8, 0, tzinfo=UTC), ident=1),
        _event("feed_left", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=2),
        _event("sleep", datetime(2026, 3, 15, 9, 20, tzinfo=UTC), ident=3),
        _event("bath", datetime(2026, 3, 15, 9, 40, tzinfo=UTC), ident=4),
    ]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 80 * 60
    assert awake == 40 * 60


def test_feed_clips_recorded_sleep_duration() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _event("sleep", datetime(2026, 3, 15, 8, 0, tzinfo=UTC), duration=2 * 3600, ident=1),
        _event("solids", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=2),
    ]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 3600
    assert awake == 3600


def test_active_timer_stops_at_later_feed() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    started = datetime(2026, 3, 15, 8, 30, tzinfo=UTC)
    events = [
        _event("sleep", started, ident=1),
        _event("feed_bottle", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=2),
    ]
    sleep, awake = sleep_and_awake_seconds(
        events, window_start=start, now=now, active_started_at=started
    )
    assert sleep == 30 * 60
    assert awake == 90 * 60


def test_bath_before_sleep_does_not_end_it() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _event("bath", datetime(2026, 3, 15, 8, 30, tzinfo=UTC), ident=1),
        _event("sleep", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=2),
    ]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 3600
    assert awake == 3600


def test_window_start_today_and_ranges() -> None:
    now = datetime(2026, 3, 15, 10, 30, tzinfo=UTC)
    name, start = window_start_at("today", now)
    assert name == "today"
    assert start == datetime(2026, 3, 15, 0, 0, tzinfo=UTC)
    assert window_start_at("7d", now)[0] == "7d"
    assert window_start_at("30d", now)[0] == "30d"
    assert window_start_at("nope", now)[0] == "today"


def test_window_start_today_uses_local_midnight() -> None:
    now = datetime(2026, 3, 15, 10, 30, tzinfo=UTC)
    name, start = window_start_at("today", now, tz_offset_minutes=-120)
    assert name == "today"
    assert start == datetime(2026, 3, 14, 22, 0, tzinfo=UTC)
    later = datetime(2026, 3, 14, 23, 30, tzinfo=UTC)
    assert window_start_at("today", later, tz_offset_minutes=-120)[1] == datetime(
        2026, 3, 14, 22, 0, tzinfo=UTC
    )
    assert window_start_at("today", now, tz_offset_minutes=0)[1] == datetime(
        2026, 3, 15, 0, 0, tzinfo=UTC
    )
    assert window_start_at("7d", now, tz_offset_minutes=-120)[1] == now - timedelta(days=7)
    assert window_start_at("30d", now, tz_offset_minutes=-120)[1] == now - timedelta(days=30)


def test_overnight_sleep_clips_to_local_midnight() -> None:
    now = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    _name, start = window_start_at("today", now, tz_offset_minutes=-120)
    events = [
        _event("sleep", datetime(2026, 3, 14, 20, 0, tzinfo=UTC), duration=8 * 3600, ident=1),
        _event("wakeup", datetime(2026, 3, 15, 4, 0, tzinfo=UTC), ident=2),
    ]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert start == datetime(2026, 3, 14, 22, 0, tzinfo=UTC)
    assert sleep == 6 * 3600
    assert awake == 4 * 3600


def test_open_sleep_across_local_midnight_counts_after_midnight() -> None:
    now = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    _name, start = window_start_at("today", now, tz_offset_minutes=-120)
    events = [_event("sleep", datetime(2026, 3, 14, 20, 0, tzinfo=UTC), ident=1)]
    sleep, awake = sleep_and_awake_seconds(events, window_start=start, now=now)
    assert sleep == 10 * 3600
    assert awake == 0


def test_current_sleep_status_needs_sleep_or_wakeup() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    events = [_event("feed_left", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=1)]
    assert current_sleep_status(events, now=now) is None


def test_current_sleep_status_open_timer_is_asleep() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    started = datetime(2026, 3, 15, 9, 0, tzinfo=UTC)
    events = [_event("sleep", started, ident=1)]
    assert current_sleep_status(events, now=now, active_started_at=started) == ("asleep", started)


def test_current_sleep_status_uses_duration_end_not_sleep_start() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    started = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [_event("sleep", started, duration=3600, ident=1)]
    assert current_sleep_status(events, now=now) == (
        "awake",
        datetime(2026, 3, 15, 9, 0, tzinfo=UTC),
    )


def test_current_sleep_status_feed_ends_open_sleep() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    events = [
        _event("sleep", datetime(2026, 3, 15, 8, 0, tzinfo=UTC), ident=1),
        _event("feed_bottle", datetime(2026, 3, 15, 9, 0, tzinfo=UTC), ident=2),
    ]
    assert current_sleep_status(events, now=now) == (
        "awake",
        datetime(2026, 3, 15, 9, 0, tzinfo=UTC),
    )


def test_current_sleep_status_open_sleep_without_timer() -> None:
    now = datetime(2026, 3, 15, 10, 0, tzinfo=UTC)
    started = datetime(2026, 3, 15, 9, 0, tzinfo=UTC)
    events = [_event("sleep", started, ident=1)]
    assert current_sleep_status(events, now=now) == ("asleep", started)


def test_active_timer_across_local_midnight_counts_after_midnight() -> None:
    now = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    _name, start = window_start_at("today", now, tz_offset_minutes=-120)
    started = datetime(2026, 3, 14, 20, 0, tzinfo=UTC)
    events = [_event("sleep", started, ident=1)]
    sleep, awake = sleep_and_awake_seconds(
        events, window_start=start, now=now, active_started_at=started
    )
    assert sleep == 10 * 3600
    assert awake == 0
