import os
from collections import Counter
from datetime import UTC, datetime, time, timedelta
from pathlib import Path

from sqlalchemy.orm import Session

from ...config import get_settings
from ...db.models import Family
from ...gateways.admin_usage import AdminUsageGateway
from ...schemas import AdminUsageOut, UsageCountOut, UsageDayCountOut
from ..family_preferences import (
    read_feed_logging,
    read_onboarding_complete,
    read_pumping_enabled,
)

MIN_WINDOW_DAYS = 1
MAX_WINDOW_DAYS = 90
BETA_STATUSES = ("pending", "approved", "rejected", "waitlisted")
FEED_LOGGING_MODES = ("timestamp", "timer")


def clamp_window(days: int) -> int:
    return max(MIN_WINDOW_DAYS, min(days, MAX_WINDOW_DAYS))


def _aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


class AdminUsageService:
    """Instance-wide counts for the admin console. Output carries no identity."""

    def __init__(self, db: Session, media_root: Path | None = None) -> None:
        self._gateway = AdminUsageGateway(db)
        self._media_root = media_root or Path(get_settings().media_local_root)

    def overview(self, *, window_days: int) -> AdminUsageOut:
        days = clamp_window(window_days)
        now = datetime.now(UTC)
        since = self._window_start(now, days)
        events = self._gateway.care_events_in_window(since, now)
        onboarded, pumping, feed_mix = self._family_preferences()
        invites_open, invites_consumed = self._invite_mix(now)
        beta = self._gateway.beta_requests_by_status()
        return AdminUsageOut(
            window_days=days,
            generated_at=now,
            families_count=self._gateway.count_families(),
            families_active_in_window=self._gateway.active_family_count(since, now),
            users_count=self._gateway.count_users(),
            users_enabled=self._gateway.count_users(disabled=False),
            users_disabled=self._gateway.count_users(disabled=True),
            babies_count=self._gateway.count_babies(),
            beta_requests_by_status=[
                UsageCountOut(key=status, count=beta.get(status, 0)) for status in BETA_STATUSES
            ],
            invites_open=invites_open,
            invites_consumed=invites_consumed,
            care_events_in_window=len(events),
            care_events_by_kind=self._ranked(Counter(kind for kind, _ in events)),
            care_events_by_day=self._day_series([at for _, at in events], days=days, now=now),
            growth_entries_in_window=self._gateway.count_growth_since(since),
            milestones_in_window=self._gateway.count_milestones_since(since),
            media_in_window=self._gateway.count_media_since(since),
            pump_sessions_in_window=self._gateway.count_pump_sessions_since(since),
            onboarding_completed=onboarded,
            pumping_enabled=pumping,
            feed_logging_mix=[
                UsageCountOut(key=mode, count=feed_mix[mode]) for mode in FEED_LOGGING_MODES
            ],
            push_subscriptions_count=self._gateway.count_push_subscriptions(),
            reminders_enabled=self._gateway.count_enabled_reminders(),
            tokens_active=self._gateway.count_tokens(revoked=False),
            tokens_revoked=self._gateway.count_tokens(revoked=True),
            share_links_active=self._active_share_links(now),
            tracks_count=self._gateway.count_tracks(),
            media_count=self._gateway.count_media(),
            media_bytes=self._media_bytes(),
        )

    def _family_preferences(self) -> tuple[int, int, Counter[str]]:
        pumping_families = self._gateway.family_ids_with_pump_sessions()
        onboarded = 0
        pumping = 0
        feed_mix: Counter[str] = Counter()
        for family_id, raw in self._gateway.family_preferences():
            family = Family(id=family_id, preferences_json=raw)
            onboarded += read_onboarding_complete(family)
            pumping += read_pumping_enabled(family, family_id in pumping_families)
            feed_mix[read_feed_logging(family)] += 1
        return onboarded, pumping, feed_mix

    def _invite_mix(self, now: datetime) -> tuple[int, int]:
        open_count = 0
        consumed = 0
        for accepted_at, expires_at in self._gateway.invite_windows():
            if accepted_at is not None:
                consumed += 1
            elif _aware(expires_at) > now:
                open_count += 1
        return open_count, consumed

    def _active_share_links(self, now: datetime) -> int:
        return sum(
            1
            for revoked_at, expires_at in self._gateway.share_link_windows()
            if revoked_at is None and (expires_at is None or _aware(expires_at) > now)
        )

    def _media_bytes(self) -> int:
        if not self._media_root.is_dir():
            return 0
        total = 0
        for folder, _dirs, files in os.walk(self._media_root):
            for name in files:
                try:
                    total += (Path(folder) / name).stat().st_size
                except OSError:
                    continue
        return total

    @staticmethod
    def _ranked(counts: Counter[str]) -> list[UsageCountOut]:
        ranked = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
        return [UsageCountOut(key=key, count=count) for key, count in ranked]

    @staticmethod
    def _window_start(now: datetime, days: int) -> datetime:
        """UTC midnight ``days - 1`` days ago, so the window matches the day series."""
        first_day = now.date() - timedelta(days=days - 1)
        return datetime.combine(first_day, time.min, tzinfo=UTC)

    @staticmethod
    def _day_series(stamps: list[datetime], *, days: int, now: datetime) -> list[UsageDayCountOut]:
        start = now.date() - timedelta(days=days - 1)
        counts = Counter(_aware(stamp).date() for stamp in stamps)
        series = (start + timedelta(days=offset) for offset in range(days))
        return [UsageDayCountOut(day=day, count=counts[day]) for day in series]
