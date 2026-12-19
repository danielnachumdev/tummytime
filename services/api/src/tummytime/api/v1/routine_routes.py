"""Age-aligned daily routine / סדר יום checklist endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...deps import AuthContext, family_baby, get_db, require
from ...schemas import RoutineCheckBody, RoutineItemOut, RoutineTodayOut
from ...services.routine.service import RoutineService

router = APIRouter(tags=["routine"])


@router.get("/babies/{baby_id}/routine/today", response_model=RoutineTodayOut)
def routine_today(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> RoutineTodayOut:
    return RoutineService(db).today(baby, locale=locale)


@router.post(
    "/babies/{baby_id}/routine/today/{item_key}/check",
    response_model=RoutineItemOut,
)
def routine_check(
    baby_id: int,
    item_key: str,
    body: RoutineCheckBody,
    baby: Baby = Depends(family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> RoutineItemOut:
    return RoutineService(db).check(
        baby, item_key=item_key, body=body, locale=locale
    )
