import uuid

from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ...config import get_settings
from ...db.models import Baby, Milestone, MilestoneMedia
from ...schemas import MediaReorderIn, MilestoneMediaOut, MilestoneMediaUpdate, MilestoneOut
from ...utils.media_exif import parse_image_size, parse_image_taken_at
from ...utils.media_thumbs import ensure_thumb_file, thumb_storage_key_for, write_thumb_beside
from .lookup import MilestoneLookup
from .presenter import MilestonePresenter

_ALLOWED_MEDIA_PREFIXES = ("image/", "video/", "audio/")
_ALLOWED_MEDIA_EXACT = {"application/octet-stream"}


class MilestoneMediaService:
    def __init__(self, db: Session) -> None:
        self._lookup = MilestoneLookup(db)
        self._gateway = self._lookup.gateway

    async def upload_media(
        self, *, baby: Baby, milestone_id: int, user_id: int, file: UploadFile
    ) -> MilestoneMediaOut:
        milestone = self._lookup.require(baby.id, milestone_id)
        data, content_type = await self._read_upload(file)
        media = self._store(baby, milestone, user_id, file.filename, data, content_type)
        self._gateway.add(media)
        self._assign_sort_index_on_upload(milestone.id, media)
        self._gateway.commit_refresh(media)
        return MilestonePresenter.media_out(baby.id, media)

    def update_media(
        self,
        *,
        baby_id: int,
        milestone_id: int,
        media_id: int,
        body: MilestoneMediaUpdate,
    ) -> MilestoneMediaOut:
        media = self._require_media(baby_id, milestone_id, media_id)
        if body.include_in_album is not None:
            media.include_in_album = body.include_in_album
        self._gateway.commit_refresh(media)
        return MilestonePresenter.media_out(baby_id, media)

    def reorder_media(
        self, *, baby_id: int, milestone_id: int, body: MediaReorderIn
    ) -> MilestoneOut:
        milestone = self._lookup.require(baby_id, milestone_id)
        existing = {row.id for row in milestone.media}
        ordered_ids = body.media_ids
        if len(ordered_ids) != len(set(ordered_ids)) or set(ordered_ids) != existing:
            raise HTTPException(status_code=400, detail="media id set mismatch")
        by_id = {row.id: row for row in milestone.media}
        for index, media_id in enumerate(ordered_ids):
            by_id[media_id].sort_index = index
        self._gateway.commit()
        return MilestonePresenter.milestone_out(self._lookup.require(baby_id, milestone_id))

    def media_content(self, *, baby_id: int, milestone_id: int, media_id: int) -> FileResponse:
        media = self._require_media(baby_id, milestone_id, media_id)
        path = MilestoneLookup.media_root() / media.storage_key
        if not path.is_file():
            raise HTTPException(status_code=404, detail="File missing on disk")
        filename = media.original_filename or f"milestone-{media.id}"
        return FileResponse(path, media_type=media.content_type, filename=filename)

    def media_thumb(self, *, baby_id: int, milestone_id: int, media_id: int) -> FileResponse:
        media = self._require_media(baby_id, milestone_id, media_id)
        if not media.content_type.startswith("image/"):
            raise HTTPException(status_code=404, detail="No thumbnail for this media")
        path = self._resolve_thumb_path(media)
        if path is None or not path.is_file():
            return self._original_fallback(media)
        return FileResponse(
            path,
            media_type="image/jpeg",
            filename=f"milestone-{media.id}-thumb.jpg",
        )

    def delete_media(self, *, baby_id: int, milestone_id: int, media_id: int) -> None:
        media = self._require_media(baby_id, milestone_id, media_id)
        self.unlink(media)
        self._gateway.delete(media)
        self._gateway.commit()

    def unlink_all(self, milestone: Milestone) -> None:
        for media in list(milestone.media):
            self.unlink(media)

    async def _read_upload(self, file: UploadFile) -> tuple[bytes, str]:
        data = await file.read()
        if len(data) > get_settings().media_max_bytes:
            raise HTTPException(status_code=413, detail="File too large")
        content_type = file.content_type or "application/octet-stream"
        if not (
            content_type.startswith(_ALLOWED_MEDIA_PREFIXES) or content_type in _ALLOWED_MEDIA_EXACT
        ):
            raise HTTPException(status_code=400, detail="Expected an image, video, or audio file")
        return data, content_type

    def _store(
        self,
        baby: Baby,
        milestone: Milestone,
        user_id: int,
        filename: str | None,
        data: bytes,
        content_type: str,
    ) -> MilestoneMedia:
        is_image = content_type.startswith("image/")
        taken_at = parse_image_taken_at(data) if is_image else None
        size = parse_image_size(data) if is_image else None
        if milestone.achieved_at is None and taken_at is not None:
            milestone.achieved_at = taken_at.date()
        key = f"{baby.family_id}/milestones/{uuid.uuid4().hex}"
        path = MilestoneLookup.media_root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        thumb_key = None
        if is_image and write_thumb_beside(path, data) is not None:
            thumb_key = thumb_storage_key_for(key)
        return MilestoneMedia(
            milestone_id=milestone.id,
            storage_key=key,
            thumb_storage_key=thumb_key,
            content_type=content_type,
            original_filename=filename,
            taken_at=taken_at,
            width=size[0] if size else None,
            height=size[1] if size else None,
            sort_index=0,
            created_by_user_id=user_id,
        )

    def _require_media(self, baby_id: int, milestone_id: int, media_id: int) -> MilestoneMedia:
        milestone = self._lookup.require(baby_id, milestone_id)
        media = next((row for row in milestone.media if row.id == media_id), None)
        if media is None:
            raise HTTPException(status_code=404, detail="Media not found")
        return media

    def _assign_sort_index_on_upload(self, milestone_id: int, media: MilestoneMedia) -> None:
        siblings = self._gateway.list_media(milestone_id)
        if media.taken_at is not None:
            ordered = sorted(
                siblings,
                key=lambda row: (*MilestonePresenter.taken_at_sort_key(row.taken_at), row.id),
            )
            for index, row in enumerate(ordered):
                row.sort_index = index
            return
        others = [row for row in siblings if row.id != media.id]
        media.sort_index = max((row.sort_index for row in others), default=-1) + 1

    def _resolve_thumb_path(self, media: MilestoneMedia):
        key = ensure_thumb_file(
            MilestoneLookup.media_root(), media.storage_key, media.thumb_storage_key
        )
        if key is None:
            return None
        if media.thumb_storage_key != key:
            media.thumb_storage_key = key
            self._gateway.commit_refresh(media)
        return MilestoneLookup.media_root() / key

    def _original_fallback(self, media: MilestoneMedia) -> FileResponse:
        original = MilestoneLookup.media_root() / media.storage_key
        if not original.is_file():
            raise HTTPException(status_code=404, detail="File missing on disk")
        filename = media.original_filename or f"milestone-{media.id}"
        return FileResponse(original, media_type=media.content_type, filename=filename)

    def unlink(self, media: MilestoneMedia) -> None:
        root = MilestoneLookup.media_root()
        for key in (media.storage_key, media.thumb_storage_key):
            if key and (root / key).is_file():
                (root / key).unlink()
        sibling = root / thumb_storage_key_for(media.storage_key)
        if sibling.is_file():
            sibling.unlink()
