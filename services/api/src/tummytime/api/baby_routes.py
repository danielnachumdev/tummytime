from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from tummytime.deps import AuthContext, auth_ctx, baby_age_days, get_db, require_baby
from tummytime.models import Baby, CareEvent
from tummytime.schemas import (
    BabyCreate,
    BabyOut,
    BabyUpdate,
    CareEventCreate,
    CareEventOut,
    CareStatsOut,
)

router = APIRouter(prefix="/api")


def _baby_out(baby: Baby) -> BabyOut:
    return BabyOut(
        id=baby.id,
        family_id=baby.family_id,
        name=baby.name,
        birth_date=baby.birth_date,
        sex=baby.sex,
        notes=baby.notes,
        active=baby.active,
        age_days=baby_age_days(baby.birth_date),
    )


@router.get("/babies", response_model=list[BabyOut])
def list_babies(
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> list[BabyOut]:
    babies = (
        db.query(Baby)
        .filter(Baby.family_id == ctx.family_id)
        .order_by(Baby.active.desc(), Baby.birth_date.desc())
        .all()
    )
    return [_baby_out(b) for b in babies]


@router.post("/babies", response_model=BabyOut)
def create_baby(
    body: BabyCreate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> BabyOut:
    baby = Baby(
        family_id=ctx.family_id,
        name=body.name.strip(),
        birth_date=body.birth_date,
        sex=body.sex,
        notes=body.notes,
        active=True,
    )
    db.add(baby)
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


@router.get("/babies/{baby_id}", response_model=BabyOut)
def get_baby(
    baby_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> BabyOut:
    return _baby_out(require_baby(baby_id, ctx, db))


@router.patch("/babies/{baby_id}", response_model=BabyOut)
def update_baby(
    baby_id: int,
    body: BabyUpdate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> BabyOut:
    baby = require_baby(baby_id, ctx, db)
    if body.name is not None:
        baby.name = body.name.strip()
    if body.birth_date is not None:
        baby.birth_date = body.birth_date
    if body.sex is not None:
        baby.sex = body.sex
    if body.notes is not None:
        baby.notes = body.notes
    if body.active is not None:
        baby.active = body.active
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


@router.post("/babies/{baby_id}/events", response_model=CareEventOut)
def create_event(
    baby_id: int,
    body: CareEventCreate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> CareEventOut:
    require_baby(baby_id, ctx, db)
    recorded = body.recorded_at or datetime.now(UTC)
    event = CareEvent(
        baby_id=baby_id,
        kind=body.kind,
        recorded_at=recorded,
        duration_seconds=body.duration_seconds,
        notes=body.notes,
        created_by_user_id=ctx.user.id,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return CareEventOut(
        id=event.id,
        baby_id=event.baby_id,
        kind=event.kind,
        recorded_at=event.recorded_at,
        duration_seconds=event.duration_seconds,
        notes=event.notes,
        created_by_user_id=event.created_by_user_id,
    )


@router.get("/babies/{baby_id}/events", response_model=list[CareEventOut])
def list_events(
    baby_id: int,
    limit: int = 100,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> list[CareEventOut]:
    require_baby(baby_id, ctx, db)
    limit = max(1, min(limit, 500))
    events = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id)
        .order_by(CareEvent.recorded_at.desc())
        .limit(limit)
        .all()
    )
    return [
        CareEventOut(
            id=e.id,
            baby_id=e.baby_id,
            kind=e.kind,
            recorded_at=e.recorded_at,
            duration_seconds=e.duration_seconds,
            notes=e.notes,
            created_by_user_id=e.created_by_user_id,
        )
        for e in events
    ]


@router.delete("/babies/{baby_id}/events/{event_id}")
def delete_event(
    baby_id: int,
    event_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    require_baby(baby_id, ctx, db)
    event = db.get(CareEvent, event_id)
    if event is None or event.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(event)
    db.commit()
    return {"status": "ok"}


@router.get("/babies/{baby_id}/stats", response_model=CareStatsOut)
def care_stats(
    baby_id: int,
    window: str = "today",
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> CareStatsOut:
    require_baby(baby_id, ctx, db)
    now = datetime.now(UTC)
    if window == "7d":
        since = now.timestamp() - 7 * 86400
    elif window == "30d":
        since = now.timestamp() - 30 * 86400
    else:
        window = "today"
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        since = start.timestamp()

    events = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id)
        .order_by(CareEvent.recorded_at.desc())
        .all()
    )
    kinds = ("poop", "pee", "feed_left", "feed_right")
    counts = {k: 0 for k in kinds}
    last_by_kind: dict[str, datetime | None] = {k: None for k in kinds}
    for e in events:
        recorded = e.recorded_at
        if recorded.tzinfo is None:
            recorded = recorded.replace(tzinfo=UTC)
        if last_by_kind.get(e.kind) is None:
            last_by_kind[e.kind] = recorded
        if recorded.timestamp() >= since and e.kind in counts:
            counts[e.kind] += 1

    hours_since: dict[str, float | None] = {}
    for k, ts in last_by_kind.items():
        if ts is None:
            hours_since[k] = None
        else:
            hours_since[k] = round((now - ts).total_seconds() / 3600.0, 2)

    return CareStatsOut(
        window=window,
        counts=counts,
        last_by_kind=last_by_kind,
        hours_since=hours_since,
    )
