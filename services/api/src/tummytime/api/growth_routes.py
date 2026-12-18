from __future__ import annotations

import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload
from starlette.background import BackgroundTask

from tummytime.album_export import AlbumExportCatalog, AlbumExportRequest, FileAlbumExport
from tummytime.auth.rbac.permissions import Permission
from tummytime.config import get_settings
from tummytime.deps import (
    AuthContext,
    baby_age_days,
    family_baby,
    get_db,
    require,
)
from tummytime.media_exif import parse_image_size, parse_image_taken_at
from tummytime.media_thumbs import ensure_thumb_file, thumb_storage_key_for, write_thumb_beside
from tummytime.models import Baby, Measurement, Milestone, MilestoneMedia
from tummytime.schemas import (
    CatalogMilestoneOut,
    MeasurementCreate,
    MeasurementOut,
    MeasurementUpdate,
    MediaReorderIn,
    MilestoneCreate,
    MilestoneKind,
    MilestoneMediaOut,
    MilestoneMediaUpdate,
    MilestoneOut,
    MilestoneUpdate,
    TipOut,
)
from tummytime.tips_seed import MEMORY_CATALOG, MILESTONE_CATALOG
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


# Parent-overridable album page templates (must match SPA albumLayout catalog).
_ALBUM_LAYOUT_IDS = frozenset(
    {
        "empty",
        "hero",
        "heroBleed",
        "pairH",
        "pairV",
        "heroLeft2",
        "heroTop2",
        "row3",
        "grid2x2",
        "heroLeft3",
        "heroTop3",
        "heroPlus4",
        "twoThree",
        "grid2x3",
        "heroPlus5",
    }
)


def _media_base_url(baby_id: int, media: MilestoneMedia) -> str:
    return f"/api/babies/{baby_id}/milestones/{media.milestone_id}/media/{media.id}"


def _media_out(baby_id: int, media: MilestoneMedia) -> MilestoneMediaOut:
    base = _media_base_url(baby_id, media)
    is_image = media.content_type.startswith("image/")
    return MilestoneMediaOut(
        id=media.id,
        milestone_id=media.milestone_id,
        content_type=media.content_type,
        original_filename=media.original_filename,
        content_url=f"{base}/content",
        thumb_url=f"{base}/thumb" if is_image else None,
        taken_at=media.taken_at,
        width=media.width,
        height=media.height,
        sort_index=media.sort_index,
        include_in_album=media.include_in_album,
        created_at=media.created_at,
    )


def _unlink_media_files(media: MilestoneMedia) -> None:
    root = _media_root()
    for key in (media.storage_key, media.thumb_storage_key):
        if not key:
            continue
        path = root / key
        if path.is_file():
            path.unlink()
    # Convention sibling in case DB never recorded the thumb key.
    sibling = root / thumb_storage_key_for(media.storage_key)
    if sibling.is_file():
        sibling.unlink()


def _resolve_thumb_path(db: Session, media: MilestoneMedia) -> Path | None:
    """Ensure a thumb exists on disk (lazy for older uploads) and return its path."""
    if not media.content_type.startswith("image/"):
        return None
    key = ensure_thumb_file(_media_root(), media.storage_key, media.thumb_storage_key)
    if key is None:
        return None
    if media.thumb_storage_key != key:
        media.thumb_storage_key = key
        db.add(media)
        db.commit()
        db.refresh(media)
    return _media_root() / key


def _milestone_out(m: Milestone) -> MilestoneOut:
    media_rows = sorted(m.media, key=lambda row: (row.sort_index, row.id))
    kind: MilestoneKind = "memory" if m.kind == "memory" else "developmental"
    return MilestoneOut(
        id=m.id,
        baby_id=m.baby_id,
        kind=kind,
        catalog_key=m.catalog_key,
        title=m.title,
        achieved_at=m.achieved_at,
        notes=m.notes,
        album_layout=m.album_layout,
        media=[_media_out(m.baby_id, row) for row in media_rows],
    )


def _taken_at_sort_key(value: datetime | None) -> tuple[bool, datetime]:
    """Nulls last; normalize naive SQLite datetimes to UTC for comparison."""
    if value is None:
        return (True, datetime.min.replace(tzinfo=UTC))
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return (False, value)


def _assign_sort_index_on_upload(db: Session, milestone_id: int, media: MilestoneMedia) -> None:
    siblings = (
        db.query(MilestoneMedia).filter(MilestoneMedia.milestone_id == milestone_id).all()
    )
    if media.taken_at is not None:
        ordered = sorted(
            siblings,
            key=lambda row: (*_taken_at_sort_key(row.taken_at), row.id),
        )
        for i, row in enumerate(ordered):
            row.sort_index = i
    else:
        others = [row for row in siblings if row.id != media.id]
        media.sort_index = max((row.sort_index for row in others), default=-1) + 1


def _resolve_catalog_row(catalog_key: str | None) -> tuple[dict | None, MilestoneKind | None]:
    if not catalog_key:
        return None, None
    for row in MEMORY_CATALOG:
        if row["key"] == catalog_key:
            return row, "memory"
    for row in MILESTONE_CATALOG:
        if row["key"] == catalog_key:
            return row, "developmental"
    return None, None


def _resolve_kind(
    body_kind: MilestoneKind | None,
    catalog_key: str | None,
) -> MilestoneKind:
    if body_kind is not None:
        return body_kind
    _row, catalog_kind = _resolve_catalog_row(catalog_key)
    if catalog_kind is not None:
        return catalog_kind
    return "developmental"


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
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> MeasurementOut:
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
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.GROWTH_READ)),
    db: Session = Depends(get_db),
) -> list[MeasurementOut]:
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
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> MeasurementOut:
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
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    m = _get_measurement(baby_id, measurement_id, db)
    db.delete(m)
    db.commit()
    return {"status": "ok"}


@router.get("/milestone-catalog", response_model=list[CatalogMilestoneOut])
def milestone_catalog() -> list[CatalogMilestoneOut]:
    return [CatalogMilestoneOut(**row) for row in MILESTONE_CATALOG]


@router.get("/memory-catalog", response_model=list[CatalogMilestoneOut])
def memory_catalog() -> list[CatalogMilestoneOut]:
    return [CatalogMilestoneOut(**row) for row in MEMORY_CATALOG]


@router.get("/babies/{baby_id}/milestones", response_model=list[MilestoneOut])
def list_milestones(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    kind: MilestoneKind | None = Query(None),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[MilestoneOut]:
    q = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.baby_id == baby_id)
    )
    if kind is not None:
        q = q.filter(Milestone.kind == kind)
    rows = q.order_by(Milestone.achieved_at.is_(None), Milestone.achieved_at.desc()).all()
    return [_milestone_out(r) for r in rows]


@router.post("/babies/{baby_id}/milestones", response_model=MilestoneOut)
def create_milestone(
    baby_id: int,
    body: MilestoneCreate,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    title = body.title.strip()
    cat, _catalog_kind = _resolve_catalog_row(body.catalog_key)
    if cat is not None:
        title = cat["title_en"]
    kind = _resolve_kind(body.kind, body.catalog_key)
    if (
        body.kind is not None
        and body.catalog_key
        and _catalog_kind is not None
        and body.kind != _catalog_kind
    ):
        raise HTTPException(
            status_code=400,
            detail=f"catalog_key {body.catalog_key!r} belongs to kind {_catalog_kind!r}",
        )
    m = Milestone(
        baby_id=baby_id,
        kind=kind,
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
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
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
    if "album_layout" in data:
        layout = data["album_layout"]
        if layout is not None:
            layout = str(layout).strip() or None
        if layout is not None and layout not in _ALBUM_LAYOUT_IDS:
            raise HTTPException(status_code=400, detail="Unknown album layout")
        m.album_layout = layout
    db.commit()
    db.refresh(m)
    return _milestone_out(_get_milestone(baby_id, milestone_id, db))


@router.delete("/babies/{baby_id}/milestones/{milestone_id}")
def delete_milestone(
    baby_id: int,
    milestone_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    m = _get_milestone(baby_id, milestone_id, db)
    for media in list(m.media):
        _unlink_media_files(media)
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
    baby: Baby = Depends(family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneMediaOut:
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
    is_image = content_type.startswith("image/")
    taken_at = parse_image_taken_at(data) if is_image else None
    size = parse_image_size(data) if is_image else None
    # Soft-fill empty moment date from photo capture time; never overwrite.
    if m.achieved_at is None and taken_at is not None:
        m.achieved_at = taken_at.date()
    key = f"{baby.family_id}/milestones/{uuid.uuid4().hex}"
    path = _media_root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    thumb_key: str | None = None
    if content_type.startswith("image/"):
        written = write_thumb_beside(path, data)
        if written is not None:
            thumb_key = thumb_storage_key_for(key)
    media = MilestoneMedia(
        milestone_id=m.id,
        storage_key=key,
        thumb_storage_key=thumb_key,
        content_type=content_type,
        original_filename=file.filename,
        taken_at=taken_at,
        width=size[0] if size else None,
        height=size[1] if size else None,
        sort_index=0,
        created_by_user_id=ctx.user.id,
    )
    db.add(media)
    db.flush()
    _assign_sort_index_on_upload(db, m.id, media)
    db.commit()
    db.refresh(media)
    return _media_out(baby_id, media)


@router.patch(
    "/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}",
    response_model=MilestoneMediaOut,
)
def update_milestone_media(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    body: MilestoneMediaUpdate,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneMediaOut:
    m = _get_milestone(baby_id, milestone_id, db)
    media = next((row for row in m.media if row.id == media_id), None)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found")
    if body.include_in_album is not None:
        media.include_in_album = body.include_in_album
    db.commit()
    db.refresh(media)
    return _media_out(baby_id, media)


@router.put(
    "/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
    response_model=MilestoneOut,
)
def reorder_milestone_media(
    baby_id: int,
    milestone_id: int,
    body: MediaReorderIn,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    m = _get_milestone(baby_id, milestone_id, db)
    existing = {row.id for row in m.media}
    ordered_ids = body.media_ids
    if len(ordered_ids) != len(set(ordered_ids)) or set(ordered_ids) != existing:
        raise HTTPException(status_code=400, detail="media id set mismatch")
    by_id = {row.id: row for row in m.media}
    for i, media_id in enumerate(ordered_ids):
        by_id[media_id].sort_index = i
    db.commit()
    return _milestone_out(_get_milestone(baby_id, milestone_id, db))


@router.get("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/content")
def milestone_media_content(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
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


@router.get("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/thumb")
def milestone_media_thumb(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
    """Serve a JPEG preview; lazy-generate for older image uploads when missing."""
    m = _get_milestone(baby_id, milestone_id, db)
    media = next((row for row in m.media if row.id == media_id), None)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found")
    if not media.content_type.startswith("image/"):
        raise HTTPException(status_code=404, detail="No thumbnail for this media")
    path = _resolve_thumb_path(db, media)
    if path is None or not path.is_file():
        # Graceful degrade: fall back to the original file.
        original = _media_root() / media.storage_key
        if not original.is_file():
            raise HTTPException(status_code=404, detail="File missing on disk")
        filename = media.original_filename or f"milestone-{media.id}"
        return FileResponse(
            original,
            media_type=media.content_type,
            filename=filename,
        )
    return FileResponse(
        path,
        media_type="image/jpeg",
        filename=f"milestone-{media.id}-thumb.jpg",
    )


@router.delete("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}")
def delete_milestone_media(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    m = _get_milestone(baby_id, milestone_id, db)
    media = next((row for row in m.media if row.id == media_id), None)
    if media is None:
        raise HTTPException(status_code=404, detail="Media not found")
    _unlink_media_files(media)
    db.delete(media)
    db.commit()
    return {"status": "ok"}


@router.get("/babies/{baby_id}/album/export.epb")
def export_album_epb(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
    """Download a Lupa Classic Plus `.epb` (backup-shaped; open via File → Open)."""
    strategy = AlbumExportCatalog.default().get("epb")
    outcome = strategy.export(
        AlbumExportRequest(
            db=db,
            user_id=ctx.user.id,
            baby_id=baby.id,
            baby_name=baby.name,
            media_root=_media_root(),
            avatar_storage_key=baby.avatar_storage_key,
        )
    )
    if not isinstance(outcome, FileAlbumExport):
        raise HTTPException(status_code=500, detail="Unexpected export outcome")
    return FileResponse(
        outcome.path,
        media_type=outcome.media_type,
        filename=outcome.filename,
        background=BackgroundTask(outcome.path.unlink, missing_ok=True),
    )


@router.get("/babies/{baby_id}/tips", response_model=list[TipOut])
def list_tips(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[TipOut]:
    from tummytime.models import Tip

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
    baby: Baby = Depends(family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> TipOut | None:
    from tummytime.models import Tip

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
