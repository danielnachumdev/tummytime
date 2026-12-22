"""Sleep and awake totals for a stats window."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from ...db.models import CareEvent
from .presenter import CarePresenter


def sleep_and_awake_seconds(
    events: list[CareEvent],
    *,
    window_start: datetime,
    now: datetime,
    active_started_at: datetime | None = None,
) -> tuple[int, int]:
    """Return clipped sleep seconds and remaining awake seconds in the window."""
    sleep = _sleep_seconds(
        events,
        window_start=window_start,
        now=now,
        active_started_at=active_started_at,
    )
    elapsed = max(0, int((now - window_start).total_seconds()))
    return sleep, max(0, elapsed - sleep)


def _sleep_seconds(
    events: list[CareEvent],
    *,
    window_start: datetime,
    now: datetime,
    active_started_at: datetime | None,
) -> int:
    ordered = sorted(events, key=lambda event: (CarePresenter.aware(event.recorded_at), event.id))
    total = 0
    open_start: datetime | None = None
    timer_start = CarePresenter.aware(active_started_at) if active_started_at else None

    for event in ordered:
        recorded = CarePresenter.aware(event.recorded_at)
        if event.kind == "sleep":
            if event.duration_seconds:
                total += _clip_seconds(
                    recorded,
                    recorded + timedelta(seconds=max(0, event.duration_seconds)),
                    window_start,
                    now,
                )
                open_start = None
            elif timer_start is not None and abs((recorded - timer_start).total_seconds()) < 2:
                open_start = None
            else:
                open_start = recorded
        elif event.kind == "wakeup" and open_start is not None:
            total += _clip_seconds(open_start, recorded, window_start, now)
            open_start = None

    if timer_start is not None:
        total += _clip_seconds(timer_start, now, window_start, now)
    elif open_start is not None:
        total += _clip_seconds(open_start, now, window_start, now)
    return total


def _clip_seconds(
    start: datetime, end: datetime, window_start: datetime, window_end: datetime
) -> int:
    clipped_start = max(start, window_start)
    clipped_end = min(end, window_end)
    if clipped_end <= clipped_start:
        return 0
    return int((clipped_end - clipped_start).total_seconds())


def window_start_at(window: str, now: datetime) -> tuple[str, datetime]:
    if window == "7d":
        return window, now - timedelta(days=7)
    if window == "30d":
        return window, now - timedelta(days=30)
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if start.tzinfo is None:
        start = start.replace(tzinfo=UTC)
    return "today", start
