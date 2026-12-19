import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ..config import get_settings
from ..db.models import Baby, Milestone, MilestoneMedia, Tip
from ..gateways.milestones import MilestoneGateway
from ..i18n.locale import UserLocale
from ..schemas import (
    AlbumPhotoSummaryOut,
    CatalogMilestoneOut,
    MediaReorderIn,
    MilestoneCreate,
    MilestoneKind,
    MilestoneMediaOut,
    MilestoneMediaUpdate,
    MilestoneOut,
    MilestoneUpdate,
    TipOut,
)
from ..seed.tips_seed import MEMORY_CATALOG, MILESTONE_CATALOG
from ..utils.baby_age import baby_age_days
from ..utils.media_exif import parse_image_size, parse_image_taken_at
from ..utils.media_thumbs import (
    ensure_thumb_file,
    thumb_storage_key_for,
    write_thumb_beside,
)
from .album_export.album_export import (
    AlbumExportRequest,
    AlbumExportStrategy,
    FileAlbumExport,
    OnlineAlbumExport,
)
from .album_export.catalog import AlbumExportCatalog

_ALLOWED_MEDIA_PREFIXES = ("image/", "video/", "audio/")
_ALLOWED_MEDIA_EXACT = {"application/octet-stream"}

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


class MilestoneService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = MilestoneGateway(db)

    @staticmethod
    def milestone_catalog() -> list[CatalogMilestoneOut]:
        return [CatalogMilestoneOut(**row) for row in MILESTONE_CATALOG]

    @staticmethod
    def memory_catalog() -> list[CatalogMilestoneOut]:
        return [CatalogMilestoneOut(**row) for row in MEMORY_CATALOG]

    def list_milestones(
        self, baby_id: int, *, kind: MilestoneKind | None = None
    ) -> list[MilestoneOut]:
        return [
            self._milestone_out(r)
            for r in self._gateway.list_for_baby(baby_id, kind=kind)
        ]

    def create_milestone(
        self, *, baby_id: int, user_id: int, body: MilestoneCreate
    ) -> MilestoneOut:
        title = body.title.strip()
        cat, catalog_kind = self._resolve_catalog_row(body.catalog_key)
        if cat is not None:
            title = cat["title_en"]
        kind = self._resolve_kind(body.kind, body.catalog_key)
        if (
            body.kind is not None
            and body.catalog_key
            and catalog_kind is not None
            and body.kind != catalog_kind
        ):
            raise HTTPException(
                status_code=400,
                detail=f"catalog_key {body.catalog_key!r} belongs to kind {catalog_kind!r}",
            )
        m = Milestone(
            baby_id=baby_id,
            kind=kind,
            catalog_key=body.catalog_key,
            title=title,
            achieved_at=body.achieved_at,
            notes=body.notes,
            created_by_user_id=user_id,
        )
        created = self._gateway.add(m)
        self._gateway.commit()
        return self._milestone_out(self._require_milestone(baby_id, created.id))

    def update_milestone(
        self, *, baby_id: int, milestone_id: int, body: MilestoneUpdate
    ) -> MilestoneOut:
        m = self._require_milestone(baby_id, milestone_id)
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
        self._gateway.commit()
        return self._milestone_out(self._require_milestone(baby_id, milestone_id))

    def delete_milestone(self, *, baby_id: int, milestone_id: int) -> None:
        m = self._require_milestone(baby_id, milestone_id)
        for media in list(m.media):
            self._unlink_media_files(media)
        self._gateway.delete(m)
        self._gateway.commit()

    async def upload_media(
        self,
        *,
        baby: Baby,
        milestone_id: int,
        user_id: int,
        file: UploadFile,
    ) -> MilestoneMediaOut:
        m = self._require_milestone(baby.id, milestone_id)
        settings = get_settings()
        data = await file.read()
        if len(data) > settings.media_max_bytes:
            raise HTTPException(status_code=413, detail="File too large")
        content_type = file.content_type or "application/octet-stream"
        if not self._is_allowed_media_type(content_type):
            raise HTTPException(
                status_code=400,
                detail="Expected an image, video, or audio file",
            )
        is_image = content_type.startswith("image/")
        taken_at = parse_image_taken_at(data) if is_image else None
        size = parse_image_size(data) if is_image else None
        if m.achieved_at is None and taken_at is not None:
            m.achieved_at = taken_at.date()
        key = f"{baby.family_id}/milestones/{uuid.uuid4().hex}"
        path = self._media_root() / key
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
            created_by_user_id=user_id,
        )
        self._gateway.add(media)
        self._assign_sort_index_on_upload(m.id, media)
        self._gateway.commit_refresh(media)
        return self._media_out(baby.id, media)

    def update_media(
        self,
        *,
        baby_id: int,
        milestone_id: int,
        media_id: int,
        body: MilestoneMediaUpdate,
    ) -> MilestoneMediaOut:
        m = self._require_milestone(baby_id, milestone_id)
        media = next((row for row in m.media if row.id == media_id), None)
        if media is None:
            raise HTTPException(status_code=404, detail="Media not found")
        if body.include_in_album is not None:
            media.include_in_album = body.include_in_album
        self._gateway.commit_refresh(media)
        return self._media_out(baby_id, media)

    def reorder_media(
        self, *, baby_id: int, milestone_id: int, body: MediaReorderIn
    ) -> MilestoneOut:
        m = self._require_milestone(baby_id, milestone_id)
        existing = {row.id for row in m.media}
        ordered_ids = body.media_ids
        if len(ordered_ids) != len(set(ordered_ids)) or set(ordered_ids) != existing:
            raise HTTPException(status_code=400, detail="media id set mismatch")
        by_id = {row.id: row for row in m.media}
        for i, mid in enumerate(ordered_ids):
            by_id[mid].sort_index = i
        self._gateway.commit()
        return self._milestone_out(self._require_milestone(baby_id, milestone_id))

    def media_content(
        self, *, baby_id: int, milestone_id: int, media_id: int
    ) -> FileResponse:
        m = self._require_milestone(baby_id, milestone_id)
        media = next((row for row in m.media if row.id == media_id), None)
        if media is None:
            raise HTTPException(status_code=404, detail="Media not found")
        path = self._media_root() / media.storage_key
        if not path.is_file():
            raise HTTPException(status_code=404, detail="File missing on disk")
        filename = media.original_filename or f"milestone-{media.id}"
        return FileResponse(
            path,
            media_type=media.content_type,
            filename=filename,
        )

    def media_thumb(
        self, *, baby_id: int, milestone_id: int, media_id: int
    ) -> FileResponse:
        m = self._require_milestone(baby_id, milestone_id)
        media = next((row for row in m.media if row.id == media_id), None)
        if media is None:
            raise HTTPException(status_code=404, detail="Media not found")
        if not media.content_type.startswith("image/"):
            raise HTTPException(status_code=404, detail="No thumbnail for this media")
        path = self._resolve_thumb_path(media)
        if path is None or not path.is_file():
            original = self._media_root() / media.storage_key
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

    def delete_media(self, *, baby_id: int, milestone_id: int, media_id: int) -> None:
        m = self._require_milestone(baby_id, milestone_id)
        media = next((row for row in m.media if row.id == media_id), None)
        if media is None:
            raise HTTPException(status_code=404, detail="Media not found")
        self._unlink_media_files(media)
        self._gateway.delete(media)
        self._gateway.commit()

    def list_album_export_options(self) -> list[dict]:
        return AlbumExportCatalog.default().catalog()

    def export_album_epb(self, *, baby: Baby, user_id: int) -> FileResponse:
        outcome = self._run_export("epb", baby=baby, user_id=user_id)
        if not isinstance(outcome, FileAlbumExport):
            raise HTTPException(status_code=500, detail="Unexpected export outcome")
        return FileResponse(
            outcome.path,
            media_type=outcome.media_type,
            filename=outcome.filename,
            background=BackgroundTask(outcome.path.unlink, missing_ok=True),
        )

    def export_album_lupa_mcp(self, *, baby: Baby, user_id: int) -> dict:
        outcome = self._run_export("lupa_mcp", baby=baby, user_id=user_id)
        if not isinstance(outcome, OnlineAlbumExport):
            raise HTTPException(status_code=500, detail="Unexpected export outcome")
        return outcome.payload

    def _run_export(self, strategy_id: str, *, baby: Baby, user_id: int):
        strategy = AlbumExportCatalog.default().get(strategy_id)
        if not isinstance(strategy, AlbumExportStrategy):
            raise HTTPException(status_code=400, detail="This option is not a runnable export")
        return strategy.export(
            AlbumExportRequest(
                db=self._db,
                user_id=user_id,
                baby_id=baby.id,
                baby_name=baby.name,
                media_root=self._media_root(),
                avatar_storage_key=baby.avatar_storage_key,
            )
        )

    def list_tips(self, baby: Baby, *, locale: str) -> list[TipOut]:
        age = baby_age_days(baby.birth_date)
        out = [self._tip_out(tip, locale=locale) for tip in self._gateway.list_tips()]
        _ = age
        return out

    def today_tip(self, baby: Baby, *, locale: str) -> TipOut | None:
        age = baby_age_days(baby.birth_date)
        tip = self._gateway.tip_for_age(age)
        if tip is None:
            return None
        return self._tip_out(tip, locale=locale)

    def album_photo_summary(self, baby_id: int) -> AlbumPhotoSummaryOut:
        rows = self._gateway.list_achieved_with_media(baby_id)
        images = 0
        for m in rows:
            for media in m.media:
                if not media.include_in_album:
                    continue
                if media.content_type.startswith("image/"):
                    images += 1
        return AlbumPhotoSummaryOut(milestone_count=len(rows), image_count=images)

    def _require_milestone(self, baby_id: int, milestone_id: int) -> Milestone:
        m = self._gateway.get_with_media(baby_id, milestone_id)
        if m is None:
            raise HTTPException(status_code=404, detail="Milestone not found")
        return m

    def _media_root(self) -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

    @staticmethod
    def _is_allowed_media_type(content_type: str) -> bool:
        return (
            content_type.startswith(_ALLOWED_MEDIA_PREFIXES)
            or content_type in _ALLOWED_MEDIA_EXACT
        )

    def _media_base_url(self, baby_id: int, media: MilestoneMedia) -> str:
        return f"/api/v1/babies/{baby_id}/milestones/{media.milestone_id}/media/{media.id}"

    def _media_out(self, baby_id: int, media: MilestoneMedia) -> MilestoneMediaOut:
        base = self._media_base_url(baby_id, media)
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

    def _unlink_media_files(self, media: MilestoneMedia) -> None:
        root = self._media_root()
        for key in (media.storage_key, media.thumb_storage_key):
            if not key:
                continue
            path = root / key
            if path.is_file():
                path.unlink()
        sibling = root / thumb_storage_key_for(media.storage_key)
        if sibling.is_file():
            sibling.unlink()

    def _resolve_thumb_path(self, media: MilestoneMedia) -> Path | None:
        if not media.content_type.startswith("image/"):
            return None
        key = ensure_thumb_file(
            self._media_root(), media.storage_key, media.thumb_storage_key
        )
        if key is None:
            return None
        if media.thumb_storage_key != key:
            media.thumb_storage_key = key
            self._gateway.commit_refresh(media)
        return self._media_root() / key

    def _milestone_out(self, m: Milestone) -> MilestoneOut:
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
            media=[self._media_out(m.baby_id, row) for row in media_rows],
        )

    @staticmethod
    def _taken_at_sort_key(value: datetime | None) -> tuple[bool, datetime]:
        if value is None:
            return (True, datetime.min.replace(tzinfo=UTC))
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return (False, value)

    def _assign_sort_index_on_upload(
        self, milestone_id: int, media: MilestoneMedia
    ) -> None:
        siblings = self._gateway.list_media(milestone_id)
        if media.taken_at is not None:
            ordered = sorted(
                siblings,
                key=lambda row: (*self._taken_at_sort_key(row.taken_at), row.id),
            )
            for i, row in enumerate(ordered):
                row.sort_index = i
        else:
            others = [row for row in siblings if row.id != media.id]
            media.sort_index = max((row.sort_index for row in others), default=-1) + 1

    @staticmethod
    def _resolve_catalog_row(
        catalog_key: str | None,
    ) -> tuple[dict | None, MilestoneKind | None]:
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
        self,
        body_kind: MilestoneKind | None,
        catalog_key: str | None,
    ) -> MilestoneKind:
        if body_kind is not None:
            return body_kind
        _row, catalog_kind = self._resolve_catalog_row(catalog_key)
        if catalog_kind is not None:
            return catalog_kind
        return "developmental"

    @staticmethod
    def _tip_out(tip: Tip, *, locale: str) -> TipOut:
        return TipOut(
            id=tip.id,
            key=tip.key,
            days_from=tip.days_from,
            days_to=tip.days_to,
            title=UserLocale.pick(locale, en=tip.title_en, he=tip.title_he),
            body=UserLocale.pick(locale, en=tip.body_en, he=tip.body_he),
        )
