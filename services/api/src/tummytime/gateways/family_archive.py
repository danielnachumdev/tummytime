from sqlalchemy import func, select

from ..db.models import (
    Baby,
    BabyCelebration,
    CareEvent,
    Family,
    FamilyMembership,
    FeedTimer,
    Measurement,
    Milestone,
    MilestoneMedia,
    PumpSession,
    ReminderRule,
    RoutineDayCheck,
    SleepTimer,
    Track,
    TummytimeTimer,
    User,
)
from .base import BaseGateway


class FamilyArchiveGateway(BaseGateway[Family]):
    """Read and write family-owned rows for zip export and restore."""

    model = Family

    def members(self, family_id: int) -> list[User]:
        return list(
            self._db.scalars(
                select(User)
                .join(FamilyMembership, FamilyMembership.user_id == User.id)
                .where(FamilyMembership.family_id == family_id)
                .order_by(User.id.asc())
            ).all()
        )

    def babies(self, family_id: int) -> list[Baby]:
        return list(
            self._db.scalars(
                select(Baby).where(Baby.family_id == family_id).order_by(Baby.id.asc())
            ).all()
        )

    def baby_ids(self, family_id: int) -> list[int]:
        return list(self._db.scalars(select(Baby.id).where(Baby.family_id == family_id)))

    def care_events(self, baby_ids: list[int]) -> list[CareEvent]:
        return self._by_baby(CareEvent, baby_ids)

    def measurements(self, baby_ids: list[int]) -> list[Measurement]:
        return self._by_baby(Measurement, baby_ids)

    def timers(self, baby_ids: list[int]) -> list[TummytimeTimer]:
        return self._by_baby(TummytimeTimer, baby_ids)

    def sleep_timers(self, baby_ids: list[int]) -> list[SleepTimer]:
        return self._by_baby(SleepTimer, baby_ids)

    def feed_timers(self, baby_ids: list[int]) -> list[FeedTimer]:
        return self._by_baby(FeedTimer, baby_ids)

    def milestones(self, baby_ids: list[int]) -> list[Milestone]:
        return self._by_baby(Milestone, baby_ids)

    def milestone_media(self, milestone_ids: list[int]) -> list[MilestoneMedia]:
        if not milestone_ids:
            return []
        return list(
            self._db.scalars(
                select(MilestoneMedia)
                .where(MilestoneMedia.milestone_id.in_(milestone_ids))
                .order_by(MilestoneMedia.id.asc())
            ).all()
        )

    def routine_checks(self, baby_ids: list[int]) -> list[RoutineDayCheck]:
        return self._by_baby(RoutineDayCheck, baby_ids)

    def celebrations(self, baby_ids: list[int]) -> list[BabyCelebration]:
        return self._by_baby(BabyCelebration, baby_ids)

    def reminder_rules(self, family_id: int) -> list[ReminderRule]:
        return list(
            self._db.scalars(
                select(ReminderRule)
                .where(ReminderRule.family_id == family_id)
                .order_by(ReminderRule.id.asc())
            ).all()
        )

    def pump_sessions(self, family_id: int) -> list[PumpSession]:
        return list(
            self._db.scalars(
                select(PumpSession)
                .where(PumpSession.family_id == family_id)
                .order_by(PumpSession.id.asc())
            ).all()
        )

    def tracks(self, family_id: int) -> list[Track]:
        return list(
            self._db.scalars(
                select(Track).where(Track.family_id == family_id).order_by(Track.id.asc())
            ).all()
        )

    def has_records(self, family_id: int) -> bool:
        babies = self._count(Baby, Baby.family_id == family_id)
        tracks = self._count(Track, Track.family_id == family_id)
        pumps = self._count(PumpSession, PumpSession.family_id == family_id)
        return babies > 0 or tracks > 0 or pumps > 0

    def id_taken(self, model: type, ident: int) -> bool:
        return self._db.get(model, ident) is not None

    def member_ids(self, family_id: int) -> set[int]:
        return {
            user_id
            for user_id in self._db.scalars(
                select(FamilyMembership.user_id).where(FamilyMembership.family_id == family_id)
            )
        }

    def member_ids_by_email(self, family_id: int) -> dict[str, int]:
        rows = self._db.execute(
            select(User.email, User.id)
            .join(FamilyMembership, FamilyMembership.user_id == User.id)
            .where(FamilyMembership.family_id == family_id)
        ).all()
        return {str(email).lower(): int(user_id) for email, user_id in rows}

    def _by_baby[RowT](self, model: type[RowT], baby_ids: list[int]) -> list[RowT]:
        if not baby_ids:
            return []
        return list(
            self._db.scalars(
                select(model).where(model.baby_id.in_(baby_ids)).order_by(model.id.asc())
            ).all()
        )

    def _count(self, model: type, clause: object) -> int:
        return int(self._db.scalar(select(func.count()).select_from(model).where(clause)) or 0)
