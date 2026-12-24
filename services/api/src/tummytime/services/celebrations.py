from datetime import UTC, date, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from ..db.models import Baby, BabyCelebration, User
from ..gateways.babies import BabyGateway
from ..gateways.celebrations import CelebrationGateway
from ..gateways.reminders import ReminderGateway
from ..i18n.locale import UserLocale
from ..i18n.notification_copy import NotificationCopy
from ..schemas import CelebrationOut, WrappedReportOut
from ..utils.baby_names import BabyNames
from ..utils.celebrations import BANNER_DAYS, CelebrationCalendar
from .care.wrapped import CareWrappedService
from .push import PushNotifier

PUSH_HOUR_START = 8
PUSH_HOUR_END = 21


class CelebrationService:
    """Notify parents when a baby reaches a time milestone, and serve the recap."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._babies = BabyGateway(db)
        self._celebrations = CelebrationGateway(db)
        self._families = ReminderGateway(db)
        self._push = PushNotifier(db)
        self._wrapped = CareWrappedService(db)

    def evaluate(self, now: datetime | None = None) -> int:
        now = self._aware(now or datetime.now(UTC))
        fired = 0
        for baby in self._babies.list_all_active():
            fired += self._evaluate_baby(baby, now)
        self._flush_pending_pushes(now)
        self._celebrations.commit()
        return fired

    def list_for_baby(self, baby: Baby, *, now: datetime | None = None) -> list[CelebrationOut]:
        now = self._aware(now or datetime.now(UTC))
        if not baby.active:
            return []
        self._evaluate_baby(baby, now)
        self._flush_pending_pushes(now)
        self._celebrations.commit()
        since = now.date() - timedelta(days=BANNER_DAYS)
        return [self._out(row) for row in self._celebrations.banner_rows(baby.id, since=since)]

    def wrapped(
        self,
        *,
        baby: Baby,
        key: str,
        tz_offset_minutes: int,
        locale: str,
        today: date | None = None,
        timezone: str | None = None,
    ) -> WrappedReportOut:
        milestone = CelebrationCalendar.get(baby.birth_date, key)
        on = today or datetime.now(UTC).date()
        if milestone is None or milestone.reached_on > on:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Celebration not found")
        return self._wrapped.wrapped_range(
            baby=baby,
            start_on=baby.birth_date,
            end_on=milestone.reached_on,
            tz_offset_minutes=tz_offset_minutes,
            locale=locale,
            timezone=timezone,
        )

    def _evaluate_baby(self, baby: Baby, now: datetime) -> int:
        fired = 0
        today = now.date()
        for milestone in CelebrationCalendar.reached(baby.birth_date, today):
            if self._celebrations.get_for_baby(baby.id, milestone.key) is not None:
                continue
            if CelebrationCalendar.within_grace(milestone.reached_on, today):
                row = self._celebrations.add(
                    BabyCelebration(
                        baby_id=baby.id,
                        key=milestone.key,
                        reached_on=milestone.reached_on,
                        notified_at=now,
                    )
                )
                self._notify_in_app(baby, row)
                fired += 1
            else:
                self._celebrations.add(
                    BabyCelebration(
                        baby_id=baby.id,
                        key=milestone.key,
                        reached_on=milestone.reached_on,
                    )
                )
        return fired

    def _notify_in_app(self, baby: Baby, row: BabyCelebration) -> None:
        url = f"/babies/{baby.id}/celebrate/{row.key}"
        for user in self._families.family_users(baby.family_id):
            if user.disabled_at is not None:
                continue
            title, body = self._copy(baby, row.key, user)
            self._push.record_user(
                user_id=user.id,
                kind="celebration",
                title=title,
                body=body,
                url=url,
            )

    def _flush_pending_pushes(self, now: datetime) -> None:
        if not self._in_push_window(now):
            return
        for row in self._celebrations.list_pending_push():
            baby = self._babies.get(row.baby_id)
            if baby is None or not baby.active:
                row.pushed_at = now
                continue
            url = f"/babies/{baby.id}/celebrate/{row.key}"
            for user in self._families.family_users(baby.family_id):
                if user.disabled_at is not None:
                    continue
                title, body = self._copy(baby, row.key, user)
                self._push.send_web_push(
                    user_id=user.id,
                    kind="celebration",
                    title=title,
                    body=body,
                    url=url,
                )
            row.pushed_at = now

    @staticmethod
    def _copy(baby: Baby, key: str, user: User) -> tuple[str, str]:
        locale = UserLocale.for_user(user)
        return NotificationCopy.celebration(
            key=key,
            baby_name=BabyNames.display(baby, locale),
            locale=locale,
        )

    @staticmethod
    def _out(row: BabyCelebration) -> CelebrationOut:
        return CelebrationOut(
            baby_id=row.baby_id,
            key=row.key,
            reached_on=row.reached_on,
            url=f"/babies/{row.baby_id}/celebrate/{row.key}",
        )

    @staticmethod
    def _in_push_window(now: datetime) -> bool:
        hour = CelebrationService._aware(now).hour
        return PUSH_HOUR_START <= hour < PUSH_HOUR_END

    @staticmethod
    def _aware(value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)
