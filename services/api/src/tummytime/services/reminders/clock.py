from datetime import UTC, datetime
from zoneinfo import ZoneInfo


class ReminderClock:
    """Shared reminder time helpers."""

    @staticmethod
    def aware(ts: datetime) -> datetime:
        if ts.tzinfo is None:
            return ts.replace(tzinfo=UTC)
        return ts.astimezone(UTC)

    @classmethod
    def hours_since(cls, ts: datetime | None, now: datetime) -> float | None:
        if ts is None:
            return None
        return (now - cls.aware(ts)).total_seconds() / 3600.0

    @staticmethod
    def in_quiet_hours(
        now: datetime, start: int | None, end: int | None, timezone: str | None = None
    ) -> bool:
        if start is None or end is None:
            return False
        hour = now.astimezone(ZoneInfo(timezone)).hour if timezone else now.hour
        if start == end:
            return False
        if start < end:
            return start <= hour < end
        return hour >= start or hour < end

    @classmethod
    def recently_fired(cls, last_fired_at: datetime | None, now: datetime) -> bool:
        if not last_fired_at:
            return False
        return (now - cls.aware(last_fired_at)).total_seconds() < 30 * 60
