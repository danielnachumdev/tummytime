"""Year-in-review aggregations over care, milestones, and growth."""

import itertools
from collections import Counter
from datetime import UTC, date, datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from ..diaper_counts import diaper_change_count
from .report import (
    WrappedGrowth,
    WrappedMilestone,
    WrappedPhoto,
    WrappedReport,
    WrappedReporterRow,
)
from .rows import CareEventRow, MeasurementRow, MilestoneRow

FEED_KINDS = frozenset({"feed_left", "feed_right", "feed_bottle"})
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
NIGHT_HOURS = frozenset(range(6))
MIN_EVENTS_FOR_WRAPPED = 5
YEAR_FALLBACK_THRESHOLD = 10
MAX_MILESTONE_HIGHLIGHTS = 3
MAX_WRAPPED_PHOTOS = 8


class WrappedReporter:
    """Build a Wrapped report from fictional-friendly row objects."""

    def _aware(self, dt: datetime) -> datetime:
        if dt.tzinfo is None:
            return dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC)

    def local_parts(
        self, dt: datetime, tz_offset_minutes: int, timezone: str | None = None
    ) -> tuple[date, int]:
        """Convert UTC-ish datetime to local calendar date + hour.

        ``timezone`` is an IANA name when the user has one. Otherwise
        ``tz_offset_minutes`` matches ``Date#getTimezoneOffset()`` (minutes to add to
        local to get UTC). Israel winter (UTC+2) → -120.
        """
        utc = self._aware(dt)
        if timezone:
            local = utc.astimezone(ZoneInfo(timezone))
            return local.date(), local.hour
        local = utc - timedelta(minutes=tz_offset_minutes)
        return local.date(), local.hour

    def year_bounds(self, year: int) -> tuple[datetime, datetime]:
        start = datetime(year, 1, 1, tzinfo=UTC)
        end = datetime(year + 1, 1, 1, tzinfo=UTC)
        return start, end

    def filter_events_in_range(
        self,
        events: list[CareEventRow],
        start: datetime,
        end: datetime,
    ) -> list[CareEventRow]:
        out: list[CareEventRow] = []
        for event in events:
            at = self._aware(event.recorded_at)
            if start <= at < end:
                out.append(event)
        return out

    def resolve_period(
        self,
        events: list[CareEventRow],
        *,
        year: int | None,
        now: datetime | None = None,
    ) -> tuple[Literal["year", "all_time"], int | None, datetime, datetime]:
        """Pick calendar year or all-time when the year is too sparse."""
        now = self._aware(now or datetime.now(UTC))
        if year is None:
            year = now.year
        start, end = self.year_bounds(year)
        end = min(end, now)
        if start > now:
            start = datetime(now.year, 1, 1, tzinfo=UTC)
        in_year = self.filter_events_in_range(events, start, end)
        if len(in_year) >= YEAR_FALLBACK_THRESHOLD or not events:
            return "year", year, start, end
        earliest = min(self._aware(event.recorded_at) for event in events)
        return "all_time", None, earliest, now

    def _longest_feed_streak(self, local_dates: list[date]) -> int:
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

    def build(
        self,
        events: list[CareEventRow],
        milestones: list[MilestoneRow],
        measurements: list[MeasurementRow],
        *,
        year: int | None = None,
        tz_offset_minutes: int = 0,
        now: datetime | None = None,
        range_start: datetime | None = None,
        range_end: datetime | None = None,
        timezone: str | None = None,
    ) -> WrappedReport:
        if range_start is not None and range_end is not None:
            period_kind: Literal["year", "all_time", "range"] = "range"
            resolved_year = None
            start, end = self._aware(range_start), self._aware(range_end)
        else:
            period_kind, resolved_year, start, end = self.resolve_period(events, year=year, now=now)
        scoped = self.filter_events_in_range(events, start, end)
        counts, extras = self._scan(scoped, tz_offset_minutes, timezone)
        total = len(scoped)
        range_start, range_end = self._display_range(start, end)
        highlights, milestone_count, media_count = self._milestones(
            milestones, range_start, range_end
        )
        photos = self._photos(milestones, range_start, range_end)
        return WrappedReport(
            period_kind=period_kind,
            year=resolved_year,
            range_start=range_start,
            range_end=range_end,
            total_events=total,
            counts_by_kind=counts,
            feeds_total=sum(counts[kind] for kind in FEED_KINDS),
            diapers_total=diaper_change_count(scoped),
            sleep_total=counts["sleep"],
            sleep_duration_seconds=extras["sleep_seconds"],
            feed_left=counts["feed_left"],
            feed_right=counts["feed_right"],
            feed_bottle=counts["feed_bottle"],
            busiest_day=extras["busiest_day"],
            busiest_day_count=extras["busiest_day_count"],
            busiest_hour=extras["busiest_hour"],
            night_events=extras["night"],
            night_share=round(extras["night"] / total, 4) if total else None,
            feed_streak_days=self._longest_feed_streak(extras["feed_dates"]),
            reporters=tuple(self._reporters(extras, total)),
            milestones=tuple(highlights),
            photos=tuple(photos),
            milestone_count=milestone_count,
            media_count=media_count,
            growth=self._growth(measurements, start, end),
            enough_data=total >= MIN_EVENTS_FOR_WRAPPED,
        )

    def _scan(
        self,
        scoped: list[CareEventRow],
        tz_offset_minutes: int,
        timezone: str | None = None,
    ) -> tuple[dict, dict]:
        counts = {kind: 0 for kind in sorted(CARE_KINDS)}
        by_day: Counter[date] = Counter()
        by_hour: Counter[int] = Counter()
        night = 0
        sleep_seconds = 0
        feed_dates: list[date] = []
        reporter_counts: Counter[int] = Counter()
        reporter_names: dict[int, str] = {}
        for event in scoped:
            if event.kind in counts:
                counts[event.kind] += 1
            local_date, local_hour = self.local_parts(
                event.recorded_at, tz_offset_minutes, timezone
            )
            by_day[local_date] += 1
            by_hour[local_hour] += 1
            if local_hour in NIGHT_HOURS:
                night += 1
            if event.kind == "sleep" and event.duration_seconds:
                sleep_seconds += max(0, event.duration_seconds)
            if event.kind in FEED_KINDS:
                feed_dates.append(local_date)
            reporter_counts[event.reporter_user_id] += 1
            if event.reporter_user_id not in reporter_names:
                reporter_names[event.reporter_user_id] = event.reporter_display_name or "Parent"
        busiest_day = busiest_day_count = None
        if by_day:
            busiest_day, busiest_day_count = by_day.most_common(1)[0]
        busiest_hour = by_hour.most_common(1)[0][0] if by_hour else None
        extras = {
            "sleep_seconds": sleep_seconds,
            "night": night,
            "feed_dates": feed_dates,
            "reporter_counts": reporter_counts,
            "reporter_names": reporter_names,
            "busiest_day": busiest_day,
            "busiest_day_count": busiest_day_count or 0,
            "busiest_hour": busiest_hour,
        }
        return counts, extras

    @staticmethod
    def _display_range(start: datetime, end: datetime) -> tuple[date, date]:
        range_start = start.date()
        last_instant = end - timedelta(microseconds=1)
        range_end = last_instant.date() if last_instant >= start else start.date()
        return range_start, range_end

    @staticmethod
    def _reporters(extras: dict, total: int) -> list[WrappedReporterRow]:
        reporter_counts: Counter[int] = extras["reporter_counts"]
        if len(reporter_counts) < 2 or not total:
            return []
        names: dict[int, str] = extras["reporter_names"]
        return [
            WrappedReporterRow(
                user_id=uid,
                display_name=names.get(uid, "Parent"),
                event_count=count,
                share=round(count / total, 4),
            )
            for uid, count in reporter_counts.most_common()
        ]

    @staticmethod
    def _milestones(
        milestones: list[MilestoneRow], range_start: date, range_end: date
    ) -> tuple[list[WrappedMilestone], int, int]:
        in_range = [
            row
            for row in milestones
            if row.achieved_at is not None and range_start <= row.achieved_at <= range_end
        ]
        in_range.sort(key=lambda row: (row.achieved_at or date.min, row.id), reverse=True)
        media_count = sum(len(row.media_urls) for row in in_range)
        highlights: list[WrappedMilestone] = []
        for row in in_range:
            if len(highlights) >= MAX_MILESTONE_HIGHLIGHTS:
                break
            if not row.media_urls:
                continue
            highlights.append(
                WrappedMilestone(
                    id=row.id,
                    title=row.title,
                    achieved_at=row.achieved_at,
                    image_url=row.media_urls[0],
                )
            )
        for row in in_range:
            if len(highlights) >= MAX_MILESTONE_HIGHLIGHTS:
                break
            if any(item.id == row.id for item in highlights):
                continue
            highlights.append(
                WrappedMilestone(
                    id=row.id,
                    title=row.title,
                    achieved_at=row.achieved_at,
                    image_url=row.media_urls[0] if row.media_urls else None,
                )
            )
        return highlights, len(in_range), media_count

    @staticmethod
    def _photos(
        milestones: list[MilestoneRow], range_start: date, range_end: date
    ) -> list[WrappedPhoto]:
        in_range = [
            row
            for row in milestones
            if row.achieved_at is not None and range_start <= row.achieved_at <= range_end
        ]
        in_range.sort(key=lambda row: (row.achieved_at or date.min, row.id))
        candidates = [
            (position, index, row, url)
            for position, row in enumerate(in_range)
            for index, url in enumerate(row.media_urls)
        ]
        covers = [item for item in candidates if item[1] == 0]
        picked = WrappedReporter._spread(covers, MAX_WRAPPED_PHOTOS)
        extras = [item for item in candidates if item[1] > 0]
        picked += WrappedReporter._spread(extras, MAX_WRAPPED_PHOTOS - len(picked))
        picked.sort(key=lambda item: (item[0], item[1]))
        return [
            WrappedPhoto(
                milestone_id=row.id,
                title=row.title,
                achieved_at=row.achieved_at,
                image_url=url,
            )
            for _, _, row, url in picked
        ]

    @staticmethod
    def _spread[T](items: list[T], limit: int) -> list[T]:
        if limit <= 0:
            return []
        if len(items) <= limit:
            return list(items)
        if limit == 1:
            return [items[(len(items) - 1) // 2]]
        return [items[i * (len(items) - 1) // (limit - 1)] for i in range(limit)]

    def _growth(
        self, measurements: list[MeasurementRow], start: datetime, end: datetime
    ) -> WrappedGrowth | None:
        scoped = [
            row
            for row in measurements
            if start <= self._aware(row.recorded_at) < end
            and (row.weight_kg is not None or row.height_cm is not None)
        ]
        if len(scoped) < 2:
            return None
        ordered = sorted(scoped, key=lambda row: self._aware(row.recorded_at))
        start_w = next((row.weight_kg for row in ordered if row.weight_kg is not None), None)
        end_w = next(
            (row.weight_kg for row in reversed(ordered) if row.weight_kg is not None), None
        )
        start_h = next((row.height_cm for row in ordered if row.height_cm is not None), None)
        end_h = next(
            (row.height_cm for row in reversed(ordered) if row.height_cm is not None), None
        )
        if (start_w is None or end_w is None) and (start_h is None or end_h is None):
            return None
        return WrappedGrowth(
            start_weight_kg=start_w,
            end_weight_kg=end_w,
            start_height_cm=start_h,
            end_height_cm=end_h,
            start_at=self._aware(ordered[0].recorded_at).date(),
            end_at=self._aware(ordered[-1].recorded_at).date(),
        )
