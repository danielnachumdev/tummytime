"""Count diaper changes, pairing pee and poop logged close together."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Protocol

DIAPER_PAIR_WINDOW = timedelta(minutes=15)


class _DiaperEvent(Protocol):
    kind: str
    recorded_at: datetime


def diaper_change_count(events: list[_DiaperEvent], *, since: datetime | None = None) -> int:
    """Pee and poop within 15 minutes are one change. Each unmatched log is its own change."""
    rows = [event for event in events if event.kind in {"pee", "poop"}]
    rows.sort(key=lambda event: _aware(event.recorded_at))
    used_pee: set[int] = set()
    changes = 0
    pees = [(index, event) for index, event in enumerate(rows) if event.kind == "pee"]
    window_start = _aware(since) if since is not None else None
    for event in rows:
        if event.kind != "poop":
            continue
        match = _nearest_pee(event, pees, used_pee)
        if match is not None:
            used_pee.add(match)
        if _in_window(event.recorded_at, window_start) or (
            match is not None and _in_window(rows[match].recorded_at, window_start)
        ):
            changes += 1
    for index, pee in pees:
        if index in used_pee:
            continue
        if _in_window(pee.recorded_at, window_start):
            changes += 1
    return changes


def _nearest_pee(
    poop: _DiaperEvent,
    pees: list[tuple[int, _DiaperEvent]],
    used_pee: set[int],
) -> int | None:
    poop_at = _aware(poop.recorded_at)
    best: int | None = None
    best_delta: timedelta | None = None
    for index, pee in pees:
        if index in used_pee:
            continue
        delta = abs(_aware(pee.recorded_at) - poop_at)
        if delta > DIAPER_PAIR_WINDOW:
            continue
        if best_delta is None or delta < best_delta:
            best = index
            best_delta = delta
    return best


def _in_window(recorded_at: datetime, window_start: datetime | None) -> bool:
    if window_start is None:
        return True
    return _aware(recorded_at) >= window_start


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)
