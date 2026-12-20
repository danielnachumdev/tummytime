"""Public celebration recap shares, including rewritten media URLs."""

from __future__ import annotations

import re

from fastapi import HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..db.models import Baby, ShareLink
from ..gateways.shares import ShareLinkGateway
from ..schemas.care import WrappedReportOut
from ..schemas.shares import PublicCelebrationShareOut
from .album_shares import AlbumShareService
from .celebrations import CelebrationService
from .shares import SHARE_KIND_CELEBRATION, ShareLinkService

_PRIVATE_THUMB = re.compile(
    r"^/api/v1/babies/\d+/milestones/(?P<milestone_id>\d+)/media/(?P<media_id>\d+)/thumb$"
)


class CelebrationShareService:
    """Resolve a celebration share and serve its public recap assets."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._shares = ShareLinkService(db)
        self._gateway = ShareLinkGateway(db)
        self._album = AlbumShareService(db)

    def require_reached(self, baby: Baby, key: str) -> None:
        CelebrationService(self._db).wrapped(
            baby=baby,
            key=key,
            tz_offset_minutes=0,
            locale="en",
        )

    def public_share(
        self,
        token: str,
        *,
        lang: str | None,
        tz_offset_minutes: int,
    ) -> PublicCelebrationShareOut:
        link = self._shares.resolve_active(token, kind=SHARE_KIND_CELEBRATION)
        if not link.resource_key:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        baby = self._shares.get_baby(link.baby_id)
        locale = self._shares.normalize_lang(lang) or "en"
        report = CelebrationService(self._db).wrapped(
            baby=baby,
            key=link.resource_key,
            tz_offset_minutes=tz_offset_minutes,
            locale=locale,
        )
        return PublicCelebrationShareOut(
            share_name=link.name,
            celebration_key=link.resource_key,
            report=self._public_report(report, token, baby),
        )

    def avatar_response(self, token: str) -> FileResponse:
        baby = self._baby_for(token)
        if not baby.avatar_storage_key:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Avatar not found")
        path = AlbumShareService.media_root() / baby.avatar_storage_key
        if not path.is_file():
            raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing on disk")
        return FileResponse(
            path,
            media_type=baby.avatar_content_type or "application/octet-stream",
        )

    def thumb_response(self, token: str, milestone_id: int, media_id: int) -> FileResponse:
        link = self._shares.resolve_active(token, kind=SHARE_KIND_CELEBRATION)
        media = self._gateway.get_milestone_media(link.baby_id, milestone_id, media_id)
        if media is None or not media.content_type.startswith("image/"):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Media not found")
        path = self._album.resolve_thumb_path(media)
        if path is None or not path.is_file():
            original = AlbumShareService.media_root() / media.storage_key
            if not original.is_file():
                raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing on disk")
            return FileResponse(original, media_type=media.content_type)
        return FileResponse(path, media_type="image/jpeg")

    def _baby_for(self, token: str) -> Baby:
        link: ShareLink = self._shares.resolve_active(token, kind=SHARE_KIND_CELEBRATION)
        return self._shares.get_baby(link.baby_id)

    def _public_report(
        self, report: WrappedReportOut, token: str, baby: Baby
    ) -> WrappedReportOut:
        milestones = [
            row.model_copy(update={"image_url": self._public_thumb(token, row.id, row.image_url)})
            for row in report.milestones
        ]
        avatar = None
        if report.avatar_url and baby.avatar_storage_key:
            version = baby.avatar_storage_key.rsplit("/", 1)[-1]
            avatar = f"/api/v1/public/celebration-shares/{token}/avatar?v={version}"
        return report.model_copy(update={"avatar_url": avatar, "milestones": milestones})

    @staticmethod
    def _public_thumb(token: str, milestone_id: int, image_url: str | None) -> str | None:
        if not image_url:
            return None
        match = _PRIVATE_THUMB.match(image_url)
        if match is None:
            return None
        media_id = match.group("media_id")
        return (
            f"/api/v1/public/celebration-shares/{token}"
            f"/milestones/{milestone_id}/media/{media_id}/thumb"
        )
