import secrets
from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from ..auth.security import api_token_hasher
from ..db.models import Baby, ShareLink
from ..gateways.shares import ShareLinkGateway

SHARE_KIND_ALBUM = "album"
SHARE_KIND_CELEBRATION = "celebration"
_PREFIX_LEN = 8
_TOKEN_PREFIX = {
    SHARE_KIND_ALBUM: "as_",
    SHARE_KIND_CELEBRATION: "cs_",
}


@dataclass(frozen=True)
class MintedShare:
    record: ShareLink
    raw_token: str


class ShareLinkService:
    """Mint, list, revoke, and resolve read-only share links."""

    def __init__(self, db: Session) -> None:
        self._gateway = ShareLinkGateway(db)

    def list_for_scope(
        self,
        *,
        baby_id: int,
        family_id: int,
        kind: str,
        resource_key: str | None = None,
    ) -> list[ShareLink]:
        return self._gateway.list_for_scope(
            baby_id=baby_id,
            family_id=family_id,
            kind=kind,
            resource_key=resource_key,
        )

    def mint(
        self,
        *,
        baby: Baby,
        created_by_user_id: int,
        kind: str,
        name: str,
        expires_at: datetime | None,
        resource_key: str | None = None,
    ) -> MintedShare:
        prefix = _TOKEN_PREFIX.get(kind)
        if prefix is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Unknown share kind")
        raw = f"{prefix}{secrets.token_urlsafe(32)}"
        record = self._new_link(
            baby=baby,
            created_by_user_id=created_by_user_id,
            kind=kind,
            resource_key=resource_key,
            name=self._clean_name(name),
            raw=raw,
            prefix=prefix,
            expires_at=expires_at,
        )
        self._gateway.add(record)
        self._gateway.commit()
        self._gateway.refresh(record)
        return MintedShare(record=record, raw_token=raw)

    def revoke(
        self,
        *,
        share_id: int,
        baby_id: int,
        family_id: int,
        kind: str,
        resource_key: str | None = None,
    ) -> ShareLink:
        link = self._owned_link(
            share_id,
            baby_id=baby_id,
            family_id=family_id,
            kind=kind,
            resource_key=resource_key,
        )
        if link.revoked_at is None:
            link.revoked_at = datetime.now(UTC)
            self._gateway.commit()
            self._gateway.refresh(link)
        return link

    def resolve_active(self, raw_token: str, *, kind: str) -> ShareLink:
        link = self._lookup(raw_token)
        if link is None or link.kind != kind or not self.is_active(link):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return link

    def get_baby(self, baby_id: int) -> Baby:
        baby = self._gateway.get_baby(baby_id)
        if baby is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return baby

    @staticmethod
    def is_active(link: ShareLink) -> bool:
        if link.revoked_at is not None:
            return False
        if link.expires_at is None:
            return True
        expires = link.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        return expires > datetime.now(UTC)

    @staticmethod
    def normalize_lang(lang: str | None) -> str | None:
        if lang is None:
            return None
        code = lang.strip().lower()
        if code in {"en", "he"}:
            return code
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "lang must be en or he")

    @staticmethod
    def share_path(kind: str, raw_token: str, lang: str | None = None) -> str:
        base = "/share/album" if kind == SHARE_KIND_ALBUM else "/share/celebration"
        path = f"{base}/{raw_token}"
        if lang:
            return f"{path}?lang={lang}"
        return path

    @staticmethod
    def _clean_name(name: str) -> str:
        cleaned = name.strip()
        if not cleaned or len(cleaned) > 120:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Name must be 1–120 characters")
        return cleaned

    def _new_link(
        self,
        *,
        baby: Baby,
        created_by_user_id: int,
        kind: str,
        resource_key: str | None,
        name: str,
        raw: str,
        prefix: str,
        expires_at: datetime | None,
    ) -> ShareLink:
        return ShareLink(
            baby_id=baby.id,
            family_id=baby.family_id,
            kind=kind,
            resource_key=resource_key,
            name=name,
            token_hash=api_token_hasher.hash(raw),
            token_prefix=raw[len(prefix) : len(prefix) + _PREFIX_LEN],
            expires_at=self._normalize_expires(expires_at),
            created_by_user_id=created_by_user_id,
        )

    def _owned_link(
        self,
        share_id: int,
        *,
        baby_id: int,
        family_id: int,
        kind: str,
        resource_key: str | None,
    ) -> ShareLink:
        link = self._gateway.get(share_id)
        if (
            link is None
            or link.baby_id != baby_id
            or link.family_id != family_id
            or link.kind != kind
            or link.resource_key != resource_key
        ):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Share not found")
        return link

    def _lookup(self, raw_token: str) -> ShareLink | None:
        cleaned = (raw_token or "").strip()
        if not cleaned:
            return None
        return self._gateway.get_by_token_hash(api_token_hasher.hash(cleaned))

    @staticmethod
    def _normalize_expires(expires_at: datetime | None) -> datetime | None:
        if expires_at is None:
            return None
        value = expires_at if expires_at.tzinfo is not None else expires_at.replace(tzinfo=UTC)
        if value <= datetime.now(UTC):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "expires_at must be in the future")
        return value
