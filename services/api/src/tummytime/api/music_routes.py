from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.config import get_settings
from tummytime.deps import AuthContext, get_db, require
from tummytime.models import Track
from tummytime.schemas import TrackCreateExternal, TrackOut

router = APIRouter(prefix="/api")


def _track_out(t: Track) -> TrackOut:
    play_url = None
    if t.source == "upload" and t.storage_key:
        play_url = f"/api/tracks/{t.id}/content"
    elif t.source == "external" and t.external_url:
        play_url = t.external_url
    return TrackOut(
        id=t.id,
        family_id=t.family_id,
        title=t.title,
        source=t.source,
        external_url=t.external_url,
        content_type=t.content_type,
        play_url=play_url,
    )


def _media_root() -> Path:
    root = Path(get_settings().media_local_root)
    root.mkdir(parents=True, exist_ok=True)
    return root


@router.get("/tracks", response_model=list[TrackOut])
def list_tracks(
    ctx: AuthContext = Depends(require(Permission.MUSIC_READ)),
    db: Session = Depends(get_db),
) -> list[TrackOut]:
    rows = (
        db.query(Track)
        .filter(Track.family_id == ctx.family_id)
        .order_by(Track.created_at.desc())
        .all()
    )
    return [_track_out(t) for t in rows]


@router.post("/tracks/external", response_model=TrackOut)
def create_external(
    body: TrackCreateExternal,
    ctx: AuthContext = Depends(require(Permission.MUSIC_WRITE)),
    db: Session = Depends(get_db),
) -> TrackOut:
    track = Track(
        family_id=ctx.family_id,
        title=body.title.strip(),
        source="external",
        external_url=body.external_url.strip(),
        created_by_user_id=ctx.user.id,
    )
    db.add(track)
    db.commit()
    db.refresh(track)
    return _track_out(track)


@router.post("/tracks/upload", response_model=TrackOut)
async def upload_track(
    title: str = Form(...),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.MUSIC_WRITE)),
    db: Session = Depends(get_db),
) -> TrackOut:
    settings = get_settings()
    data = await file.read()
    if len(data) > settings.media_max_bytes:
        raise HTTPException(status_code=413, detail="File too large")
    content_type = file.content_type or "audio/mpeg"
    if not content_type.startswith("audio/") and content_type not in {
        "application/octet-stream",
    }:
        raise HTTPException(status_code=400, detail="Expected an audio file")
    key = f"{ctx.family_id}/{uuid.uuid4().hex}"
    path = _media_root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    track = Track(
        family_id=ctx.family_id,
        title=title.strip() or (file.filename or "Track"),
        source="upload",
        storage_key=key,
        content_type=content_type,
        created_by_user_id=ctx.user.id,
    )
    db.add(track)
    db.commit()
    db.refresh(track)
    return _track_out(track)


@router.get("/tracks/{track_id}/content")
def track_content(
    track_id: int,
    ctx: AuthContext = Depends(require(Permission.MUSIC_READ)),
    db: Session = Depends(get_db),
):
    track = db.get(Track, track_id)
    if track is None or track.family_id != ctx.family_id or track.source != "upload":
        raise HTTPException(status_code=404, detail="Track not found")
    if not track.storage_key:
        raise HTTPException(status_code=404, detail="Missing file")
    path = _media_root() / track.storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(
        path,
        media_type=track.content_type or "audio/mpeg",
        filename=f"{track.title}.audio",
    )


@router.delete("/tracks/{track_id}")
def delete_track(
    track_id: int,
    ctx: AuthContext = Depends(require(Permission.MUSIC_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    track = db.get(Track, track_id)
    if track is None or track.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Track not found")
    if track.source == "upload" and track.storage_key:
        path = _media_root() / track.storage_key
        if path.is_file():
            path.unlink()
    db.delete(track)
    db.commit()
    return {"status": "ok"}
