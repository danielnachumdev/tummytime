"""Sleep and awake totals for a stats window."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from ...db.models import CareEvent
from .presenter import CarePresenter
from .sleep_wake import implies_wake

SleepStatus = Literal["asleep", "awake"]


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
            if event.duration_seconds is not None:
                end = recorded + timedelta(seconds=max(0, event.duration_seconds))
                end = _first_wake_before(ordered, recorded, end)
                total += _clip_seconds(recorded, end, window_start, now)
                open_start = None
            elif timer_start is not None and abs((recorded - timer_start).total_seconds()) < 2:
                open_start = None
            else:
                open_start = recorded
        elif (
            open_start is not None
            and recorded >= open_start
            and (event.kind == "wakeup" or implies_wake(event.kind))
        ):
            total += _clip_seconds(open_start, recorded, window_start, now)
            open_start = None

    if timer_start is not None:
        end = _first_wake_before(ordered, timer_start, now)
        total += _clip_seconds(timer_start, end, window_start, now)
    elif open_start is not None:
        total += _clip_seconds(open_start, now, window_start, now)
    return total


def _first_wake_before(events: list[CareEvent], start: datetime, end: datetime) -> datetime:
    earliest = end
    for event in events:
        if not implies_wake(event.kind):
            continue
        recorded = CarePresenter.aware(event.recorded_at)
        if start <= recorded < earliest:
            earliest = recorded
    return earliest


def _clip_seconds(
    start: datetime, end: datetime, window_start: datetime, window_end: datetime
) -> int:
    clipped_start = max(start, window_start)
    clipped_end = min(end, window_end)
    if clipped_end <= clipped_start:
        return 0
    return int((clipped_end - clipped_start).total_seconds())


def current_sleep_status(
    events: list[CareEvent],
    *,
    now: datetime,
    active_started_at: datetime | None = None,
) -> tuple[SleepStatus, datetime] | None:
    """Return whether the baby is asleep or awake now, and since when.

    An open sleep timer means asleep now. Otherwise this follows the same
    sleep/wakeup walk as ``sleep_and_awake_seconds``. Returns ``None`` when
    no sleep or wakeup has been logged.
    """
    if active_started_at is not None:
        return "asleep", CarePresenter.aware(active_started_at)

    ordered = sorted(events, key=lambda event: (CarePresenter.aware(event.recorded_at), event.id))
    open_start: datetime | None = None
    awake_since: datetime | None = None
    saw_rest = False

    for event in ordered:
        recorded = CarePresenter.aware(event.recorded_at)
        if recorded > now:
            continue
        if event.kind == "sleep":
            saw_rest = True
            if event.duration_seconds is not None:
                end = recorded + timedelta(seconds=max(0, event.duration_seconds))
                end = _first_wake_before(ordered, recorded, end)
                if end > now:
                    open_start = recorded
                    awake_since = None
                else:
                    open_start = None
                    awake_since = min(end, now)
            else:
                open_start = recorded
                awake_since = None
        elif (
            open_start is not None
            and recorded >= open_start
            and (event.kind == "wakeup" or implies_wake(event.kind))
        ):
            saw_rest = True
            open_start = None
            awake_since = recorded
        elif event.kind == "wakeup":
            saw_rest = True
            awake_since = recorded

    if open_start is not None:
        return "asleep", open_start
    if saw_rest and awake_since is not None:
        return "awake", awake_since
    return None


def window_start_at(
    window: str,
    now: datetime,
    tz_offset_minutes: int = 0,
    timezone: str | None = None,
) -> tuple[str, datetime]:
    if window == "7d":
        return window, now - timedelta(days=7)
    if window == "30d":
        return window, now - timedelta(days=30)
    aware = now if now.tzinfo is not None else now.replace(tzinfo=UTC)
    utc = aware.astimezone(UTC)
    if timezone:
        local = utc.astimezone(ZoneInfo(timezone))
        local_midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
        return "today", local_midnight.astimezone(UTC)
    # Date#getTimezoneOffset(): minutes to add to local time to get UTC.
    local = utc - timedelta(minutes=tz_offset_minutes)
    local_midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    start = (local_midnight + timedelta(minutes=tz_offset_minutes)).astimezone(UTC)
    return "today", start
