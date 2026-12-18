from __future__ import annotations

import csv
import io
import uuid
from datetime import UTC, date, datetime
from pathlib import Path

from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from tummytime.auth.rbac.permissions import Permission
from tummytime.config import get_settings
from tummytime.deps import (
    AuthContext,
    baby_age_days,
    family_baby,
    get_db,
    require,
)
from tummytime.measurement_time import noon_utc_on
from tummytime.models import (
    Baby,
    CareEvent,
    Measurement,
    Milestone,
    ReminderRule,
    TummytimeTimer,
    User,
)
from tummytime.push import notify_care_event_activity
from tummytime.schemas import (
    BabyBriefOut,
    BabyBriefReminderOut,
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
    WrappedGrowthOut,
    WrappedMilestoneOut,
    WrappedReporterOut,
    WrappedReportOut,
)
from tummytime.wrapped import (
    CareEventRow,
    MeasurementRow,
    MilestoneRow,
    build_wrapped_report,
)


def birth_measurement_recorded_at(birth_date: date) -> datetime:
    """Seed birth Measurement at noon UTC on the birth calendar date.

    ``birth_date`` is date-only (no client timezone on create). Noon UTC keeps
    ``age_days`` at 0 for that calendar day in most zones and is stable for charts.
    Same convention as date-only measurement ``recorded_at`` values.
    """
    return noon_utc_on(birth_date)


router = APIRouter(prefix="/api")

CARE_EVENT_KIND_ORDER = (
    "poop",
    "pee",
    "feed_left",
    "feed_right",
    "feed_bottle",
    "sleep",
    "wakeup",
    "tummytime",
)
CARE_EVENT_KINDS = frozenset(CARE_EVENT_KIND_ORDER)
CSV_COLUMNS = ("id", "recorded_at", "kind", "duration_seconds", "notes")
AVATAR_MAX_BYTES = 5 * 1024 * 1024
AVATAR_CONTENT_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
_AVATAR_CONTENT_ALIASES = {
    "image/jpg": "image/jpeg",
    "image/pjpeg": "image/jpeg",
    "image/x-png": "image/png",
}


def _media_root() -> Path:
    root = Path(get_settings().media_local_root)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _avatar_url(baby: Baby) -> str | None:
    if not baby.avatar_storage_key:
        return None
    # Cache-bust so replace/upload refreshes <img> without a hard reload.
    version = baby.avatar_storage_key.rsplit("/", 1)[-1]
    return f"/api/babies/{baby.id}/avatar?v={version}"


def _sniff_avatar_content_type(data: bytes, declared: str, filename: str | None) -> str | None:
    """Resolve JPEG/PNG/WebP from declaration, magic bytes, or filename."""
    normalized = (declared or "").lower().strip().split(";", 1)[0].strip()
    normalized = _AVATAR_CONTENT_ALIASES.get(normalized, normalized)
    if normalized in AVATAR_CONTENT_TYPES:
        return normalized
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    name = (filename or "").lower()
    if name.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if name.endswith(".png"):
        return "image/png"
    if name.endswith(".webp"):
        return "image/webp"
    return None


def _clear_avatar_file(baby: Baby) -> None:
    if not baby.avatar_storage_key:
        return
    path = _media_root() / baby.avatar_storage_key
    if path.is_file():
        path.unlink()



def _reporter_display_name(db: Session, user_id: int) -> str:
    user = db.get(User, user_id)
    return user.display_name if user is not None else ""


def _timer_out(db: Session, timer: TummytimeTimer) -> TummytimeTimerOut:
    return TummytimeTimerOut(
        baby_id=timer.baby_id,
        started_at=timer.started_at,
        started_by_user_id=timer.started_by_user_id,
        started_by_display_name=_reporter_display_name(db, timer.started_by_user_id),
        notes=timer.notes,
    )


def _active_timer(db: Session, baby_id: int) -> TummytimeTimer | None:
    return db.query(TummytimeTimer).filter(TummytimeTimer.baby_id == baby_id).one_or_none()


def _event_out(db: Session, event: CareEvent) -> CareEventOut:
    return CareEventOut(
        id=event.id,
        baby_id=event.baby_id,
        kind=event.kind,
        recorded_at=event.recorded_at,
        duration_seconds=event.duration_seconds,
        notes=event.notes,
        reporter_user_id=event.reporter_user_id,
        reporter_display_name=_reporter_display_name(db, event.reporter_user_id),
    )


def _format_recorded_at(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    else:
        value = value.astimezone(UTC)
    return value.isoformat().replace("+00:00", "Z")


def _parse_recorded_at(raw: str) -> datetime:
    text = raw.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    parsed = datetime.fromisoformat(text)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


def _parse_optional_int(raw: str | None) -> int | None:
    if raw is None:
        return None
    text = raw.strip()
    if not text:
        return None
    return int(text)


def _parse_optional_id(raw: str | None) -> int | None:
    if raw is None:
        return None
    text = raw.strip()
    if not text:
        return None
    return int(text)


def _baby_out(baby: Baby) -> BabyOut:
    return BabyOut(
        id=baby.id,
        family_id=baby.family_id,
        name=baby.name,
        birth_date=baby.birth_date,
        sex=baby.sex,
        birth_weight_kg=baby.birth_weight_kg,
        birth_height_cm=baby.birth_height_cm,
        notes=baby.notes,
        active=baby.active,
        age_days=baby_age_days(baby.birth_date),
        avatar_url=_avatar_url(baby),
    )


@router.get("/babies", response_model=list[BabyOut])
def list_babies(
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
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
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    baby = Baby(
        family_id=ctx.family_id,
        name=body.name.strip(),
        birth_date=body.birth_date,
        sex=body.sex,
        birth_weight_kg=body.birth_weight_kg,
        birth_height_cm=body.birth_height_cm,
        notes=body.notes,
        active=True,
    )
    db.add(baby)
    db.flush()
    if body.birth_weight_kg is not None or body.birth_height_cm is not None:
        db.add(
            Measurement(
                baby_id=baby.id,
                recorded_at=birth_measurement_recorded_at(body.birth_date),
                weight_kg=body.birth_weight_kg,
                height_cm=body.birth_height_cm,
                notes=None,
                created_by_user_id=ctx.user.id,
            )
        )
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


@router.get("/babies/{baby_id}", response_model=BabyOut)
def get_baby(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
) -> BabyOut:
    return _baby_out(baby)


@router.patch("/babies/{baby_id}", response_model=BabyOut)
def update_baby(
    baby_id: int,
    body: BabyUpdate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    if body.name is not None:
        baby.name = body.name.strip()
    if body.birth_date is not None:
        baby.birth_date = body.birth_date
    if body.sex is not None:
        baby.sex = body.sex
    if body.birth_weight_kg is not None:
        baby.birth_weight_kg = body.birth_weight_kg
    if body.birth_height_cm is not None:
        baby.birth_height_cm = body.birth_height_cm
    if body.notes is not None:
        baby.notes = body.notes
    if body.active is not None:
        baby.active = body.active
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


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
    if not data:
        raise HTTPException(
            status_code=400,
            detail="Empty upload; pick a JPEG, PNG, or WebP image and try again",
        )
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(status_code=413, detail="Avatar too large (max 5MB)")
    content_type = _sniff_avatar_content_type(data, file.content_type or "", file.filename)
    if content_type is None:
        raise HTTPException(
            status_code=400,
            detail="Expected a JPEG, PNG, or WebP image",
        )
    _clear_avatar_file(baby)
    key = f"{baby.family_id}/avatars/{uuid.uuid4().hex}"
    path = _media_root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    baby.avatar_storage_key = key
    baby.avatar_content_type = content_type
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


@router.get("/babies/{baby_id}/avatar")
def get_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_READ)),
    db: Session = Depends(get_db),
):
    if not baby.avatar_storage_key:
        raise HTTPException(status_code=404, detail="Avatar not set")
    path = _media_root() / baby.avatar_storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Avatar file missing on disk")
    # Inline so <img src> can render (Starlette defaults filename= to attachment).
    return FileResponse(
        path,
        media_type=baby.avatar_content_type or "application/octet-stream",
        filename=f"baby-{baby.id}-avatar",
        content_disposition_type="inline",
    )


@router.delete("/babies/{baby_id}/avatar", response_model=BabyOut)
def delete_baby_avatar(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.BABIES_WRITE)),
    db: Session = Depends(get_db),
) -> BabyOut:
    _clear_avatar_file(baby)
    baby.avatar_storage_key = None
    baby.avatar_content_type = None
    db.commit()
    db.refresh(baby)
    return _baby_out(baby)


@router.post("/babies/{baby_id}/events", response_model=CareEventOut)
def create_event(
    baby_id: int,
    body: CareEventCreate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    recorded = body.recorded_at or datetime.now(UTC)
    event = CareEvent(
        baby_id=baby_id,
        kind=body.kind,
        recorded_at=recorded,
        duration_seconds=body.duration_seconds,
        notes=body.notes,
        reporter_user_id=ctx.user.id,
    )
    db.add(event)
    db.flush()
    notify_care_event_activity(
        db, baby=baby, event=event, reporter=ctx.user, action="logged"
    )
    db.commit()
    db.refresh(event)
    return _event_out(db, event)


@router.patch("/babies/{baby_id}/events/{event_id}", response_model=CareEventOut)
def update_event(
    baby_id: int,
    event_id: int,
    body: CareEventUpdate,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    event = db.get(CareEvent, event_id)
    if event is None or event.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Event not found")
    data = body.model_dump(exclude_unset=True)
    if "kind" in data and data["kind"] is not None:
        event.kind = data["kind"]
    if "recorded_at" in data and data["recorded_at"] is not None:
        event.recorded_at = data["recorded_at"]
    if "duration_seconds" in data:
        event.duration_seconds = data["duration_seconds"]
    if "notes" in data:
        event.notes = data["notes"]
    event.reporter_user_id = ctx.user.id
    notify_care_event_activity(
        db, baby=baby, event=event, reporter=ctx.user, action="updated"
    )
    db.commit()
    db.refresh(event)
    return _event_out(db, event)


@router.get("/babies/{baby_id}/events", response_model=list[CareEventOut])
def list_events(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    limit: int = 100,
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[CareEventOut]:
    limit = max(1, min(limit, 500))
    events = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id)
        .order_by(CareEvent.recorded_at.desc())
        .limit(limit)
        .all()
    )
    return [_event_out(db, e) for e in events]


@router.get("/babies/{baby_id}/events/export.csv")
def export_events_csv(
    baby_id: int,
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> Response:
    """Export care events as CSV.

    Columns: id, recorded_at (ISO-8601 UTC), kind, duration_seconds, notes.
    Optional query params ``from`` / ``to`` filter by recorded_at (inclusive).
    """
    query = db.query(CareEvent).filter(CareEvent.baby_id == baby_id)
    if from_ is not None:
        start = from_ if from_.tzinfo else from_.replace(tzinfo=UTC)
        query = query.filter(CareEvent.recorded_at >= start.astimezone(UTC))
    if to is not None:
        end = to if to.tzinfo else to.replace(tzinfo=UTC)
        query = query.filter(CareEvent.recorded_at <= end.astimezone(UTC))
    events = query.order_by(CareEvent.recorded_at.asc(), CareEvent.id.asc()).all()

    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=CSV_COLUMNS, lineterminator="\n")
    writer.writeheader()
    for event in events:
        writer.writerow(
            {
                "id": event.id,
                "recorded_at": _format_recorded_at(event.recorded_at),
                "kind": event.kind,
                "duration_seconds": (
                    "" if event.duration_seconds is None else event.duration_seconds
                ),
                "notes": event.notes or "",
            }
        )

    filename = f"tummytime-care-events-baby-{baby_id}.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/babies/{baby_id}/events/import", response_model=CareEventImportResult)
async def import_events_csv(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventImportResult:
    """Import care events from CSV for backfill / restore.

    Expected columns: recorded_at, kind; optional id, duration_seconds, notes.
    - Rows without ``id`` (or unknown id for this baby) create new events.
    - Rows whose ``id`` already belongs to this baby are updated and counted as
      skipped (no duplicate created).
    - Invalid kinds / timestamps are reported in ``errors`` and not imported.
    """
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty CSV file")

    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8") from exc

    reader = csv.DictReader(io.StringIO(text))
    if reader.fieldnames is None:
        raise HTTPException(status_code=400, detail="CSV has no header row")

    field_map = {name.strip().lower(): name for name in reader.fieldnames if name}
    required = ("recorded_at", "kind")
    missing = [col for col in required if col not in field_map]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required CSV columns: {', '.join(missing)}",
        )

    def cell(row: dict[str, str | None], col: str) -> str:
        key = field_map.get(col)
        if key is None:
            return ""
        value = row.get(key)
        return "" if value is None else str(value)

    created = 0
    skipped = 0
    errors: list[str] = []

    for row_num, row in enumerate(reader, start=2):
        kind = cell(row, "kind").strip().lower()
        recorded_raw = cell(row, "recorded_at").strip()
        if (
            not kind
            and not recorded_raw
            and not cell(row, "id").strip()
            and not cell(row, "notes").strip()
        ):
            continue

        if kind not in CARE_EVENT_KINDS:
            errors.append(f"Row {row_num}: invalid kind {kind!r}")
            continue

        try:
            recorded_at = _parse_recorded_at(recorded_raw)
        except ValueError:
            errors.append(f"Row {row_num}: invalid recorded_at {recorded_raw!r}")
            continue

        try:
            duration_seconds = _parse_optional_int(cell(row, "duration_seconds"))
            event_id = _parse_optional_id(cell(row, "id"))
        except ValueError:
            errors.append(f"Row {row_num}: invalid id or duration_seconds")
            continue

        notes_raw = cell(row, "notes").strip()
        notes = notes_raw or None

        existing: CareEvent | None = None
        if event_id is not None:
            existing = db.get(CareEvent, event_id)
            if existing is not None and existing.baby_id != baby_id:
                errors.append(f"Row {row_num}: id {event_id} belongs to another baby")
                continue

        if existing is not None:
            existing.kind = kind
            existing.recorded_at = recorded_at
            existing.duration_seconds = duration_seconds
            existing.notes = notes
            existing.reporter_user_id = ctx.user.id
            skipped += 1
            continue

        event = CareEvent(
            baby_id=baby_id,
            kind=kind,
            recorded_at=recorded_at,
            duration_seconds=duration_seconds,
            notes=notes,
            reporter_user_id=ctx.user.id,
        )
        db.add(event)
        created += 1

    db.commit()
    return CareEventImportResult(created=created, skipped=skipped, errors=errors)


@router.delete("/babies/{baby_id}/events/{event_id}")
def delete_event(
    baby_id: int,
    event_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    event = db.get(CareEvent, event_id)
    if event is None or event.baby_id != baby_id:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(event)
    db.commit()
    return {"status": "ok"}


@router.get("/babies/{baby_id}/tummytime-timer", response_model=TummytimeTimerStatusOut)
def get_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> TummytimeTimerStatusOut:
    timer = _active_timer(db, baby_id)
    return TummytimeTimerStatusOut(timer=_timer_out(db, timer) if timer else None)


@router.post("/babies/{baby_id}/tummytime-timer/start", response_model=TummytimeTimerOut)
def start_tummytime_timer(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    body: TummytimeTimerStart = Body(default_factory=TummytimeTimerStart),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> TummytimeTimerOut:
    existing = _active_timer(db, baby_id)
    if existing is not None:
        raise HTTPException(status_code=409, detail="Tummy time timer already running")
    timer = TummytimeTimer(
        baby_id=baby_id,
        started_at=datetime.now(UTC),
        started_by_user_id=ctx.user.id,
        notes=body.notes,
    )
    db.add(timer)
    db.commit()
    db.refresh(timer)
    return _timer_out(db, timer)


@router.post("/babies/{baby_id}/tummytime-timer/stop", response_model=CareEventOut)
def stop_tummytime_timer(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> CareEventOut:
    timer = _active_timer(db, baby_id)
    if timer is None:
        raise HTTPException(status_code=404, detail="No tummy time timer running")

    started = timer.started_at
    if started.tzinfo is None:
        started = started.replace(tzinfo=UTC)
    now = datetime.now(UTC)
    duration_seconds = max(0, int((now - started).total_seconds()))
    event = CareEvent(
        baby_id=baby_id,
        kind="tummytime",
        recorded_at=now,
        duration_seconds=duration_seconds,
        notes=timer.notes,
        reporter_user_id=ctx.user.id,
    )
    db.add(event)
    db.delete(timer)
    db.flush()
    notify_care_event_activity(
        db, baby=baby, event=event, reporter=ctx.user, action="logged"
    )
    db.commit()
    db.refresh(event)
    return _event_out(db, event)


@router.get("/babies/{baby_id}/stats", response_model=CareStatsOut)
def care_stats(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    window: str = "today",
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> CareStatsOut:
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
    kinds = CARE_EVENT_KIND_ORDER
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


@router.get("/babies/{baby_id}/brief", response_model=BabyBriefOut)
def baby_brief(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    recent_limit: int = Query(default=10, ge=1, le=50),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> BabyBriefOut:
    """Agent-friendly snapshot: last-by-kind, recent events, optional reminders."""
    now = datetime.now(UTC)
    kinds = CARE_EVENT_KIND_ORDER

    events = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id)
        .order_by(CareEvent.recorded_at.desc())
        .all()
    )
    last_by_kind: dict[str, datetime | None] = {k: None for k in kinds}
    for e in events:
        recorded = e.recorded_at
        if recorded.tzinfo is None:
            recorded = recorded.replace(tzinfo=UTC)
        if e.kind in last_by_kind and last_by_kind[e.kind] is None:
            last_by_kind[e.kind] = recorded

    hours_since: dict[str, float | None] = {}
    for k, ts in last_by_kind.items():
        if ts is None:
            hours_since[k] = None
        else:
            hours_since[k] = round((now - ts).total_seconds() / 3600.0, 2)

    recent = [_event_out(db, e) for e in events[:recent_limit]]

    reminders: list[BabyBriefReminderOut] | None = None
    if Permission.REMINDERS_MANAGE in ctx.permissions:
        rows = (
            db.query(ReminderRule)
            .filter(ReminderRule.family_id == ctx.family_id)
            .filter(or_(ReminderRule.baby_id.is_(None), ReminderRule.baby_id == baby_id))
            .order_by(ReminderRule.id)
            .all()
        )
        reminders = [
            BabyBriefReminderOut(
                id=r.id,
                kind=r.kind,
                enabled=r.enabled,
                baby_id=r.baby_id,
                threshold_hours=r.threshold_hours,
                cadence_days=r.cadence_days,
                last_fired_at=r.last_fired_at,
            )
            for r in rows
        ]

    return BabyBriefOut(
        baby_id=baby.id,
        baby_name=baby.name,
        age_days=baby_age_days(baby.birth_date),
        as_of=now,
        last_by_kind=last_by_kind,
        hours_since=hours_since,
        recent_events=recent,
        reminders=reminders,
    )


@router.get("/babies/{baby_id}/wrapped", response_model=WrappedReportOut)
def baby_wrapped(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    year: int | None = Query(default=None, ge=2000, le=2100),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    ctx: AuthContext = Depends(require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> WrappedReportOut:
    """Calendar-year (or all-time fallback) story stats for one baby."""

    events = (
        db.query(CareEvent)
        .filter(CareEvent.baby_id == baby_id)
        .order_by(CareEvent.recorded_at.asc())
        .all()
    )
    event_rows = [
        CareEventRow(
            kind=e.kind,
            recorded_at=e.recorded_at,
            duration_seconds=e.duration_seconds,
            reporter_user_id=e.reporter_user_id,
            reporter_display_name=_reporter_display_name(db, e.reporter_user_id),
        )
        for e in events
    ]

    milestone_orm = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.baby_id == baby_id)
        .order_by(Milestone.id.asc())
        .all()
    )
    milestone_rows: list[MilestoneRow] = []
    for m in milestone_orm:
        image_urls: list[str] = []
        for media in sorted(m.media, key=lambda row: (row.created_at, row.id)):
            if media.content_type.startswith("image/"):
                # Thumbs for highlight cards; full originals stay on content_url elsewhere.
                image_urls.append(
                    f"/api/babies/{baby_id}/milestones/{m.id}/media/{media.id}/thumb"
                )
        milestone_rows.append(
            MilestoneRow(
                id=m.id,
                title=m.title,
                achieved_at=m.achieved_at,
                media_urls=tuple(image_urls),
            )
        )

    measurements = (
        db.query(Measurement)
        .filter(Measurement.baby_id == baby_id)
        .order_by(Measurement.recorded_at.asc())
        .all()
    )
    measurement_rows = [
        MeasurementRow(
            recorded_at=row.recorded_at,
            weight_kg=row.weight_kg,
            height_cm=row.height_cm,
        )
        for row in measurements
    ]

    report = build_wrapped_report(
        event_rows,
        milestone_rows,
        measurement_rows,
        year=year,
        tz_offset_minutes=tz_offset_minutes,
    )

    growth_out: WrappedGrowthOut | None = None
    if report.growth is not None:
        g = report.growth
        growth_out = WrappedGrowthOut(
            start_weight_kg=g.start_weight_kg,
            end_weight_kg=g.end_weight_kg,
            start_height_cm=g.start_height_cm,
            end_height_cm=g.end_height_cm,
            start_at=g.start_at,
            end_at=g.end_at,
        )

    return WrappedReportOut(
        baby_id=baby.id,
        baby_name=baby.name,
        avatar_url=_avatar_url(baby),
        period_kind=report.period_kind,
        year=report.year,
        range_start=report.range_start,
        range_end=report.range_end,
        total_events=report.total_events,
        counts_by_kind=report.counts_by_kind,
        feeds_total=report.feeds_total,
        diapers_total=report.diapers_total,
        sleep_total=report.sleep_total,
        sleep_duration_seconds=report.sleep_duration_seconds,
        feed_left=report.feed_left,
        feed_right=report.feed_right,
        feed_bottle=report.feed_bottle,
        busiest_day=report.busiest_day,
        busiest_day_count=report.busiest_day_count,
        busiest_hour=report.busiest_hour,
        night_events=report.night_events,
        night_share=report.night_share,
        feed_streak_days=report.feed_streak_days,
        reporters=[
            WrappedReporterOut(
                user_id=r.user_id,
                display_name=r.display_name,
                event_count=r.event_count,
                share=r.share,
            )
            for r in report.reporters
        ],
        milestones=[
            WrappedMilestoneOut(
                id=m.id,
                title=m.title,
                achieved_at=m.achieved_at,
                image_url=m.image_url,
            )
            for m in report.milestones
        ],
        milestone_count=report.milestone_count,
        media_count=report.media_count,
        growth=growth_out,
        enough_data=report.enough_data,
    )
