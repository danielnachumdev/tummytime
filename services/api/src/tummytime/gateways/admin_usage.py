from datetime import datetime

from sqlalchemy import func, select

from ..db.models import (
    ApiToken,
    Baby,
    BetaAccessRequest,
    CareEvent,
    Family,
    FamilyInvite,
    Measurement,
    Milestone,
    MilestoneMedia,
    PumpSession,
    PushSubscription,
    ReminderRule,
    ShareLink,
    Track,
    User,
)
from .base import BaseGateway


class AdminUsageGateway(BaseGateway[Family]):
    """Aggregate reads for the admin usage overview. Never selects identity columns."""

    model = Family

    def _count(self, model: type, *where) -> int:
        stmt = select(func.count()).select_from(model)
        for clause in where:
            stmt = stmt.where(clause)
        return int(self._db.scalar(stmt) or 0)

    def count_families(self) -> int:
        return self._count(Family)

    def count_users(self, *, disabled: bool | None = None) -> int:
        if disabled is None:
            return self._count(User)
        clause = User.disabled_at.is_not(None) if disabled else User.disabled_at.is_(None)
        return self._count(User, clause)

    def count_babies(self) -> int:
        return self._count(Baby)

    def family_preferences(self) -> list[tuple[int, str | None]]:
        return [
            (row[0], row[1])
            for row in self._db.execute(select(Family.id, Family.preferences_json)).all()
        ]

    def family_ids_with_pump_sessions(self) -> set[int]:
        return set(self._db.scalars(select(PumpSession.family_id).distinct()).all())

    def active_family_count(self, since: datetime, until: datetime) -> int:
        stmt = (
            select(func.count(func.distinct(Baby.family_id)))
            .select_from(CareEvent)
            .join(Baby, Baby.id == CareEvent.baby_id)
            .where(CareEvent.recorded_at >= since, CareEvent.recorded_at <= until)
        )
        return int(self._db.scalar(stmt) or 0)

    def beta_requests_by_status(self) -> dict[str, int]:
        rows = self._db.execute(
            select(BetaAccessRequest.status, func.count()).group_by(BetaAccessRequest.status)
        ).all()
        return {status: int(count) for status, count in rows}

    def invite_windows(self) -> list[tuple[datetime | None, datetime]]:
        return [
            (row[0], row[1])
            for row in self._db.execute(
                select(FamilyInvite.accepted_at, FamilyInvite.expires_at)
            ).all()
        ]

    def care_events_in_window(self, since: datetime, until: datetime) -> list[tuple[str, datetime]]:
        rows = self._db.execute(
            select(CareEvent.kind, CareEvent.recorded_at).where(
                CareEvent.recorded_at >= since, CareEvent.recorded_at <= until
            )
        ).all()
        return [(row[0], row[1]) for row in rows]

    def count_created_since(self, model: type, since: datetime) -> int:
        return self._count(model, model.created_at >= since)

    def count_growth_since(self, since: datetime) -> int:
        return self.count_created_since(Measurement, since)

    def count_milestones_since(self, since: datetime) -> int:
        return self.count_created_since(Milestone, since)

    def count_media_since(self, since: datetime) -> int:
        return self.count_created_since(MilestoneMedia, since)

    def count_pump_sessions_since(self, since: datetime) -> int:
        return self._count(PumpSession, PumpSession.recorded_at >= since)

    def count_media(self) -> int:
        return self._count(MilestoneMedia)

    def count_push_subscriptions(self) -> int:
        return self._count(PushSubscription)

    def count_enabled_reminders(self) -> int:
        return self._count(ReminderRule, ReminderRule.enabled.is_(True))

    def count_tokens(self, *, revoked: bool) -> int:
        clause = ApiToken.revoked_at.is_not(None) if revoked else ApiToken.revoked_at.is_(None)
        return self._count(ApiToken, clause)

    def share_link_windows(self) -> list[tuple[datetime | None, datetime | None]]:
        return [
            (row[0], row[1])
            for row in self._db.execute(select(ShareLink.revoked_at, ShareLink.expires_at)).all()
        ]

    def count_tracks(self) -> int:
        return self._count(Track)
