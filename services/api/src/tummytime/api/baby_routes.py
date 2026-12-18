from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Body, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.babies.service import BabyService
from tummytime.care.service import CareService
from tummytime.deps import AuthContext, family_baby, get_db, require
from tummytime.models import Baby
from tummytime.schemas import (
    BabyBriefOut,
    BabyCreate,
    BabyOut,
    BabyUpdate,
    CareEventCreate,
    CareEventImportResult,
    CareEventOut,
    CareEventUpdate,
    CareStatsOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
    WrappedReportOut,
)

router = APIRouter(prefix="/api")


@router.get("/babies", response_model=list[BabyOut])
def list_babies(
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
) -> list[BabyOut]:
    return BabyService(db).list_babies(ctx.family_id)


@router.post("/babies", response_model=BabyOut)
def create_baby(
    body: BabyCreate,
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).create_baby(
        family_id=ctx.family_id, user_id=ctx.user.id, body=body
    )


@router.get("/babies/{baby_id}", response_model=BabyOut)
def get_baby(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).get_baby(baby)


@router.patch("/babies/{baby_id}", response_model=BabyOut)
def update_baby(
    baby_id: int,
    body: BabyUpdate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).update_baby(baby, body)


@router.put("/babies/{baby_id}/avatar", response_model=BabyOut)
@router.post("/babies/{baby_id}/avatar", response_model=BabyOut)
async def upload_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    data = await file.read()
    return BabyService(db).upload_avatar(baby, file, data)


@router.get("/babies/{baby_id}/avatar")
def get_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
):
    return BabyService(db).avatar_response(baby)


@router.delete("/babies/{baby_id}/avatar", response_model=BabyOut)
def delete_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).delete_avatar(baby)


@router.post("/babies/{baby_id}/events", response_model=CareEventOut)
def create_event(
    baby_id: int,
    body: CareEventCreate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareService(db).create_event(baby=baby, body=body, reporter=ctx.user)


@router.patch("/babies/{baby_id}/events/{event_id}", response_model=CareEventOut)
def update_event(
    baby_id: int,
    event_id: int,
    body: CareEventUpdate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareService(db).update_event(
        baby=baby, event_id=event_id, body=body, reporter=ctx.user
    )


@router.get("/babies/{baby_id}/events", response_model=list[CareEventOut])
def list_events(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    limit: int = 100,
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[CareEventOut]:
    return CareService(db).list_events(baby_id, limit=limit)


@router.get("/babies/{baby_id}/events/export.csv")
def export_events_csv(
    baby_id: int,
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
):
    return CareService(db).export_csv(baby_id, from_=from_, to=to)


@router.post("/babies/{baby_id}/events/import", response_model=CareEventImportResult)
async def import_events_csv(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventImportResult:
    raw = await file.read()
    return CareService(db).import_csv(
        baby_id=baby_id, reporter_id=ctx.user.id, raw=raw
    )


@router.delete("/babies/{baby_id}/events/{event_id}")
def delete_event(
    baby_id: int,
    event_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    CareService(db).delete_event(baby_id=baby_id, event_id=event_id)
    return {"status": "ok"}


@router.get("/babies/{baby_id}/tummytime-timer", response_model=TummytimeTimerStatusOut)
def get_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> TummytimeTimerStatusOut:
    return CareService(db).timer_status(baby_id)


@router.post("/babies/{baby_id}/tummytime-timer/start", response_model=TummytimeTimerOut)
def start_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    body: TummytimeTimerStart = Body(default_factory=TummytimeTimerStart),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> TummytimeTimerOut:
    return CareService(db).start_timer(baby_id=baby_id, user_id=ctx.user.id, body=body)


@router.post("/babies/{baby_id}/tummytime-timer/stop", response_model=CareEventOut)
def stop_tummytime_timer(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareService(db).stop_timer(baby=baby, reporter=ctx.user)


@router.get("/babies/{baby_id}/stats", response_model=CareStatsOut)
def care_stats(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    window: str = "today",
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> CareStatsOut:
    return CareService(db).stats(baby_id, window)


@router.get("/babies/{baby_id}/brief", response_model=BabyBriefOut)
def baby_brief(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    recent_limit: int = Query(default=10, ge=1, le=50),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> BabyBriefOut:
    return CareService(db).brief(baby=baby, ctx=ctx, recent_limit=recent_limit)


@router.get("/babies/{baby_id}/wrapped", response_model=WrappedReportOut)
def baby_wrapped(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    year: int | None = Query(default=None, ge=2000, le=2100),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> WrappedReportOut:
    return CareService(db).wrapped(
        baby=baby, year=year, tz_offset_minutes=tz_offset_minutes
    )
