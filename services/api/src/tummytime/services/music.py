from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db.models import Track
from ..gateways.music import MusicGateway
from ..schemas import TrackCreateExternal, TrackOut


class MusicService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = MusicGateway(db)

    def list_tracks(self, family_id: int) -> list[TrackOut]:
        return [self._track_out(t) for t in self._gateway.list_for_family(family_id)]

    def create_external(
        self, *, family_id: int, user_id: int, body: TrackCreateExternal
    ) -> TrackOut:
        track = Track(
            family_id=family_id,
            title=body.title.strip(),
            source="external",
            external_url=body.external_url.strip(),
            created_by_user_id=user_id,
        )
        return self._track_out(self._gateway.commit_refresh(self._gateway.add(track)))

    def upload_track(
        self,
        *,
        family_id: int,
        user_id: int,
        title: str,
        file: UploadFile,
        data: bytes,
    ) -> TrackOut:
        settings = get_settings()
        if len(data) > settings.media_max_bytes:
            raise HTTPException(status_code=413, detail="File too large")
        content_type = file.content_type or "audio/mpeg"
        if not content_type.startswith("audio/") and content_type not in {
            "application/octet-stream",
        }:
            raise HTTPException(status_code=400, detail="Expected an audio file")
        key = f"{family_id}/{uuid.uuid4().hex}"
        path = self._media_root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        track = Track(
            family_id=family_id,
            title=title.strip() or (file.filename or "Track"),
            source="upload",
            storage_key=key,
            content_type=content_type,
            created_by_user_id=user_id,
        )
        return self._track_out(self._gateway.commit_refresh(self._gateway.add(track)))

    def content_path(self, *, track_id: int, family_id: int) -> tuple[Path, Track]:
        track = self._gateway.get(track_id)
        if track is None or track.family_id != family_id or track.source != "upload":
            raise HTTPException(status_code=404, detail="Track not found")
        if not track.storage_key:
            raise HTTPException(status_code=404, detail="Missing file")
        path = self._media_root() / track.storage_key
        if not path.is_file():
            raise HTTPException(status_code=404, detail="File missing on disk")
        return path, track

    def delete_track(self, *, track_id: int, family_id: int) -> None:
        track = self._gateway.get(track_id)
        if track is None or track.family_id != family_id:
            raise HTTPException(status_code=404, detail="Track not found")
        if track.source == "upload" and track.storage_key:
            path = self._media_root() / track.storage_key
            if path.is_file():
                path.unlink()
        self._gateway.delete(track)
        self._gateway.commit()

    def _media_root(self) -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

    @staticmethod
    def _track_out(t: Track) -> TrackOut:
        play_url = None
        if t.source == "upload" and t.storage_key:
            play_url = f"/api/v1/tracks/{t.id}/content"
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
