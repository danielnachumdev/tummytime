"""Age-aligned daily routine / סדר יום checklist endpoints."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...db.session import get_db
from ...schemas import RoutineCheckBody, RoutineItemOut, RoutineTodayOut
from ...services.routine import RoutineService
from ...utils.user_timezone import local_date_for_user

router = APIRouter(tags=["routine"])


@router.get("/babies/{baby_id}/routine/today", response_model=RoutineTodayOut)
def routine_today(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> RoutineTodayOut:
    return RoutineService(db).today(baby, locale=locale, on=local_date_for_user(ctx.user))


@router.post(
    "/babies/{baby_id}/routine/today/{item_key}/check",
    response_model=RoutineItemOut,
)
def routine_check(
    baby_id: int,
    item_key: str,
    body: RoutineCheckBody,
    baby: Baby = Depends(AuthDeps.family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> RoutineItemOut:
    return RoutineService(db).check(
        baby, item_key=item_key, body=body, locale=locale, on=local_date_for_user(ctx.user)
    )
