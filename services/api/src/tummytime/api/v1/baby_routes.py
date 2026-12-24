from datetime import datetime

from fastapi import APIRouter, Body, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...db.session import get_db
from ...i18n.locale import UserLocale
from ...schemas import (
    BabyBriefOut,
    BabyCreate,
    BabyOut,
    BabyUpdate,
    CareEventCreate,
    CareEventImportResult,
    CareEventOut,
    CareEventUpdate,
    CareStatsOut,
    CelebrationOut,
    FeedTimerOut,
    FeedTimerStart,
    FeedTimerStatusOut,
    FeedTimerStop,
    SleepTimerOut,
    SleepTimerStart,
    SleepTimerStatusOut,
    SleepTimerStop,
    SleepTimerStopOut,
    TummytimeTimerOut,
    TummytimeTimerStart,
    TummytimeTimerStatusOut,
    WrappedReportOut,
)
from ...services.babies import BabyService
from ...services.care import (
    CareBriefService,
    CareCsvService,
    CareEventService,
    CareFeedTimerService,
    CareSleepTimerService,
    CareStatsService,
    CareTimerService,
    CareWrappedService,
)
from ...services.celebrations import CelebrationService
from ...utils.user_timezone import iana_for_user, local_date_for_user

router = APIRouter()


@router.get("/babies", response_model=list[BabyOut])
def list_babies(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
) -> list[BabyOut]:
    return BabyService(db).list_babies(ctx.family_id, on=local_date_for_user(ctx.user))


@router.post("/babies", response_model=BabyOut)
def create_baby(
    body: BabyCreate,
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).create_baby(family_id=ctx.family_id, user_id=ctx.user.id, body=body)


@router.get("/babies/{baby_id}", response_model=BabyOut)
def get_baby(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).get_baby(baby, on=local_date_for_user(ctx.user))


@router.patch("/babies/{baby_id}", response_model=BabyOut)
def update_baby(
    baby_id: int,
    body: BabyUpdate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).update_baby(baby, body)


@router.put("/babies/{baby_id}/avatar", response_model=BabyOut)
@router.post("/babies/{baby_id}/avatar", response_model=BabyOut)
async def upload_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    data = await file.read()
    return BabyService(db).upload_avatar(baby, file, data)


@router.get("/babies/{baby_id}/avatar")
def get_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
):
    return BabyService(db).avatar_response(baby)


@router.delete("/babies/{baby_id}/avatar", response_model=BabyOut)
def delete_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return BabyService(db).delete_avatar(baby)


@router.post("/babies/{baby_id}/events", response_model=CareEventOut)
def create_event(
    baby_id: int,
    body: CareEventCreate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareEventService(db).create_event(baby=baby, body=body, reporter=ctx.user)


@router.patch("/babies/{baby_id}/events/{event_id}", response_model=CareEventOut)
def update_event(
    baby_id: int,
    event_id: int,
    body: CareEventUpdate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareEventService(db).update_event(
        baby=baby, event_id=event_id, body=body, reporter=ctx.user
    )


@router.get("/babies/{baby_id}/events", response_model=list[CareEventOut])
def list_events(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    limit: int = 100,
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[CareEventOut]:
    return CareEventService(db).list_events(baby_id, limit=limit, from_=from_, to=to)


@router.get("/babies/{baby_id}/events/export.csv")
def export_events_csv(
    baby_id: int,
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
):
    return CareCsvService(db).export_csv(baby_id, from_=from_, to=to)


@router.post("/babies/{baby_id}/events/import", response_model=CareEventImportResult)
async def import_events_csv(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventImportResult:
    raw = await file.read()
    return CareCsvService(db).import_csv(baby_id=baby_id, reporter_id=ctx.user.id, raw=raw)


@router.delete("/babies/{baby_id}/events/{event_id}")
def delete_event(
    baby_id: int,
    event_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    CareEventService(db).delete_event(baby_id=baby_id, event_id=event_id)
    return {"status": "ok"}


@router.get("/babies/{baby_id}/tummytime-timer", response_model=TummytimeTimerStatusOut)
def get_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> TummytimeTimerStatusOut:
    return CareTimerService(db).timer_status(baby_id)


@router.post("/babies/{baby_id}/tummytime-timer/start", response_model=TummytimeTimerOut)
def start_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    body: TummytimeTimerStart = Body(default_factory=TummytimeTimerStart),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> TummytimeTimerOut:
    return CareTimerService(db).start_timer(baby_id=baby_id, user_id=ctx.user.id, body=body)


@router.post("/babies/{baby_id}/tummytime-timer/stop", response_model=CareEventOut)
def stop_tummytime_timer(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareTimerService(db).stop_timer(baby=baby, reporter=ctx.user)


@router.get("/babies/{baby_id}/sleep-timer", response_model=SleepTimerStatusOut)
def get_sleep_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> SleepTimerStatusOut:
    return CareSleepTimerService(db).timer_status(baby_id)


@router.post("/babies/{baby_id}/sleep-timer/start", response_model=SleepTimerOut)
def start_sleep_timer(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    body: SleepTimerStart = Body(default_factory=SleepTimerStart),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> SleepTimerOut:
    return CareSleepTimerService(db).start_timer(baby=baby, user=ctx.user, body=body)


@router.post("/babies/{baby_id}/sleep-timer/stop", response_model=SleepTimerStopOut)
def stop_sleep_timer(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    body: SleepTimerStop = Body(default_factory=SleepTimerStop),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> SleepTimerStopOut:
    return CareSleepTimerService(db).stop_timer(baby=baby, reporter=ctx.user, body=body)


@router.post("/babies/{baby_id}/sleep-timer/cancel")
def cancel_sleep_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    CareSleepTimerService(db).cancel_timer(baby_id=baby_id)
    return {"status": "ok"}


@router.get("/babies/{baby_id}/feed-timer", response_model=FeedTimerStatusOut)
def get_feed_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> FeedTimerStatusOut:
    return CareFeedTimerService(db).timer_status(baby_id)


@router.post("/babies/{baby_id}/feed-timer/start", response_model=FeedTimerOut)
def start_feed_timer(
    baby_id: int,
    body: FeedTimerStart,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> FeedTimerOut:
    return CareFeedTimerService(db).start_timer(baby=baby, user=ctx.user, body=body)


@router.post("/babies/{baby_id}/feed-timer/stop", response_model=CareEventOut)
def stop_feed_timer(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    body: FeedTimerStop = Body(default_factory=FeedTimerStop),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    return CareFeedTimerService(db).stop_timer(baby=baby, reporter=ctx.user, body=body)


@router.post("/babies/{baby_id}/feed-timer/cancel")
def cancel_feed_timer(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    CareFeedTimerService(db).cancel_timer(baby_id=baby_id)
    return {"status": "ok"}


@router.get("/babies/{baby_id}/stats", response_model=CareStatsOut)
def care_stats(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    window: str = "today",
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> CareStatsOut:
    return CareStatsService(db).stats(baby_id, window, tz_offset_minutes, user=ctx.user)


@router.get("/babies/{baby_id}/brief", response_model=BabyBriefOut)
def baby_brief(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    recent_limit: int = Query(default=10, ge=1, le=50),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> BabyBriefOut:
    return CareBriefService(db).brief(baby=baby, ctx=ctx, recent_limit=recent_limit)


@router.get("/babies/{baby_id}/wrapped", response_model=WrappedReportOut)
def baby_wrapped(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    year: int | None = Query(default=None, ge=2000, le=2100),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> WrappedReportOut:
    return CareWrappedService(db).wrapped(
        baby=baby,
        year=year,
        tz_offset_minutes=tz_offset_minutes,
        locale=UserLocale.for_user(ctx.user),
        timezone=iana_for_user(ctx.user),
    )


@router.get("/babies/{baby_id}/celebrations", response_model=list[CelebrationOut])
def list_celebrations(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[CelebrationOut]:
    return CelebrationService(db).list_for_baby(baby)


@router.get(
    "/babies/{baby_id}/celebrations/{key}/wrapped",
    response_model=WrappedReportOut,
)
def celebration_wrapped(
    baby_id: int,
    key: str,
    baby: Baby = Depends(AuthDeps.family_baby),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> WrappedReportOut:
    return CelebrationService(db).wrapped(
        baby=baby,
        key=key,
        tz_offset_minutes=tz_offset_minutes,
        locale=UserLocale.for_user(ctx.user),
        timezone=iana_for_user(ctx.user),
    )
