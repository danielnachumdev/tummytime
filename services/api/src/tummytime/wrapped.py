"""Year-in-review (Wrapped) aggregations over care, milestones, and growth.

Pure functions so tests can feed fictional events without a DB. Copy tone is
"you logged…" — callers should never present counts as what the baby "did".
"""

from __future__ import annotations

import itertools
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Literal

FEED_KINDS = frozenset({"feed_left", "feed_right", "feed_bottle"})
DIAPER_KINDS = frozenset({"pee", "poop"})
CARE_KINDS = frozenset(
    {
        "poop",
        "pee",
        "feed_left",
        "feed_right",
        "feed_bottle",
        "sleep",
        "wakeup",
        "tummytime",
    }
)
NIGHT_HOURS = frozenset(range(6))  # local 00:00–05:59
MIN_EVENTS_FOR_WRAPPED = 5
YEAR_FALLBACK_THRESHOLD = 10
MAX_MILESTONE_HIGHLIGHTS = 3


@dataclass(frozen=True)
class CareEventRow:
    kind: str
    recorded_at: datetime
    duration_seconds: int | None
    reporter_user_id: int
    reporter_display_name: str


@dataclass(frozen=True)
class MilestoneRow:
    id: int
    title: str
    achieved_at: date | None
    media_urls: tuple[str, ...]  # image preview URLs (thumbs) for highlights


@dataclass(frozen=True)
class MeasurementRow:
    recorded_at: datetime
    weight_kg: float | None
    height_cm: float | None


@dataclass(frozen=True)
class WrappedReporter:
    user_id: int
    display_name: str
    event_count: int
    share: float


@dataclass(frozen=True)
class WrappedMilestone:
    id: int
    title: str
    achieved_at: date | None
    image_url: str | None


@dataclass(frozen=True)
class WrappedGrowth:
    start_weight_kg: float | None
    end_weight_kg: float | None
    start_height_cm: float | None
    end_height_cm: float | None
    start_at: date | None
    end_at: date | None


@dataclass(frozen=True)
class WrappedReport:
    period_kind: Literal["year", "all_time"]
    year: int | None
    range_start: date
    range_end: date
    total_events: int
    counts_by_kind: dict[str, int]
    feeds_total: int
    diapers_total: int
    sleep_total: int
    sleep_duration_seconds: int
    feed_left: int
    feed_right: int
    feed_bottle: int
    busiest_day: date | None
    busiest_day_count: int
    busiest_hour: int | None
    night_events: int
    night_share: float | None
    feed_streak_days: int
    reporters: tuple[WrappedReporter, ...]
    milestones: tuple[WrappedMilestone, ...]
    milestone_count: int
    media_count: int
    growth: WrappedGrowth | None
    enough_data: bool


def _aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def local_parts(dt: datetime, tz_offset_minutes: int) -> tuple[date, int]:
    """Convert UTC-ish datetime to local calendar date + hour using JS-style offset.

    ``tz_offset_minutes`` matches ``Date#getTimezoneOffset()`` (minutes to add to
    local to get UTC). Israel winter (UTC+2) → -120.
    """
    utc = _aware(dt)
    local = utc - timedelta(minutes=tz_offset_minutes)
    return local.date(), local.hour


def year_bounds(year: int) -> tuple[datetime, datetime]:
    start = datetime(year, 1, 1, tzinfo=UTC)
    end = datetime(year + 1, 1, 1, tzinfo=UTC)
    return start, end


def filter_events_in_range(
    events: list[CareEventRow],
    start: datetime,
    end: datetime,
) -> list[CareEventRow]:
    out: list[CareEventRow] = []
    for e in events:
        at = _aware(e.recorded_at)
        if start <= at < end:
            out.append(e)
    return out


def resolve_period(
    events: list[CareEventRow],
    *,
    year: int | None,
    now: datetime | None = None,
) -> tuple[Literal["year", "all_time"], int | None, datetime, datetime]:
    """Pick calendar year or all-time when the year is too sparse."""
    now = now or datetime.now(UTC)
    now = _aware(now)
    if year is None:
        year = now.year

    start, end = year_bounds(year)
    # Cap end at now so "year so far" does not claim future days.
    end = min(end, now)
    if start > now:
        start = datetime(now.year, 1, 1, tzinfo=UTC)

    in_year = filter_events_in_range(events, start, end)
    if len(in_year) >= YEAR_FALLBACK_THRESHOLD or not events:
        return "year", year, start, end

    # Sparse year → all events from earliest through now.
    earliest = min(_aware(e.recorded_at) for e in events)
    return "all_time", None, earliest, now


def _longest_feed_streak(local_dates: list[date]) -> int:
    if not local_dates:
        return 0
    unique = sorted(set(local_dates))
    best = 1
    run = 1
    for prev, cur in itertools.pairwise(unique):
        if (cur - prev).days == 1:
            run += 1
            best = max(best, run)
        else:
            run = 1
    return best


def build_wrapped_report(
    events: list[CareEventRow],
    milestones: list[MilestoneRow],
    measurements: list[MeasurementRow],
    *,
    year: int | None = None,
    tz_offset_minutes: int = 0,
    now: datetime | None = None,
) -> WrappedReport:
    period_kind, resolved_year, start, end = resolve_period(events, year=year, now=now)
    scoped = filter_events_in_range(events, start, end)

    counts = {k: 0 for k in sorted(CARE_KINDS)}
    by_day: Counter[date] = Counter()
    by_hour: Counter[int] = Counter()
    night = 0
    sleep_seconds = 0
    feed_dates: list[date] = []
    reporter_counts: Counter[int] = Counter()
    reporter_names: dict[int, str] = {}

    for e in scoped:
        if e.kind in counts:
            counts[e.kind] += 1
        local_date, local_hour = local_parts(e.recorded_at, tz_offset_minutes)
        by_day[local_date] += 1
        by_hour[local_hour] += 1
        if local_hour in NIGHT_HOURS:
            night += 1
        if e.kind == "sleep" and e.duration_seconds:
            sleep_seconds += max(0, e.duration_seconds)
        if e.kind in FEED_KINDS:
            feed_dates.append(local_date)
        reporter_counts[e.reporter_user_id] += 1
        if e.reporter_user_id not in reporter_names:
            reporter_names[e.reporter_user_id] = e.reporter_display_name or "Parent"

    total = len(scoped)
    feeds = sum(counts[k] for k in FEED_KINDS)
    diapers = sum(counts[k] for k in DIAPER_KINDS)
    sleep_total = counts["sleep"]

    busiest_day: date | None = None
    busiest_day_count = 0
    if by_day:
        busiest_day, busiest_day_count = by_day.most_common(1)[0]

    busiest_hour: int | None = None
    if by_hour:
        busiest_hour = by_hour.most_common(1)[0][0]

    night_share = round(night / total, 4) if total else None

    reporters: list[WrappedReporter] = []
    if len(reporter_counts) >= 2 and total:
        for uid, count in reporter_counts.most_common():
            reporters.append(
                WrappedReporter(
                    user_id=uid,
                    display_name=reporter_names.get(uid, "Parent"),
                    event_count=count,
                    share=round(count / total, 4),
                )
            )

    range_start = start.date()
    # end is exclusive half-open; display the last included calendar day.
    last_instant = end - timedelta(microseconds=1)
    range_end = last_instant.date() if last_instant >= start else start.date()

    ms_in_range = [
        m
        for m in milestones
        if m.achieved_at is not None and range_start <= m.achieved_at <= range_end
    ]
    # Also include milestones without achieved_at that have media? Skip — need dates.
    ms_in_range.sort(key=lambda m: (m.achieved_at or date.min, m.id), reverse=True)
    media_count = sum(len(m.media_urls) for m in ms_in_range)
    highlights: list[WrappedMilestone] = []
    for m in ms_in_range:
        if len(highlights) >= MAX_MILESTONE_HIGHLIGHTS:
            break
        image = m.media_urls[0] if m.media_urls else None
        # Prefer milestones with photos; still include photo-less if we have room later.
        if image is None:
            continue
        highlights.append(
            WrappedMilestone(
                id=m.id,
                title=m.title,
                achieved_at=m.achieved_at,
                image_url=image,
            )
        )
    if len(highlights) < MAX_MILESTONE_HIGHLIGHTS:
        for m in ms_in_range:
            if any(h.id == m.id for h in highlights):
                continue
            if len(highlights) >= MAX_MILESTONE_HIGHLIGHTS:
                break
            highlights.append(
                WrappedMilestone(
                    id=m.id,
                    title=m.title,
                    achieved_at=m.achieved_at,
                    image_url=m.media_urls[0] if m.media_urls else None,
                )
            )

    growth: WrappedGrowth | None = None
    meas_scoped = [
        m
        for m in measurements
        if start <= _aware(m.recorded_at) < end
        and (m.weight_kg is not None or m.height_cm is not None)
    ]
    if len(meas_scoped) >= 2:
        ordered = sorted(meas_scoped, key=lambda m: _aware(m.recorded_at))
        first, last = ordered[0], ordered[-1]
        # Prefer first/last that have weight / height independently.
        start_w = next((m.weight_kg for m in ordered if m.weight_kg is not None), None)
        end_w = next((m.weight_kg for m in reversed(ordered) if m.weight_kg is not None), None)
        start_h = next((m.height_cm for m in ordered if m.height_cm is not None), None)
        end_h = next((m.height_cm for m in reversed(ordered) if m.height_cm is not None), None)
        if (start_w is not None and end_w is not None) or (
            start_h is not None and end_h is not None
        ):
            growth = WrappedGrowth(
                start_weight_kg=start_w,
                end_weight_kg=end_w,
                start_height_cm=start_h,
                end_height_cm=end_h,
                start_at=_aware(first.recorded_at).date(),
                end_at=_aware(last.recorded_at).date(),
            )

    return WrappedReport(
        period_kind=period_kind,
        year=resolved_year,
        range_start=range_start,
        range_end=range_end,
        total_events=total,
        counts_by_kind=counts,
        feeds_total=feeds,
        diapers_total=diapers,
        sleep_total=sleep_total,
        sleep_duration_seconds=sleep_seconds,
        feed_left=counts["feed_left"],
        feed_right=counts["feed_right"],
        feed_bottle=counts["feed_bottle"],
        busiest_day=busiest_day,
        busiest_day_count=busiest_day_count,
        busiest_hour=busiest_hour,
        night_events=night,
        night_share=night_share,
        feed_streak_days=_longest_feed_streak(feed_dates),
        reporters=tuple(reporters),
        milestones=tuple(highlights),
        milestone_count=len(ms_in_range),
        media_count=media_count,
        growth=growth,
        enough_data=total >= MIN_EVENTS_FOR_WRAPPED,
    )
