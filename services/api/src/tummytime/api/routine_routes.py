"""Age-aligned daily routine / סדר יום checklist endpoints."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import (
    AuthContext,
    baby_age_days,
    family_baby,
    get_db,
    require,
)
from tummytime.models import Baby, RoutineDayCheck, RoutineItem
from tummytime.routine_seed import age_band_for, seed_routine_items
from tummytime.schemas import (
    RoutineCheckBody,
    RoutineItemOut,
    RoutineMediaOut,
    RoutineTodayOut,
)

router = APIRouter(prefix="/api", tags=["routine"])


def _ensure_catalog(db: Session) -> None:
    """Seed catalog if empty (covers TestClient without lifespan + fresh DBs)."""
    if db.query(RoutineItem.id).limit(1).first() is None:
        seed_routine_items(db)


def _parse_media(raw: str, *, use_he: bool) -> list[RoutineMediaOut]:
    try:
        data = json.loads(raw or "[]")
    except json.JSONDecodeError:
        return []
    out: list[RoutineMediaOut] = []
    if not isinstance(data, list):
        return out
    for entry in data:
        if not isinstance(entry, dict):
            continue
        media_type = entry.get("type")
        url = entry.get("url")
        if media_type not in {"image", "link", "video"} or not isinstance(url, str) or not url:
            continue
        label = entry.get("label_he" if use_he else "label_en") or entry.get("label_en") or url
        out.append(
            RoutineMediaOut(type=media_type, url=url, label=str(label))
        )
    return out


def _item_out(item: RoutineItem, *, checked: bool, use_he: bool) -> RoutineItemOut:
    return RoutineItemOut(
        key=item.key,
        category=item.category,
        title=item.title_he if use_he else item.title_en,
        body=item.body_he if use_he else item.body_en,
        checked=checked,
        media=_parse_media(item.media_json, use_he=use_he),
    )


@router.get("/babies/{baby_id}/routine/today", response_model=RoutineTodayOut)
def routine_today(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> RoutineTodayOut:
    _ensure_catalog(db)
    age = baby_age_days(baby.birth_date)
    # Align with baby_age_days / tips: host local calendar date (not per-family TZ).
    local_date = date.today()
    use_he = locale.lower().startswith("he")

    catalog = (
        db.query(RoutineItem)
        .filter(RoutineItem.days_from <= age, RoutineItem.days_to >= age)
        .order_by(RoutineItem.sort, RoutineItem.key)
        .all()
    )
    checks = {
        row.item_key: row.checked
        for row in db.query(RoutineDayCheck)
        .filter(
            RoutineDayCheck.baby_id == baby.id,
            RoutineDayCheck.local_date == local_date,
        )
        .all()
    }
    items = [
        _item_out(item, checked=bool(checks.get(item.key, False)), use_he=use_he)
        for item in catalog
    ]
    checked_count = sum(1 for item in items if item.checked)
    return RoutineTodayOut(
        baby_id=baby.id,
        baby_name=baby.name,
        age_days=age,
        age_band=age_band_for(age),
        local_date=local_date,
        checked_count=checked_count,
        total_count=len(items),
        items=items,
    )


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
    _ensure_catalog(db)
    age = baby_age_days(baby.birth_date)
    local_date = date.today()
    use_he = locale.lower().startswith("he")

    item = db.query(RoutineItem).filter(RoutineItem.key == item_key).one_or_none()
    if item is None or not (item.days_from <= age <= item.days_to):
        raise HTTPException(status_code=404, detail="Routine item not found for this age")

    row = (
        db.query(RoutineDayCheck)
        .filter(
            RoutineDayCheck.baby_id == baby.id,
            RoutineDayCheck.local_date == local_date,
            RoutineDayCheck.item_key == item_key,
        )
        .one_or_none()
    )
    now = datetime.now(UTC)
    if row is None:
        row = RoutineDayCheck(
            baby_id=baby.id,
            local_date=local_date,
            item_key=item_key,
            checked=body.checked,
            updated_at=now,
        )
        db.add(row)
    else:
        row.checked = body.checked
        row.updated_at = now
    db.commit()
    return _item_out(item, checked=body.checked, use_he=use_he)
