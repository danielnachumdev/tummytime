"""Bath and feeding mean the baby is awake, even without a wakeup log."""

from __future__ import annotations

from datetime import datetime, timedelta

from ...db.models import CareEvent, SleepTimer
from ...gateways.care import CareGateway
from .presenter import CarePresenter

WAKE_KINDS = frozenset({"bath", "feed_left", "feed_right", "feed_bottle", "solids"})
_MATCH = timedelta(seconds=2)


def implies_wake(kind: str) -> bool:
    return kind in WAKE_KINDS


def is_wake_evidence(kind: str) -> bool:
    return kind == "wakeup" or implies_wake(kind)


def end_sleep_for_wake(gateway: CareGateway, baby_id: int, woke_at: datetime) -> None:
    """Stop a running sleep session when a bath or feed is logged at or after it started."""
    timer = gateway.active_sleep_timer(baby_id)
    if timer is None:
        return
    started = CarePresenter.aware(timer.started_at)
    woke = CarePresenter.aware(woke_at)
    if woke < started:
        return
    _close_timer_sleep(gateway, baby_id, timer, started, woke)


def end_sleep_after_import(gateway: CareGateway, baby_id: int) -> None:
    """Close a running timer if imported rows include a later bath or feed."""
    timer = gateway.active_sleep_timer(baby_id)
    if timer is None:
        return
    started = CarePresenter.aware(timer.started_at)
    wakes = [
        CarePresenter.aware(event.recorded_at)
        for event in gateway.list_events(baby_id)
        if implies_wake(event.kind) and CarePresenter.aware(event.recorded_at) >= started
    ]
    if wakes:
        end_sleep_for_wake(gateway, baby_id, min(wakes))


def restore_sleep_after_wake_removed(
    gateway: CareGateway,
    baby_id: int,
    *,
    removed_kind: str,
    removed_at: datetime,
) -> None:
    """Reopen or re-close sleep when the bath or feed that ended it is gone."""
    if not implies_wake(removed_kind):
        return
    if gateway.active_sleep_timer(baby_id) is not None:
        return
    removed = CarePresenter.aware(removed_at)
    events = gateway.list_events(baby_id)
    candidate = _sleep_closed_at(events, removed)
    if candidate is None:
        return
    start = CarePresenter.aware(candidate.recorded_at)
    if _wakeup_matches(events, removed):
        return
    remaining = _earliest_wake_at_or_after(events, start)
    if remaining is not None:
        candidate.duration_seconds = max(0, int((remaining - start).total_seconds()))
        gateway.flush()
        return
    candidate.duration_seconds = None
    gateway.add(
        SleepTimer(
            baby_id=baby_id,
            started_at=candidate.recorded_at,
            started_by_user_id=candidate.reporter_user_id,
            sleep_event_id=candidate.id,
        )
    )
    gateway.flush()


def sync_sleep_after_wake_edit(
    gateway: CareGateway,
    baby_id: int,
    *,
    old_kind: str,
    old_at: datetime,
    new_kind: str,
    new_at: datetime,
) -> None:
    """Keep a running or closed sleep consistent after a wake-implying event is edited."""
    if implies_wake(old_kind):
        restore_sleep_after_wake_removed(gateway, baby_id, removed_kind=old_kind, removed_at=old_at)
    if implies_wake(new_kind):
        end_sleep_for_wake(gateway, baby_id, new_at)


def _close_timer_sleep(
    gateway: CareGateway,
    baby_id: int,
    timer: SleepTimer,
    started: datetime,
    woke: datetime,
) -> None:
    if timer.sleep_event_id is not None:
        event = gateway.get(timer.sleep_event_id)
        if event is not None and event.baby_id == baby_id and event.kind == "sleep":
            event.duration_seconds = max(0, int((woke - started).total_seconds()))
    gateway.delete(timer)
    gateway.flush()


def _sleep_closed_at(events: list[CareEvent], ended_at: datetime) -> CareEvent | None:
    best: CareEvent | None = None
    best_delta: float | None = None
    for event in events:
        if event.kind != "sleep" or event.duration_seconds is None:
            continue
        start = CarePresenter.aware(event.recorded_at)
        end = start + timedelta(seconds=max(0, event.duration_seconds))
        delta = abs((end - ended_at).total_seconds())
        if delta > _MATCH.total_seconds():
            continue
        if best_delta is None or delta < best_delta:
            best = event
            best_delta = delta
    return best


def _wakeup_matches(events: list[CareEvent], ended_at: datetime) -> bool:
    for event in events:
        if event.kind != "wakeup":
            continue
        recorded = CarePresenter.aware(event.recorded_at)
        if abs((recorded - ended_at).total_seconds()) <= _MATCH.total_seconds():
            return True
    return False


def _earliest_wake_at_or_after(events: list[CareEvent], start: datetime) -> datetime | None:
    earliest: datetime | None = None
    for event in events:
        if not is_wake_evidence(event.kind):
            continue
        recorded = CarePresenter.aware(event.recorded_at)
        if recorded < start:
            continue
        if earliest is None or recorded < earliest:
            earliest = recorded
    return earliest
