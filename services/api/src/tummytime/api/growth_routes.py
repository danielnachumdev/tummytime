from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from tummytime.deps import AuthContext, auth_ctx, baby_age_days, get_db, require_baby
from tummytime.models import Measurement, Milestone
from tummytime.schemas import (
    CatalogMilestoneOut,
    MeasurementCreate,
    MeasurementOut,
    MilestoneCreate,
    MilestoneOut,
    MilestoneUpdate,
    TipOut,
)
from tummytime.tips_seed import MILESTONE_CATALOG
from tummytime.who_percentiles import percentile

router = APIRouter(prefix="/api")


def _measurement_out(m: Measurement, birth_date, sex: str | None) -> MeasurementOut:
    age = baby_age_days(birth_date, m.recorded_at.date())
    return MeasurementOut(
        id=m.id,
        baby_id=m.baby_id,
        recorded_at=m.recorded_at,
        weight_kg=m.weight_kg,
        height_cm=m.height_cm,
        notes=m.notes,
        weight_percentile=(
            percentile(m.weight_kg, age, sex, "weight") if m.weight_kg else None
        ),
        height_percentile=(
            percentile(m.height_cm, age, sex, "height") if m.height_cm else None
        ),
    )


@router.post("/babies/{baby_id}/measurements", response_model=MeasurementOut)
def create_measurement(
    baby_id: int,
    body: MeasurementCreate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> MeasurementOut:
    baby = require_baby(baby_id, ctx, db)
    if body.weight_kg is None and body.height_cm is None:
        raise HTTPException(status_code=400, detail="Provide weight_kg and/or height_cm")
    m = Measurement(
        baby_id=baby_id,
        recorded_at=body.recorded_at or datetime.now(UTC),
        weight_kg=body.weight_kg,
        height_cm=body.height_cm,
        notes=body.notes,
        created_by_user_id=ctx.user.id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return _measurement_out(m, baby.birth_date, baby.sex)


@router.get("/babies/{baby_id}/measurements", response_model=list[MeasurementOut])
def list_measurements(
    baby_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> list[MeasurementOut]:
    baby = require_baby(baby_id, ctx, db)
    rows = (
        db.query(Measurement)
        .filter(Measurement.baby_id == baby_id)
        .order_by(Measurement.recorded_at.desc())
        .all()
    )
    return [_measurement_out(m, baby.birth_date, baby.sex) for m in rows]


@router.delete("/babies/{baby_id}/measurements/{measurement_id}")
def delete_measurement(
    baby_id: int,
    measurement_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    require_baby(baby_id, ctx, db)
    m = db.get(Measurement, measurement_id)
    if m is None or m.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Measurement not found")
    db.delete(m)
    db.commit()
    return {"status": "ok"}


@router.get("/milestone-catalog", response_model=list[CatalogMilestoneOut])
def milestone_catalog() -> list[CatalogMilestoneOut]:
    return [CatalogMilestoneOut(**row) for row in MILESTONE_CATALOG]


@router.get("/babies/{baby_id}/milestones", response_model=list[MilestoneOut])
def list_milestones(
    baby_id: int,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> list[MilestoneOut]:
    require_baby(baby_id, ctx, db)
    rows = (
        db.query(Milestone)
        .filter(Milestone.baby_id == baby_id)
        .order_by(Milestone.achieved_at.is_(None), Milestone.achieved_at.desc())
        .all()
    )
    return [
        MilestoneOut(
            id=r.id,
            baby_id=r.baby_id,
            catalog_key=r.catalog_key,
            title=r.title,
            achieved_at=r.achieved_at,
            notes=r.notes,
        )
        for r in rows
    ]


@router.post("/babies/{baby_id}/milestones", response_model=MilestoneOut)
def create_milestone(
    baby_id: int,
    body: MilestoneCreate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    require_baby(baby_id, ctx, db)
    title = body.title.strip()
    if body.catalog_key:
        cat = next((c for c in MILESTONE_CATALOG if c["key"] == body.catalog_key), None)
        if cat:
            title = cat["title_en"]
    m = Milestone(
        baby_id=baby_id,
        catalog_key=body.catalog_key,
        title=title,
        achieved_at=body.achieved_at,
        notes=body.notes,
        created_by_user_id=ctx.user.id,
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return MilestoneOut(
        id=m.id,
        baby_id=m.baby_id,
        catalog_key=m.catalog_key,
        title=m.title,
        achieved_at=m.achieved_at,
        notes=m.notes,
    )


@router.patch("/babies/{baby_id}/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    baby_id: int,
    milestone_id: int,
    body: MilestoneUpdate,
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    require_baby(baby_id, ctx, db)
    m = db.get(Milestone, milestone_id)
    if m is None or m.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Milestone not found")
    if body.title is not None:
        m.title = body.title.strip()
    if body.achieved_at is not None:
        m.achieved_at = body.achieved_at
    if body.notes is not None:
        m.notes = body.notes
    db.commit()
    db.refresh(m)
    return MilestoneOut(
        id=m.id,
        baby_id=m.baby_id,
        catalog_key=m.catalog_key,
        title=m.title,
        achieved_at=m.achieved_at,
        notes=m.notes,
    )


@router.get("/babies/{baby_id}/tips", response_model=list[TipOut])
def list_tips(
    baby_id: int,
    locale: str = "en",
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> list[TipOut]:
    from tummytime.models import Tip

    baby = require_baby(baby_id, ctx, db)
    age = baby_age_days(baby.birth_date)
    tips = db.query(Tip).order_by(Tip.days_from).all()
    out: list[TipOut] = []
    for tip in tips:
        use_he = locale.lower().startswith("he")
        out.append(
            TipOut(
                id=tip.id,
                key=tip.key,
                days_from=tip.days_from,
                days_to=tip.days_to,
                title=tip.title_he if use_he else tip.title_en,
                body=tip.body_he if use_he else tip.body_en,
            )
        )
    # Mark today's tips by putting matching age first via client; include all
    _ = age
    return out


@router.get("/babies/{baby_id}/tips/today", response_model=TipOut | None)
def today_tip(
    baby_id: int,
    locale: str = "en",
    ctx: AuthContext = Depends(auth_ctx),
    db: Session = Depends(get_db),
) -> TipOut | None:
    from tummytime.models import Tip

    baby = require_baby(baby_id, ctx, db)
    age = baby_age_days(baby.birth_date)
    tip = (
        db.query(Tip)
        .filter(Tip.days_from <= age, Tip.days_to >= age)
        .order_by(Tip.days_from.desc())
        .first()
    )
    if tip is None:
        return None
    use_he = locale.lower().startswith("he")
    return TipOut(
        id=tip.id,
        key=tip.key,
        days_from=tip.days_from,
        days_to=tip.days_to,
        title=tip.title_he if use_he else tip.title_en,
        body=tip.body_he if use_he else tip.body_en,
    )
