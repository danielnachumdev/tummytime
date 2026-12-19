"""Measurement recorded_at conventions.

Date-only values (no time) are stored as noon UTC on that calendar date —
the same convention as birth-stat seed measurements. Explicit datetimes keep
their clock time (normalized to UTC).
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any


def noon_utc_on(day: date) -> datetime:
    """Stable datetime for a date-only measurement / birth seed point."""
    return datetime(day.year, day.month, day.day, 12, 0, 0, tzinfo=UTC)


def coerce_measurement_recorded_at(value: Any) -> datetime | None:
    """Accept None, date, datetime, or ISO strings; date-only → noon UTC."""
    if value is None:
        return None
    if isinstance(value, datetime):
        dt = value
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        return dt.astimezone(UTC)
    if isinstance(value, date):
        return noon_utc_on(value)
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        # YYYY-MM-DD only (no time component) → noon UTC.
        if len(text) == 10 and text[4] == "-" and text[7] == "-":
            try:
                return noon_utc_on(date.fromisoformat(text))
            except ValueError as exc:
                raise ValueError("Invalid recorded_at date") from exc
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        try:
            parsed = datetime.fromisoformat(text)
        except ValueError as exc:
            raise ValueError("Invalid recorded_at datetime") from exc
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=UTC)
        return parsed.astimezone(UTC)
    raise ValueError("Invalid recorded_at value")
