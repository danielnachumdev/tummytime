from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from tummytime.utils.diaper_counts import diaper_change_count
from tummytime.utils.wrapped.reporter import WrappedReporter
from tummytime.utils.wrapped.rows import CareEventRow


def _row(kind: str, recorded_at: datetime) -> SimpleNamespace:
    return SimpleNamespace(kind=kind, recorded_at=recorded_at)


def test_pee_and_poop_within_fifteen_minutes_count_as_one() -> None:
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _row("pee", start),
        _row("poop", start + timedelta(minutes=15)),
    ]
    assert diaper_change_count(events) == 1


def test_pee_and_poop_farther_apart_count_as_two() -> None:
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _row("pee", start),
        _row("poop", start + timedelta(minutes=15, seconds=1)),
    ]
    assert diaper_change_count(events) == 2


def test_two_pees_stay_two_changes() -> None:
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _row("pee", start),
        _row("pee", start + timedelta(minutes=2)),
    ]
    assert diaper_change_count(events) == 2


def test_dry_diaper_is_not_paired_into_the_total() -> None:
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _row("pee", start),
        _row("diaper_dry", start + timedelta(minutes=1)),
        _row("poop", start + timedelta(minutes=2)),
    ]
    assert diaper_change_count(events) == 1


def test_since_keeps_a_pair_that_crosses_the_window() -> None:
    start = datetime(2026, 3, 15, 8, 0, tzinfo=UTC)
    events = [
        _row("pee", start - timedelta(minutes=5)),
        _row("poop", start + timedelta(minutes=2)),
    ]
    assert diaper_change_count(events, since=start) == 1


def test_wrapped_fixture_keeps_hour_apart_diapers() -> None:
    base = datetime(2026, 6, 1, 10, 0, tzinfo=UTC)
    events = [
        CareEventRow("pee", base + timedelta(hours=3), None, 1, "Parent"),
        CareEventRow("poop", base + timedelta(hours=4), None, 1, "Parent"),
        CareEventRow("pee", datetime(2026, 6, 2, 3, 0, tzinfo=UTC), None, 1, "Parent"),
        CareEventRow("poop", datetime(2026, 6, 3, 10, 0, tzinfo=UTC), None, 1, "Parent"),
        CareEventRow("feed_left", base, None, 1, "Parent"),
    ]
    report = WrappedReporter().build(
        events, [], [], year=2026, tz_offset_minutes=0, now=datetime(2026, 12, 1, tzinfo=UTC)
    )
    assert report.diapers_total == 4
