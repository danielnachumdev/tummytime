import logging
import shutil
from pathlib import Path

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from tummytime.admin.account_access import disable_user
from tummytime.config import get_settings
from tummytime.models import (
    Baby,
    CareEvent,
    Family,
    FamilyInvite,
    FamilyMembership,
    Measurement,
    Milestone,
    MilestoneMedia,
    Notification,
    ReminderRule,
    Track,
    User,
)

logger = logging.getLogger(__name__)


def purge_family(db: Session, family: Family) -> list[int]:
    """Delete a family with all of its data and media; return former member ids.

    Former members are left without a family and disabled (sessions, API tokens
    and push subscriptions revoked) until an app admin moves and re-enables them.
    """
    family_id = family.id
    baby_ids = list(db.scalars(select(Baby.id).where(Baby.family_id == family_id)))
    milestone_ids = list(
        db.scalars(select(Milestone.id).where(Milestone.baby_id.in_(baby_ids)))
    )

    storage_keys: list[str] = []
    storage_keys += db.scalars(
        select(MilestoneMedia.storage_key).where(
            MilestoneMedia.milestone_id.in_(milestone_ids)
        )
    ).all()
    storage_keys += [
        key
        for key in db.scalars(
            select(Baby.avatar_storage_key).where(Baby.family_id == family_id)
        )
        if key
    ]
    storage_keys += [
        key
        for key in db.scalars(
            select(Track.storage_key).where(Track.family_id == family_id)
        )
        if key
    ]

    member_ids = list(
        db.scalars(
            select(FamilyMembership.user_id).where(FamilyMembership.family_id == family_id)
        )
    )

    db.execute(delete(MilestoneMedia).where(MilestoneMedia.milestone_id.in_(milestone_ids)))
    db.execute(delete(Milestone).where(Milestone.baby_id.in_(baby_ids)))
    db.execute(delete(Measurement).where(Measurement.baby_id.in_(baby_ids)))
    db.execute(delete(CareEvent).where(CareEvent.baby_id.in_(baby_ids)))
    db.execute(
        delete(ReminderRule).where(
            or_(ReminderRule.family_id == family_id, ReminderRule.baby_id.in_(baby_ids))
        )
    )
    db.execute(delete(Track).where(Track.family_id == family_id))
    db.execute(delete(Baby).where(Baby.family_id == family_id))
    db.execute(delete(FamilyInvite).where(FamilyInvite.family_id == family_id))
    # Inbox entries reference the deleted babies by name.
    db.execute(delete(Notification).where(Notification.user_id.in_(member_ids)))
    db.execute(delete(FamilyMembership).where(FamilyMembership.family_id == family_id))
    for user in db.scalars(select(User).where(User.id.in_(member_ids))):
        disable_user(db, user)
    db.execute(delete(Family).where(Family.id == family_id))
    db.commit()

    _remove_media(family_id, storage_keys)
    return member_ids


def _remove_media(family_id: int, storage_keys: list[str]) -> None:
    root = Path(get_settings().media_local_root).resolve()
    for key in storage_keys:
        path = (root / key).resolve()
        if root not in path.parents:
            continue
        try:
            path.unlink(missing_ok=True)
        except OSError:
            logger.warning("Could not delete media file for family %s", family_id)
    family_dir = (root / str(family_id)).resolve()
    if family_dir.parent == root and family_dir.is_dir():
        shutil.rmtree(family_dir, ignore_errors=True)
