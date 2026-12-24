from datetime import UTC, datetime

from sqlalchemy.orm import Session

from ...auth.deps import AuthContext
from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...gateways.care import CareGateway
from ...i18n.locale import UserLocale
from ...schemas import BabyBriefOut, BabyBriefReminderOut
from ...utils.baby_age import baby_age_days
from ...utils.baby_names import BabyNames
from ...utils.user_timezone import local_date_for_user
from .presenter import CarePresenter
from .stats import CareStatsService


class CareBriefService:
    def __init__(self, db: Session) -> None:
        self._gateway = CareGateway(db)
        self._present = CarePresenter(self._gateway)

    def brief(self, *, baby: Baby, ctx: AuthContext, recent_limit: int) -> BabyBriefOut:
        now = datetime.now(UTC)
        events = self._gateway.list_events(baby.id)
        last_by_kind = CareStatsService.last_by_kind(events)
        return BabyBriefOut(
            baby_id=baby.id,
            baby_name=BabyNames.display(baby, UserLocale.for_user(ctx.user)),
            age_days=baby_age_days(baby.birth_date, on=local_date_for_user(ctx.user)),
            as_of=now,
            last_by_kind=last_by_kind,
            hours_since=CareStatsService.hours_since(last_by_kind, now),
            recent_events=[self._present.event_out(event) for event in events[:recent_limit]],
            reminders=self._reminders(baby, ctx),
        )

    def _reminders(self, baby: Baby, ctx: AuthContext) -> list[BabyBriefReminderOut] | None:
        if Permission.REMINDERS_MANAGE not in ctx.permissions:
            return None
        rows = self._gateway.list_reminder_rules(ctx.family_id, baby.id)
        return [
            BabyBriefReminderOut(
                id=row.id,
                kind=row.kind,
                enabled=row.enabled,
                baby_id=row.baby_id,
                threshold_hours=row.threshold_hours,
                cadence_days=row.cadence_days,
                last_fired_at=row.last_fired_at,
            )
            for row in rows
        ]
