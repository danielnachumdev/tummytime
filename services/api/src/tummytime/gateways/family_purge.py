from sqlalchemy import delete, or_, select, update

from ..db.models import (
    Baby,
    BabyCelebration,
    BetaAccessRequest,
    CareEvent,
    Family,
    FamilyInvite,
    FamilyMembership,
    FeedTimer,
    Measurement,
    Milestone,
    MilestoneMedia,
    Notification,
    PumpSession,
    ReminderRule,
    RoutineDayCheck,
    ShareLink,
    SleepTimer,
    Track,
    TummytimeTimer,
    User,
)
from ..utils.media_thumbs import thumb_storage_key_for
from .base import BaseGateway


class FamilyPurgeGateway(BaseGateway[Family]):
    """Rows and media keys removed when a family is purged."""

    model = Family

    def baby_ids_for_family(self, family_id: int) -> list[int]:
        return list(self._db.scalars(select(Baby.id).where(Baby.family_id == family_id)))

    def milestone_ids_for_babies(self, baby_ids: list[int]) -> list[int]:
        if not baby_ids:
            return []
        return list(self._db.scalars(select(Milestone.id).where(Milestone.baby_id.in_(baby_ids))))

    def media_storage_keys(self, milestone_ids: list[int]) -> list[str]:
        if not milestone_ids:
            return []
        keys: list[str] = []
        rows = self._db.execute(
            select(MilestoneMedia.storage_key, MilestoneMedia.thumb_storage_key).where(
                MilestoneMedia.milestone_id.in_(milestone_ids)
            )
        ).all()
        for storage_key, thumb_key in rows:
            keys.append(storage_key)
            keys.append(thumb_key or thumb_storage_key_for(storage_key))
        return keys

    def avatar_storage_keys(self, family_id: int) -> list[str]:
        return [
            key
            for key in self._db.scalars(
                select(Baby.avatar_storage_key).where(Baby.family_id == family_id)
            )
            if key
        ]

    def track_storage_keys(self, family_id: int) -> list[str]:
        return [
            key
            for key in self._db.scalars(
                select(Track.storage_key).where(Track.family_id == family_id)
            )
            if key
        ]

    def member_ids(self, family_id: int) -> list[int]:
        return list(
            self._db.scalars(
                select(FamilyMembership.user_id).where(FamilyMembership.family_id == family_id)
            )
        )

    def users_by_ids(self, user_ids: list[int]) -> list[User]:
        return list(self._db.scalars(select(User).where(User.id.in_(user_ids))))

    def clear_family_content(self, family_id: int) -> None:
        """Remove babies, care records, media keys' rows, and family tracks.

        Keeps the family, memberships, invites, and member accounts.
        """
        baby_ids = self.baby_ids_for_family(family_id)
        milestone_ids = self.milestone_ids_for_babies(baby_ids)
        self._delete_baby_rows(family_id, baby_ids, milestone_ids)
        self._db.execute(delete(PumpSession).where(PumpSession.family_id == family_id))

    def delete_family_rows(
        self,
        family_id: int,
        baby_ids: list[int],
        milestone_ids: list[int],
        member_ids: list[int],
    ) -> None:
        self._delete_baby_rows(family_id, baby_ids, milestone_ids)
        self._delete_family_records(family_id, member_ids)

    def _delete_baby_rows(
        self, family_id: int, baby_ids: list[int], milestone_ids: list[int]
    ) -> None:
        if milestone_ids:
            self._db.execute(
                delete(MilestoneMedia).where(MilestoneMedia.milestone_id.in_(milestone_ids))
            )
        if baby_ids:
            self._delete_rows_for_babies(baby_ids)
        self._delete_baby_links(family_id, baby_ids)
        self._db.execute(delete(Track).where(Track.family_id == family_id))
        self._db.execute(delete(Baby).where(Baby.family_id == family_id))

    def _delete_rows_for_babies(self, baby_ids: list[int]) -> None:
        self._db.execute(delete(Milestone).where(Milestone.baby_id.in_(baby_ids)))
        self._db.execute(delete(Measurement).where(Measurement.baby_id.in_(baby_ids)))
        self._db.execute(delete(SleepTimer).where(SleepTimer.baby_id.in_(baby_ids)))
        self._db.execute(delete(FeedTimer).where(FeedTimer.baby_id.in_(baby_ids)))
        self._db.execute(delete(CareEvent).where(CareEvent.baby_id.in_(baby_ids)))
        self._db.execute(delete(TummytimeTimer).where(TummytimeTimer.baby_id.in_(baby_ids)))
        self._db.execute(delete(RoutineDayCheck).where(RoutineDayCheck.baby_id.in_(baby_ids)))
        self._db.execute(delete(BabyCelebration).where(BabyCelebration.baby_id.in_(baby_ids)))

    def _delete_baby_links(self, family_id: int, baby_ids: list[int]) -> None:
        share_clause = ShareLink.family_id == family_id
        reminder_clause = ReminderRule.family_id == family_id
        if baby_ids:
            share_clause = or_(share_clause, ShareLink.baby_id.in_(baby_ids))
            reminder_clause = or_(reminder_clause, ReminderRule.baby_id.in_(baby_ids))
        self._db.execute(delete(ShareLink).where(share_clause))
        self._db.execute(delete(ReminderRule).where(reminder_clause))

    def _delete_family_records(self, family_id: int, member_ids: list[int]) -> None:
        self._db.execute(
            update(BetaAccessRequest)
            .where(BetaAccessRequest.family_id == family_id)
            .values(family_id=None, invite_id=None)
        )
        self._db.execute(delete(PumpSession).where(PumpSession.family_id == family_id))
        self._db.execute(delete(FamilyInvite).where(FamilyInvite.family_id == family_id))
        self._db.execute(delete(Notification).where(Notification.user_id.in_(member_ids)))
        self._db.execute(delete(FamilyMembership).where(FamilyMembership.family_id == family_id))
        self._db.execute(delete(Family).where(Family.id == family_id))
