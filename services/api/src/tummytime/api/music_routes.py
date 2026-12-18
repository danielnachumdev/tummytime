from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import AuthContext, get_db, require
from tummytime.music.service import MusicService
from tummytime.schemas import TrackCreateExternal, TrackOut

router = APIRouter(prefix="/api")


@router.get("/tracks", response_model=list[TrackOut])
def list_tracks(
    ctx: AuthContext = Depends(require(Permission.MUSIC_READ)),
    db: Session = Depends(get_db),
) -> list[TrackOut]:
    return MusicService(db).list_tracks(ctx.family_id)


@router.post("/tracks/external", response_model=TrackOut)
def create_external(
    body: TrackCreateExternal,
    ctx: AuthContext = Depends(require(Permission.MUSIC_WRITE)),
    db: Session = Depends(get_db),
) -> TrackOut:
    return MusicService(db).create_external(
        family_id=ctx.family_id, user_id=ctx.user.id, body=body
    )


@router.post("/tracks/upload", response_model=TrackOut)
async def upload_track(
    title: str = Form(...),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(require(Permission.MUSIC_WRITE)),
    db: Session = Depends(get_db),
) -> TrackOut:
    data = await file.read()
    return MusicService(db).upload_track(
        family_id=ctx.family_id,
        user_id=ctx.user.id,
        title=title,
        file=file,
        data=data,
    )


@router.get("/tracks/{track_id}/content")
def track_content(
    track_id: int,
    ctx: AuthContext = Depends(require(Permission.MUSIC_READ)),
    db: Session = Depends(get_db),
):
    path, track = MusicService(db).content_path(
        track_id=track_id, family_id=ctx.family_id
    )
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
    MusicService(db).delete_track(track_id=track_id, family_id=ctx.family_id)
    return {"status": "ok"}
