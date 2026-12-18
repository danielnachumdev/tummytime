import secrets
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from tummytime.album_shares.gateway import AlbumShareGateway
from tummytime.config import get_settings
from tummytime.media_thumbs import ensure_thumb_file
from tummytime.models import AlbumShareLink, Baby, Milestone, MilestoneMedia
from tummytime.security import api_token_hasher

_TOKEN_PREFIX = "as_"
_PREFIX_LEN = 8


@dataclass(frozen=True)
class MintedAlbumShare:
    record: AlbumShareLink
    raw_token: str


class AlbumShareService:
    """Mint, list, revoke, and resolve read-only album share links."""

    def __init__(self, db: Session) -> None:
        self._gateway = AlbumShareGateway(db)

    def list_for_baby(self, baby_id: int, family_id: int) -> list[AlbumShareLink]:
        return self._gateway.list_for_baby(baby_id, family_id)

    def mint(
        self,
        *,
        baby: Baby,
        created_by_user_id: int,
        name: str,
        expires_at: datetime | None,
    ) -> MintedAlbumShare:
        cleaned = name.strip()
        if not cleaned or len(cleaned) > 120:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Name must be 1–120 characters")
        normalized_expires = self._normalize_expires(expires_at)
        raw = self._generate_raw_token()
        record = AlbumShareLink(
            baby_id=baby.id,
            family_id=baby.family_id,
            name=cleaned,
            token_hash=api_token_hasher.hash(raw),
            token_prefix=raw[len(_TOKEN_PREFIX) : len(_TOKEN_PREFIX) + _PREFIX_LEN],
            expires_at=normalized_expires,
            created_by_user_id=created_by_user_id,
        )
        self._gateway.add(record)
        self._gateway.commit()
        self._gateway.refresh(record)
        return MintedAlbumShare(record=record, raw_token=raw)

    def revoke(
        self, *, share_id: int, baby_id: int, family_id: int
    ) -> AlbumShareLink:
        link = self._owned_link(share_id, baby_id=baby_id, family_id=family_id)
        if link.revoked_at is None:
            link.revoked_at = datetime.now(UTC)
            self._gateway.commit()
            self._gateway.refresh(link)
        return link

    def resolve_active(self, raw_token: str) -> AlbumShareLink:
        link = self._lookup(raw_token)
        if link is None or not self.is_active(link):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return link

    def get_baby(self, baby_id: int) -> Baby:
        baby = self._gateway.get_baby(baby_id)
        if baby is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return baby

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
        key = ensure_thumb_file(
            self.media_root(), media.storage_key, media.thumb_storage_key
        )
        if key is None:
            return None
        if media.thumb_storage_key != key:
            media.thumb_storage_key = key
            self._gateway.add_entity(media)
            self._gateway.commit_refresh(media)
        return self.media_root() / key

    @staticmethod
    def media_root() -> Path:
        root = Path(get_settings().media_local_root)
        root.mkdir(parents=True, exist_ok=True)
        return root

    @staticmethod
    def is_active(link: AlbumShareLink) -> bool:
        if link.revoked_at is not None:
            return False
        if link.expires_at is None:
            return True
        expires = link.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        return expires > datetime.now(UTC)

    def _owned_link(
        self, share_id: int, *, baby_id: int, family_id: int
    ) -> AlbumShareLink:
        link = self._gateway.get(share_id)
        if (
            link is None
            or link.baby_id != baby_id
            or link.family_id != family_id
        ):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return link

    def _lookup(self, raw_token: str) -> AlbumShareLink | None:
        cleaned = (raw_token or "").strip()
        if not cleaned:
            return None
        return self._gateway.get_by_token_hash(api_token_hasher.hash(cleaned))

    @staticmethod
    def _normalize_expires(expires_at: datetime | None) -> datetime | None:
        if expires_at is None:
            return None
        value = expires_at
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        if value <= datetime.now(UTC):
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST, "expires_at must be in the future"
            )
        return value

    @staticmethod
    def _generate_raw_token() -> str:
        return f"{_TOKEN_PREFIX}{secrets.token_urlsafe(32)}"
