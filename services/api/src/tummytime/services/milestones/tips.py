from sqlalchemy.orm import Session

from ...db.models import Baby
from ...gateways.milestones import MilestoneGateway
from ...schemas import TipOut
from ...utils.baby_age import baby_age_days
from .presenter import MilestonePresenter


class TipService:
    def __init__(self, db: Session) -> None:
        self._gateway = MilestoneGateway(db)

    def list_tips(self, baby: Baby, *, locale: str) -> list[TipOut]:
        return [MilestonePresenter.tip_out(tip, locale=locale) for tip in self._gateway.list_tips()]

    def today_tip(self, baby: Baby, *, locale: str) -> TipOut | None:
        tip = self._gateway.tip_for_age(baby_age_days(baby.birth_date))
        if tip is None:
            return None
        return MilestonePresenter.tip_out(tip, locale=locale)
