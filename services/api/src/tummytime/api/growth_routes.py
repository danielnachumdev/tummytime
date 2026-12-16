from __future__ import annotations

import os
import re
import tempfile
import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from tummytime.config import get_settings
from tummytime.deps import AuthContext, baby_age_days, get_db, require_baby, require_perm
from tummytime.lupa import build_album_epb
from tummytime.lupa.export import AlbumExportInput, AlbumExportMilestone
from tummytime.models import Measurement, Milestone, MilestoneMedia
from tummytime.schemas import (
    CatalogMilestoneOut,
    MeasurementCreate,
    MeasurementOut,
    MeasurementUpdate,
    MilestoneCreate,
    MilestoneMediaOut,
    MilestoneOut,
    MilestoneUpdate,
    TipOut,
)
from tummytime.tips_seed import MILESTONE_CATALOG
from tummytime.who_percentiles import percentile

router = APIRouter(prefix="/api")

_ALLOWED_MEDIA_PREFIXES = ("image/", "video/", "audio/")
_ALLOWED_MEDIA_EXACT = {"application/octet-stream"}


def _media_root() -> Path:
    root = Path(get_settings().media_local_root)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _is_allowed_media_type(content_type: str) -> bool:
    return content_type.startswith(_ALLOWED_MEDIA_PREFIXES) or content_type in _ALLOWED_MEDIA_EXACT


def _media_out(baby_id: int, media: MilestoneMedia) -> MilestoneMediaOut:
    return MilestoneMediaOut(
        id=media.id,
        milestone_id=media.milestone_id,
        content_type=media.content_type,
        original_filename=media.original_filename,
        content_url=(
            f"/api/babies/{baby_id}/milestones/{media.milestone_id}/media/{media.id}/content"
        ),
        created_at=media.created_at,
    )


def _milestone_out(m: Milestone) -> MilestoneOut:
    media_rows = sorted(m.media, key=lambda row: (row.created_at, row.id))
    return MilestoneOut(
        id=m.id,
        baby_id=m.baby_id,
        catalog_key=m.catalog_key,
        title=m.title,
        achieved_at=m.achieved_at,
        notes=m.notes,
        media=[_media_out(m.baby_id, row) for row in media_rows],
    )


def _get_milestone(baby_id: int, milestone_id: int, db: Session) -> Milestone:
    m = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.id == milestone_id, Milestone.baby_id == baby_id)
        .one_or_none()
    )
    if m is None:
        raise HTTPException(status_code=404, detail="Milestone not found")
    return m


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
    ctx: AuthContext = Depends(require_perm("growth:write")),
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
    ctx: AuthContext = Depends(require_perm("growth:read")),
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


def _get_measurement(baby_id: int, measurement_id: int, db: Session) -> Measurement:
    m = db.get(Measurement, measurement_id)
    if m is None or m.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Measurement not found")
    return m


@router.patch("/babies/{baby_id}/measurements/{measurement_id}", response_model=MeasurementOut)
def update_measurement(
    baby_id: int,
    measurement_id: int,
    body: MeasurementUpdate,
    ctx: AuthContext = Depends(require_perm("growth:write")),
    db: Session = Depends(get_db),
) -> MeasurementOut:
    baby = require_baby(baby_id, ctx, db)
    m = _get_measurement(baby_id, measurement_id, db)
    data = body.model_dump(exclude_unset=True)
    if "recorded_at" in data and data["recorded_at"] is not None:
        m.recorded_at = data["recorded_at"]
    if "weight_kg" in data:
        m.weight_kg = data["weight_kg"]
    if "height_cm" in data:
        m.height_cm = data["height_cm"]
    if "notes" in data:
        m.notes = data["notes"]
    if m.weight_kg is None and m.height_cm is None:
        raise HTTPException(status_code=400, detail="Provide weight_kg and/or height_cm")
    db.commit()
    db.refresh(m)
    return _measurement_out(m, baby.birth_date, baby.sex)


@router.delete("/babies/{baby_id}/measurements/{measurement_id}")
def delete_measurement(
    baby_id: int,
    measurement_id: int,
    ctx: AuthContext = Depends(require_perm("growth:write")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    require_baby(baby_id, ctx, db)
    m = _get_measurement(baby_id, measurement_id, db)
    db.delete(m)
    db.commit()
    return {"status": "ok"}


@router.get("/milestone-catalog", response_model=list[CatalogMilestoneOut])
def milestone_catalog() -> list[CatalogMilestoneOut]:
    return [CatalogMilestoneOut(**row) for row in MILESTONE_CATALOG]


@router.get("/babies/{baby_id}/milestones", response_model=list[MilestoneOut])
def list_milestones(
    baby_id: int,
    ctx: AuthContext = Depends(require_perm("milestones:read")),
    db: Session = Depends(get_db),
) -> list[MilestoneOut]:
    require_baby(baby_id, ctx, db)
    rows = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.baby_id == baby_id)
        .order_by(Milestone.achieved_at.is_(None), Milestone.achieved_at.desc())
        .all()
    )
    return [_milestone_out(r) for r in rows]


@router.post("/babies/{baby_id}/milestones", response_model=MilestoneOut)
def create_milestone(
    baby_id: int,
    body: MilestoneCreate,
    ctx: AuthContext = Depends(require_perm("milestones:write")),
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
    return _milestone_out(_get_milestone(baby_id, m.id, db))


@router.patch("/babies/{baby_id}/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    baby_id: int,
    milestone_id: int,
    body: MilestoneUpdate,
    ctx: AuthContext = Depends(require_perm("milestones:write")),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    require_baby(baby_id, ctx, db)
    m = _get_milestone(baby_id, milestone_id, db)
    data = body.model_dump(exclude_unset=True)
    if "title" in data:
        title = (data["title"] or "").strip()
        if not title:
            raise HTTPException(status_code=400, detail="Title is required")
        m.title = title
    if "achieved_at" in data:
        m.achieved_at = data["achieved_at"]
    if "notes" in data:
        m.notes = data["notes"]
    db.commit()
    db.refresh(m)
    return _milestone_out(_get_milestone(baby_id, milestone_id, db))


@router.delete("/babies/{baby_id}/milestones/{milestone_id}")
def delete_milestone(
    baby_id: int,
    milestone_id: int,
    ctx: AuthContext = Depends(require_perm("milestones:write")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    require_baby(baby_id, ctx, db)
    m = _get_milestone(baby_id, milestone_id, db)
    for media in list(m.media):
        path = _media_root() / media.storage_key
        if path.is_file():
            path.unlink()
    db.delete(m)
    db.commit()
    return {"status": "ok"}


@router.post(
    "/babies/{baby_id}/milestones/{milestone_id}/media",
    response_model=MilestoneMediaOut,
)
async def upload_milestone_media(
    baby_id: int,
    milestone_id: int,
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require_perm("milestones:write")),
    db: Session = Depends(get_db),
) -> MilestoneMediaOut:
    baby = require_baby(baby_id, ctx, db)
    m = _get_milestone(baby_id, milestone_id, db)
    settings = get_settings()
    data = await file.read()
    if len(data) > settings.media_max_bytes:
        raise HTTPException(status_code=413, detail="File too large")
    content_type = file.content_type or "application/octet-stream"
    if not _is_allowed_media_type(content_type):
        raise HTTPException(
            status_code=400,
            detail="Expected an image, video, or audio file",
        )
    key = f"{baby.family_id}/milestones/{uuid.uuid4().hex}"
    path = _media_root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    media = MilestoneMedia(
        milestone_id=m.id,
        storage_key=key,
        content_type=content_type,
        original_filename=file.filename,
        created_by_user_id=ctx.user.id,
    )
    db.add(media)
    db.commit()
    db.refresh(media)
    return _media_out(baby_id, media)


@router.get("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/content")
def milestone_media_content(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    ctx: AuthContext = Depends(require_perm("milestones:read")),
    db: Session = Depends(get_db),
):
    require_baby(baby_id, ctx, db)
    m = _get_milestone(baby_id, milestone_id, db)
    media = next((row for row in m.media if row.id == media_id), None)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found")
    path = _media_root() / media.storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File missing on disk")
    filename = media.original_filename or f"milestone-{media.id}"
    return FileResponse(
        path,
        media_type=media.content_type,
        filename=filename,
    )


@router.delete("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}")
def delete_milestone_media(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    ctx: AuthContext = Depends(require_perm("milestones:write")),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    require_baby(baby_id, ctx, db)
    m = _get_milestone(baby_id, milestone_id, db)
    media = next((row for row in m.media if row.id == media_id), None)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found")
    path = _media_root() / media.storage_key
    if path.is_file():
        path.unlink()
    db.delete(media)
    db.commit()
    return {"status": "ok"}


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^\w\-]+", "-", name.strip(), flags=re.UNICODE).strip("-")
    return (cleaned or "album")[:60]


@router.get("/babies/{baby_id}/album/export.epb")
def export_album_epb(
    baby_id: int,
    ctx: AuthContext = Depends(require_perm("milestones:read")),
    db: Session = Depends(get_db),
):
    """Download a Lupa Classic Plus `.epb` (backup-shaped; open via File → Open)."""
    baby = require_baby(baby_id, ctx, db)
    rows = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.baby_id == baby_id, Milestone.achieved_at.is_not(None))
        .order_by(Milestone.achieved_at.asc(), Milestone.id.asc())
        .all()
    )
    media_root = _media_root()
    export_milestones: list[AlbumExportMilestone] = []
    for m in rows:
        photos: list[Path] = []
        for media in sorted(m.media, key=lambda row: (row.created_at, row.id)):
            if not media.content_type.startswith("image/"):
                continue
            path = media_root / media.storage_key
            if path.is_file():
                photos.append(path)
        export_milestones.append(
            AlbumExportMilestone(
                title=m.title,
                achieved_at=m.achieved_at,
                photo_paths=photos,
                photo_bytes=[],
            )
        )

    avatar_path = None
    if baby.avatar_storage_key:
        candidate = media_root / baby.avatar_storage_key
        if candidate.is_file():
            avatar_path = candidate

    from starlette.background import BackgroundTask

    fd, tmp_name = tempfile.mkstemp(prefix="tummytime-album-", suffix=".epb")
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        build_album_epb(
            AlbumExportInput(
                baby_name=baby.name,
                milestones=export_milestones,
                avatar_path=avatar_path,
            ),
            tmp_path,
        )
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise

    filename = f"{_safe_filename(baby.name)}-album.epb"
    return FileResponse(
        tmp_path,
        media_type="application/octet-stream",
        filename=filename,
        background=BackgroundTask(tmp_path.unlink, missing_ok=True),
    )


@router.get("/babies/{baby_id}/tips", response_model=list[TipOut])
def list_tips(
    baby_id: int,
    locale: str = "en",
    ctx: AuthContext = Depends(require_perm("milestones:read")),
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
    ctx: AuthContext = Depends(require_perm("milestones:read")),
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
