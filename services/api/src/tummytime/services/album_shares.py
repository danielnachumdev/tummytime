from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db.models import Baby, Milestone, MilestoneMedia, ShareLink
from ..gateways.shares import ShareLinkGateway
from ..utils.media_thumbs import ensure_thumb_file
from .shares import SHARE_KIND_ALBUM, MintedShare, ShareLinkService


@dataclass(frozen=True)
class MintedAlbumShare:
    record: ShareLink
    raw_token: str


class AlbumShareService:
    """Album-facing adapter over generalized share links, plus album media reads."""

    def __init__(self, db: Session) -> None:
        self._shares = ShareLinkService(db)
        self._gateway = ShareLinkGateway(db)

    def list_for_baby(self, baby_id: int, family_id: int) -> list[ShareLink]:
        return self._shares.list_for_scope(
            baby_id=baby_id,
            family_id=family_id,
            kind=SHARE_KIND_ALBUM,
        )

    def mint(
        self,
        *,
        baby: Baby,
        created_by_user_id: int,
        name: str,
        expires_at: datetime | None,
    ) -> MintedAlbumShare:
        minted: MintedShare = self._shares.mint(
            baby=baby,
            created_by_user_id=created_by_user_id,
            kind=SHARE_KIND_ALBUM,
            name=name,
            expires_at=expires_at,
        )
        return MintedAlbumShare(record=minted.record, raw_token=minted.raw_token)

    def revoke(self, *, share_id: int, baby_id: int, family_id: int) -> ShareLink:
        return self._shares.revoke(
            share_id=share_id,
            baby_id=baby_id,
            family_id=family_id,
            kind=SHARE_KIND_ALBUM,
        )

    def resolve_active(self, raw_token: str) -> ShareLink:
        return self._shares.resolve_active(raw_token, kind=SHARE_KIND_ALBUM)

    def get_baby(self, baby_id: int) -> Baby:
        return self._shares.get_baby(baby_id)

    def list_milestones(self, baby_id: int) -> list[Milestone]:
        return self._gateway.list_milestones(baby_id)

    def get_media(self, baby_id: int, media_id: int) -> MilestoneMedia:
        media = self._gateway.get_media_for_baby(baby_id, media_id)
        if media is None or not media.include_in_album:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Media not found")
        return media

    def resolve_thumb_path(self, media: MilestoneMedia) -> Path | None:
        if not media.content_type.startswith("image/"):
            return None
        key = ensure_thumb_file(self.media_root(), media.storage_key, media.thumb_storage_key)
        if key is None:
            return None
        if media.thumb_storage_key != key:
            media.thumb_storage_key = key
            self._gateway.commit_refresh(media)
        return self.media_root() / key

    @staticmethod
    def media_root() -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

    @staticmethod
    def is_active(link: ShareLink) -> bool:
        return ShareLinkService.is_active(link)
